/**
 * Compressione delle immagini allegate, condivisa dal web worker e dal
 * thread principale (se il browser non ha i worker). Usa solo API disponibili
 * in entrambi: createImageBitmap e OffscreenCanvas.
 */

export interface ImageCompressionOptions {
  /** Pixel massimi dell'immagine risultante (larghezza × altezza) */
  maxPixels: number;
  /** Lato massimo, per immagini molto allungate */
  maxSide: number;
  /** Qualità WebP per le foto */
  photoQuality: number;
  /** Qualità WebP per PNG e simili (screenshot, schemi): il testo mostra prima gli artefatti */
  graphicsQuality: number;
  /** Qualità JPEG dove il browser non sa produrre WebP (Safari) */
  jpegQuality: number;
  /** Sotto questa dimensione, e già entro i limiti, l'immagine resta com'è */
  keepBelowBytes: number;
  /** Se la ricompressione risparmia meno di così (frazione) si tiene l'originale */
  minSaving: number;
  /** Lato corto della miniatura */
  thumbSize: number;
  /** Miniatura quadrata (ritaglio centrale) invece che con le proporzioni dell'immagine */
  thumbSquare: boolean;
}

/**
 * Compromesso scelto per gli allegati delle note: ~5 MP (2560×1920 per una
 * foto 4:3) bastano per leggere appunti scritti a mano e lavagne anche
 * ingranditi; gli screenshot lunghi restano leggibili perché il limite è
 * sull'area e non sul lato. WebP 0.82 è visivamente vicino all'originale
 * per le foto e pesa una frazione di un JPEG da fotocamera.
 */
export const ATTACHMENT_COMPRESSION: ImageCompressionOptions = {
  maxPixels: 5_000_000,
  maxSide: 8192,
  photoQuality: 0.82,
  graphicsQuality: 0.9,
  jpegQuality: 0.86,
  keepBelowBytes: 200 * 1024,
  minSaving: 0.1,
  thumbSize: 240,
  thumbSquare: true,
};

/**
 * Foto di appunti da trascrivere con Gemini (/api/gemini). Il server le
 * riporta comunque a ~5 MP in JPEG 90: stesso limite di pixel, così non le
 * ridimensiona una seconda volta, e qualità alta perché i tratti sottili
 * della scrittura reggano anche la sua ricompressione.
 */
export const SCAN_COMPRESSION: ImageCompressionOptions = {
  maxPixels: 5_000_000,
  maxSide: 8192,
  photoQuality: 0.9,
  graphicsQuality: 0.9,
  jpegQuality: 0.92,
  keepBelowBytes: 200 * 1024,
  minSaving: 0.1,
  // Caselle 4:3 larghe ~250 px: 480 px di lato corto bastano anche su schermi 2x
  thumbSize: 480,
  thumbSquare: false,
};

/**
 * Foto del profilo, prima del ritaglio: l'avatar finale è 256×256, quindi
 * ~4 MP lasciano margine anche per ritagliare un dettaglio. Ridotta qui, in
 * un worker, il cropper non deve decodificare una foto da 12-50 MP bloccando
 * la pagina (spinner fermo per secondi sui telefoni).
 */
export const AVATAR_SOURCE_COMPRESSION: ImageCompressionOptions = {
  maxPixels: 4_000_000,
  maxSide: 4096,
  photoQuality: 0.92,
  graphicsQuality: 0.92,
  jpegQuality: 0.92,
  keepBelowBytes: 300 * 1024,
  minSaving: 0.1,
  // La miniatura non si usa: la più piccola possibile
  thumbSize: 16,
  thumbSquare: true,
};

export interface CompressedImage {
  /** Immagine da caricare: quella originale se comprimerla non conveniva */
  blob: Blob;
  /** Miniatura leggera da mostrare al posto dell'immagine intera */
  thumb: Blob;
  width: number;
  height: number;
}

/** Messaggi scambiati con il worker */
export interface ImageCompressionRequest {
  id: number;
  file: Blob;
  options: ImageCompressionOptions;
}

export type ImageCompressionResponse =
  | { id: number; ok: true; result: CompressedImage }
  | { id: number; ok: false };

/** Formati che non si ricodificano: animazioni (GIF) */
const KEEP_TYPES = /^image\/gif$/i;
/** Formati già efficienti: si ricodificano solo se vanno ridimensionati */
const COMPACT_TYPES = /^image\/(webp|avif)$/i;
/** Grafica (screenshot, schemi): qualità più alta, e può avere trasparenza */
const GRAPHICS_TYPES = /^image\/(png|bmp|x-icon|vnd\.microsoft\.icon)$/i;
/** Formati che possono avere trasparenza (il JPEG la perderebbe) */
const ALPHA_TYPES = /^image\/(png|webp|avif|gif|x-icon|vnd\.microsoft\.icon)$/i;

/**
 * Decodifica l'immagine (con l'orientamento EXIF), la riduce entro i limiti e
 * la ricodifica. Lancia un errore se il file non è un'immagine leggibile.
 */
export async function compressImage(source: Blob, options: ImageCompressionOptions): Promise<CompressedImage> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const { width, height } = bitmap;
    if (!width || !height) throw new Error('Empty image');

    const webp = await supportsWebp();
    const thumb = await encodeThumb(bitmap, options, webp, ALPHA_TYPES.test(source.type));

    const scale = targetScale(width, height, options);
    const resize = scale < 1;
    const keep =
      KEEP_TYPES.test(source.type) ||
      (!resize && (source.size <= options.keepBelowBytes || COMPACT_TYPES.test(source.type)));
    if (keep) return { blob: source, thumb, width, height };

    const output = outputFormat(source.type, webp, options);
    // Senza WebP la trasparenza resterebbe solo in PNG: inutile ricodificare a parità di dimensioni
    if (!output.type && !resize) return { blob: source, thumb, width, height };

    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = resample(bitmap, w, h);
    const blob = await canvas.convertToBlob({ type: output.type ?? 'image/png', quality: output.quality });

    // Già ben compressa: meglio l'originale che una seconda perdita di qualità per pochi byte
    if (!resize && blob.size > source.size * (1 - options.minSaving)) {
      return { blob: source, thumb, width, height };
    }
    return { blob, thumb, width: w, height: h };
  } finally {
    bitmap.close();
  }
}

/** Fattore di riduzione (≤ 1) per stare entro i pixel e il lato massimi */
function targetScale(width: number, height: number, options: ImageCompressionOptions): number {
  const byArea = Math.sqrt(options.maxPixels / (width * height));
  const bySide = options.maxSide / Math.max(width, height);
  return Math.min(1, byArea, bySide);
}

/** Formato di uscita; type assente = solo PNG possibile (trasparenza senza WebP) */
function outputFormat(
  sourceType: string,
  webp: boolean,
  options: ImageCompressionOptions,
): { type?: string; quality?: number } {
  if (webp) {
    const quality = GRAPHICS_TYPES.test(sourceType) ? options.graphicsQuality : options.photoQuality;
    return { type: 'image/webp', quality };
  }
  if (ALPHA_TYPES.test(sourceType)) return {};
  return { type: 'image/jpeg', quality: options.jpegQuality };
}

/**
 * Riduzione per dimezzamenti successivi e poi all'esatta misura: un solo
 * passaggio da 12 a 5 MP salterebbe pixel (aliasing, testo seghettato)
 * nei browser che non filtrano bene le riduzioni forti.
 */
function resample(source: ImageBitmap, width: number, height: number): OffscreenCanvas {
  let current: ImageBitmap | OffscreenCanvas = source;
  let cw = source.width;
  let ch = source.height;

  while (cw / 2 >= width && ch / 2 >= height) {
    const next = draw(current, Math.round(cw / 2), Math.round(ch / 2));
    if (current !== source) (current as OffscreenCanvas).width = 0; // libera subito la memoria
    current = next;
    cw = next.width;
    ch = next.height;
  }
  if (cw === width && ch === height && current !== source) return current as OffscreenCanvas;
  const result = draw(current, width, height);
  if (current !== source) (current as OffscreenCanvas).width = 0;
  return result;
}

function draw(
  source: ImageBitmap | OffscreenCanvas,
  width: number,
  height: number,
  crop?: { x: number; y: number; size: number },
): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (crop) ctx.drawImage(source, crop.x, crop.y, crop.size, crop.size, 0, 0, width, height);
  else ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * Miniatura con il lato corto di options.thumbSize: intera, oppure ritagliata
 * al centro in un quadrato come la mostra la casella (object-fit: cover)
 */
async function encodeThumb(
  bitmap: ImageBitmap,
  options: ImageCompressionOptions,
  webp: boolean,
  alpha: boolean,
): Promise<Blob> {
  const size = options.thumbSize;
  const side = Math.min(bitmap.width, bitmap.height);
  let canvas: OffscreenCanvas;
  if (options.thumbSquare) {
    // Prima si riduce l'intera immagine, poi si ritaglia: stessa qualità della riduzione principale
    const scale = Math.min(1, (size * 2) / side);
    const reduced = scale < 1 ? resample(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale)) : bitmap;
    const rs = Math.min(reduced.width, reduced.height);
    const out = Math.min(size, rs);
    canvas = draw(reduced, out, out, {
      x: Math.floor((reduced.width - rs) / 2),
      y: Math.floor((reduced.height - rs) / 2),
      size: rs,
    });
  } else {
    const scale = Math.min(1, size / side);
    canvas = resample(bitmap, Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  }
  const type = webp ? 'image/webp' : alpha ? 'image/png' : 'image/jpeg';
  return canvas.convertToBlob({ type, quality: 0.8 });
}

let webpSupport: Promise<boolean> | undefined;

/** Safari produce PNG quando gli si chiede WebP: si verifica una volta il tipo ottenuto */
function supportsWebp(): Promise<boolean> {
  webpSupport ??= (async () => {
    try {
      const probe = new OffscreenCanvas(1, 1);
      probe.getContext('2d');
      return (await probe.convertToBlob({ type: 'image/webp' })).type === 'image/webp';
    } catch {
      return false;
    }
  })();
  return webpSupport;
}
