/**
 * Allegati richiamati nel Markdown di una nota con il solo nome del file,
 * codificato: ![schema](schema%201.webp), [slide](slide.pdf). Quando la nota
 * viene mostrata, il nome diventa l'indirizzo dell'allegato: quello sul server
 * (/content/<nota>/<nome>) o, per una nota non ancora pubblicata, quello locale.
 *
 * Il renderer di marked è unico per tutta l'app: la pagina che mostra il
 * Markdown (nota o editor) registra qui come risolvere i nomi.
 */

/** Restituisce l'indirizzo dell'allegato `name`, o null se la nota non ha un allegato con quel nome */
export type AttachmentResolver = (name: string) => string | null;

let currentResolver: AttachmentResolver | null = null;

/**
 * Registra il resolver della pagina corrente. Restituisce la funzione per
 * toglierlo: non tocca quello di un'altra pagina registrato nel frattempo
 * (durante la transizione tra due pagine sono vive entrambe).
 */
export function setAttachmentResolver(resolver: AttachmentResolver): () => void {
  currentResolver = resolver;
  return () => {
    if (currentResolver === resolver) currentResolver = null;
  };
}

/**
 * Nome dell'allegato richiamato da un indirizzo del Markdown, o null se non è un
 * nome semplice: URL (https:, data:…), percorsi (/, \), ancore (#), query (?),
 * . e .. restano come sono. Così un testo non può puntare agli allegati di
 * un'altra nota. Gli stessi caratteri codificati (%23, %3F, %3A) fanno invece
 * parte del nome: "foto #1.png" si scrive foto%20%231.png.
 */
export function attachmentName(href: string | null | undefined): string | null {
  if (!href) return null;
  let raw = href.trim();
  if (raw.startsWith('./')) raw = raw.slice(2);
  if (!raw || /[\/\\?#]/.test(raw) || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  let name: string;
  try {
    name = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!name || name === '.' || name === '..' || /[\/\\\x00-\x1f]/.test(name)) return null;
  return name;
}

/** Indirizzo dell'allegato richiamato da href, o null se non è un allegato della nota mostrata */
export function resolveAttachmentHref(href: string | null | undefined): string | null {
  const name = attachmentName(href);
  return name && currentResolver ? currentResolver(name) : null;
}

/**
 * Riferimento da scrivere nel Markdown per l'allegato `name`. Oltre a
 * encodeURIComponent codifica anche le parentesi: una ")" non chiude la destinazione.
 */
export function attachmentReference(name: string): string {
  return encodeURIComponent(name).replace(/[()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

/** Il testo richiama l'allegato `name`, in una delle forme con cui si può scrivere */
export function isAttachmentReferenced(markdown: string, name: string): boolean {
  return [name, encodeURIComponent(name), attachmentReference(name), encodeURI(name)].some((form) =>
    markdown.includes(form)
  );
}

/**
 * Segnaposto di un'immagine in caricamento: ![Caricamento di foto.png…](#uploading-3).
 * L'ancora non porta da nessuna parte; nell'anteprima viene mostrata come testo.
 */
export const UPLOAD_PLACEHOLDER_HREF = /^#uploading-\d+$/;
export const UPLOAD_PLACEHOLDER_PATTERN = /!\[[^\]\n]*\]\(#uploading-\d+\)/g;
