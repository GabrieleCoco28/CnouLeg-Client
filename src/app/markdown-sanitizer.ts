import DOMPurify, { type Config } from 'dompurify';
import { Renderer, type Tokens } from 'marked';
import { UPLOAD_PLACEHOLDER_HREF, resolveAttachmentHref } from './markdown-attachments';

/*
 * Sanitizzazione del markdown delle note (scritto da altri utenti):
 * l'HTML prodotto da marked + KaTeX passa da DOMPurify prima di entrare
 * nella pagina (SANITIZE di ngx-markdown, vedi app.module.ts).
 *
 * Restano: formattazione, tabelle, immagini, link, <details>, <mark>,
 * <span id> per le ancore, le formule KaTeX (HTML con stili in linea, SVG e
 * MathML), i blocchi di codice e i diagrammi Mermaid (come testo).
 * Spariscono: script, gestori di eventi (onerror, onclick…), link
 * javascript:/data:, iframe/object/embed, moduli, <style>, e gli stili in
 * linea che posizionano un elemento sopra la pagina o caricano risorse.
 */

/** Istanza dedicata: gli hook non toccano altri usi di DOMPurify */
const purify = DOMPurify(window);

const CONFIG: Config = {
  USE_PROFILES: { html: true, svg: true, mathMl: true },
  // MathML delle formule KaTeX (per lettori di schermo e copia): il sorgente TeX è testo
  ADD_TAGS: ['semantics', 'annotation'],
  ADD_ATTR: ['encoding'],
  FORBID_TAGS: [
    'style', 'form', 'button', 'select', 'option', 'optgroup', 'textarea', 'fieldset',
    'dialog', 'template', 'iframe', 'frame', 'frameset', 'object', 'embed', 'portal',
    'link', 'meta', 'base',
  ],
  FORBID_ATTR: ['action', 'formaction', 'autofocus', 'target', 'ping'],
  ALLOW_UNKNOWN_PROTOCOLS: false,
};

/** Proprietà CSS in linea mai ammesse: sovrapposizioni alla pagina */
const BLOCKED_STYLE_PROPS = new Set(['z-index']);
const ALLOWED_POSITIONS = new Set(['static', 'relative']);
/** Valori che caricano risorse esterne (tracciamento) o eseguono codice nei browser vecchi */
const BLOCKED_STYLE_VALUE = /url\s*\(|image-set\s*\(|expression\s*\(|javascript:/i;

/** Elemento staccato usato dal browser per leggere gli stili (commenti ed escape già risolti) */
const styleParser = document.createElement('span');

/** Stile in linea ripulito; stringa vuota se non resta nulla */
function cleanStyle(css: string): string {
  const style = styleParser.style;
  style.cssText = css;
  const blocked = (prop: string, value: string) =>
    BLOCKED_STYLE_PROPS.has(prop) ||
    (prop === 'position' && !ALLOWED_POSITIONS.has(value)) ||
    BLOCKED_STYLE_VALUE.test(value);

  // Se non c'è nulla da togliere resta la forma compatta (es. "margin: 0 1em")
  const props = Array.from(style);
  if (!props.some((prop) => blocked(prop, style.getPropertyValue(prop)))) {
    const cleaned = style.cssText;
    styleParser.removeAttribute('style');
    return cleaned;
  }
  // Altrimenti proprietà per proprietà, senza i valori "initial" delle scorciatoie espanse
  const kept = props
    .map((prop) => [prop, style.getPropertyValue(prop)] as const)
    .filter(([prop, value]) => value !== 'initial' && !blocked(prop, value))
    .map(([prop, value]) => `${prop}: ${value}${style.getPropertyPriority(prop) ? ' !important' : ''};`);
  styleParser.removeAttribute('style');
  return kept.join(' ');
}

purify.addHook('uponSanitizeAttribute', (node, data) => {
  // Immagini allegate a una nota non ancora pubblicata: indirizzi locali di questa pagina
  if (data.attrName === 'src' && node.nodeName === 'IMG' && data.attrValue.startsWith(`blob:${location.origin}/`)) {
    data.forceKeepAttr = true;
    return;
  }
  if (data.attrName !== 'style') return;
  data.attrValue = cleanStyle(data.attrValue);
  if (!data.attrValue) data.keepAttr = false;
});

purify.addHook('afterSanitizeAttributes', (node) => {
  // Solo le caselle delle liste di attività ([ ] / [x]), e non modificabili
  if (node.tagName === 'INPUT') {
    node.setAttribute('type', 'checkbox');
    node.setAttribute('disabled', '');
    node.removeAttribute('name');
    node.removeAttribute('value');
  }
});

/** HTML sicuro da inserire nella pagina */
export function sanitizeMarkdownHtml(html: string): string {
  return purify.sanitize(html, CONFIG) as string;
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

/**
 * Renderer di marked: i blocchi ```mermaid diventano <div class="mermaid">
 * con il sorgente come testo. ngx-markdown lo inserirebbe come HTML, che
 * il browser interpreterebbe (e la sanitizzazione altererebbe, es. <<interface>>);
 * mermaid.run legge il contenuto e ne decodifica le entità, quindi riceve
 * il sorgente originale.
 */
export function createMarkdownRenderer(): Renderer {
  const renderer = new Renderer();
  const defaultCode = renderer.code.bind(renderer);
  renderer.code = (token: Tokens.Code) =>
    token.lang === 'mermaid' ? `<div class="mermaid">${escapeHtml(token.text)}</div>` : defaultCode(token);
  // Allegati richiamati per nome (![](schema.webp), [slide](slide.pdf)): l'indirizzo
  // del file. L'HTML risultante passa comunque da DOMPurify. Funzioni chiamate con
  // il this di marked (che ha il parser), non legate a questo renderer
  const defaultImage = renderer.image;
  renderer.image = function (this: Renderer, token: Tokens.Image) {
    // Immagine in caricamento nell'editor: testo, non un'immagine rotta
    if (UPLOAD_PLACEHOLDER_HREF.test(token.href)) {
      return `<span class="md-image-uploading">${escapeHtml(token.text)}</span>`;
    }
    const url = resolveAttachmentHref(token.href);
    return defaultImage.call(this, url ? { ...token, href: url } : token);
  };
  const defaultLink = renderer.link;
  renderer.link = function (this: Renderer, token: Tokens.Link) {
    const url = resolveAttachmentHref(token.href);
    return defaultLink.call(this, url ? { ...token, href: url } : token);
  };
  // ngx-markdown non sostituisce il renderer dei blocchi mermaid se è già esteso
  (renderer as unknown as Record<string, boolean>)['ɵNgxMarkdownRendererExtendedForMermaid'] = true;
  return renderer;
}
