import { Injectable } from '@angular/core';
import {
  ATTACHMENT_COMPRESSION,
  compressImage,
  ImageCompressionOptions,
  ImageCompressionRequest,
  ImageCompressionResponse,
} from './image-compression.core';

/** Immagine pronta da caricare, con la miniatura per l'elenco degli allegati */
export interface PreparedImage {
  /** File da inviare: compresso (es. foto.webp) o l'originale se non conveniva */
  file: File;
  thumb: Blob;
}

/** Il file non è un'immagine che il browser sa aprire */
export class InvalidImageError extends Error {}

/**
 * Comprime le immagini allegate prima del caricamento (vedi ATTACHMENT_COMPRESSION).
 * Il lavoro si fa in un web worker, un'immagine alla volta: decodificare più
 * foto da 12 MP insieme occuperebbe centinaia di MB su un telefono.
 * Senza worker o OffscreenCanvas si ripiega sul thread principale o, nei browser
 * più vecchi, si caricano gli originali dopo averli verificati.
 */
@Injectable({ providedIn: 'root' })
export class ImageCompressionService {
  private worker?: Worker;
  /** Il worker non si può usare (non supportato o fallito): si lavora nella pagina */
  private workerUnavailable = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined';
  private queue: Promise<unknown> = Promise.resolve();
  private nextId = 0;
  private readonly pending = new Map<number, (response: ImageCompressionResponse) => void>();
  private idleTimer?: ReturnType<typeof setTimeout>;

  /**
   * Prepara un'immagine per il caricamento. Le richieste si mettono in coda;
   * con il segnale annullato prima del suo turno l'immagine viene saltata.
   * Rifiuta con InvalidImageError se il file non è un'immagine valida.
   */
  prepare(file: File, signal?: AbortSignal, options = ATTACHMENT_COMPRESSION): Promise<PreparedImage> {
    const run = () => {
      if (signal?.aborted) return Promise.reject(signal.reason);
      clearTimeout(this.idleTimer);
      return this.process(file, options);
    };
    const job = this.queue.then(run, run);
    this.queue = job.catch(() => undefined).then(() => this.scheduleIdle());
    return job;
  }

  private async process(file: File, options: ImageCompressionOptions): Promise<PreparedImage> {
    // SVG: createImageBitmap non lo apre; resta vettoriale com'è
    if (/^image\/svg\+xml$/i.test(file.type)) {
      await assertDecodable(file);
      return { file, thumb: file };
    }

    const result = await this.compress(file, options);
    if (!result) {
      await assertDecodable(file);
      return { file, thumb: file };
    }
    const blob = result.blob;
    const prepared = blob === file || blob.type === file.type && blob.size === file.size
      ? file
      : new File([blob], renameForType(file.name, blob.type), { type: blob.type, lastModified: file.lastModified });
    return { file: prepared, thumb: result.thumb };
  }

  /** null: compressione non disponibile in questo browser */
  private async compress(file: File, options: ImageCompressionOptions) {
    if (!this.workerUnavailable) {
      try {
        const response = await this.inWorker(file, options);
        if (!response.ok) throw new InvalidImageError();
        return response.result;
      } catch (error) {
        if (error instanceof InvalidImageError) throw error;
        // Worker non avviato o andato in crash: le prossime immagini si fanno nella pagina
        this.workerUnavailable = true;
        this.disposeWorker();
      }
    }
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
    try {
      return await compressImage(file, options);
    } catch {
      throw new InvalidImageError();
    }
  }

  private inWorker(file: File, options: ImageCompressionOptions): Promise<ImageCompressionResponse> {
    const worker = (this.worker ??= this.createWorker());
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, resolve);
      worker.onerror = (event) => {
        event.preventDefault();
        this.pending.delete(id);
        reject(new Error('Image compression worker failed'));
      };
      const request: ImageCompressionRequest = { id, file, options };
      worker.postMessage(request);
    });
  }

  private createWorker(): Worker {
    const worker = new Worker(new URL('./image-compression.worker', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ImageCompressionResponse>) => {
      const resolve = this.pending.get(data.id);
      this.pending.delete(data.id);
      resolve?.(data);
    };
    return worker;
  }

  /** Finita la coda il worker si chiude dopo un po', per restituire la memoria */
  private scheduleIdle(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (!this.pending.size) this.disposeWorker();
    }, WORKER_IDLE_MS);
  }

  private disposeWorker(): void {
    this.worker?.terminate();
    this.worker = undefined;
  }
}

const WORKER_IDLE_MS = 30_000;

const EXTENSIONS: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** foto.HEIC compressa in WebP diventa foto.webp: il server ricava il tipo dall'estensione */
function renameForType(name: string, type: string): string {
  const extension = EXTENSIONS[type];
  if (!extension) return name;
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name) || 'image';
  return `${base}.${extension}`;
}

/** Verifica con un elemento <img> (per SVG e browser senza OffscreenCanvas) */
function assertDecodable(file: Blob): Promise<void> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  return image
    .decode()
    .catch(() => {
      throw new InvalidImageError();
    })
    .finally(() => URL.revokeObjectURL(url));
}

/**
 * Foto HEIC/HEIF degli iPhone: Chrome e Firefox non le sanno aprire, ma il
 * server può inoltrarle a Gemini così come sono. Si riconoscono
 * dall'intestazione ("ftyp" con un marchio HEIF), come fa il server.
 */
export async function isHeif(file: Blob): Promise<boolean> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (header.length < 12) return false;
  const text = String.fromCharCode(...header);
  return text.slice(4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(text.slice(8, 12));
}
