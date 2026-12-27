/**
 * Zoom e trascinamento dei diagrammi Mermaid (Mermaid non li ha).
 *
 * - Pulsanti +, − e ripristino in alto a destra: compaiono al passaggio del mouse
 *   e sono sempre visibili sui dispositivi touch.
 * - Mouse: si trascina per spostare il diagramma. Ctrl/⌘ + rotellina, o il pizzico
 *   sul trackpad, fa lo zoom; la rotellina normale continua a scorrere la pagina.
 *   La rotellina orizzontale, o Maiusc + rotellina, sposta i diagrammi più larghi della nota.
 * - Touch: pizzico con due dita. Un dito sposta il diagramma solo se in quella
 *   direzione c'è altro da vedere, altrimenti scorre la pagina come sempre.
 *
 * Il diagramma parte intero, adattato alla larghezza della nota, e si ingrandisce
 * spostando e scalando l'SVG (translate + scale) dentro il riquadro .mermaid, che
 * taglia ciò che esce: niente più scorrimento orizzontale.
 */

export type MermaidZoomLabel = 'diagramZoomIn' | 'diagramZoomOut' | 'diagramZoomReset';

/**
 * Osserva un elemento host e aggiunge lo zoom a ogni diagramma Mermaid che vi
 * compare (ngx-markdown non attende mermaid.run(), quindi l'evento `ready` arriva
 * prima che gli SVG esistano). Restituisce una funzione di cleanup.
 */
export function observeMermaidZoom(host: HTMLElement, label: (key: MermaidZoomLabel) => string): () => void {
  const zoom = new MermaidZoom(label);
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      zoom.attach(host);
    });
  };

  const observer = new MutationObserver(schedule);
  observer.observe(host, { childList: true, subtree: true });
  schedule();

  return () => {
    observer.disconnect();
    zoom.destroy();
  };
}

const ZOOM_ATTR = 'data-zoom';
/**
 * Diagrammi disegnati da Mermaid dentro il div del blocco (anche l'SVG di Mermaid 13
 * ha la classe "mermaid", da qui il div); i messaggi di errore restano fermi
 */
const ZOOM_SELECTOR = `div.mermaid > svg:not([${ZOOM_ATTR}]):not([aria-roledescription="error"])`;
const ZOOMABLE_CLASS = 'mermaid-zoomable';
const CONTROLS_CLASS = 'mermaid-zoom-controls';

/** Zoom massimo minimo: i diagrammi molto larghi arrivano più in là (maxScale) */
const MAX_SCALE = 8;
/** Zoom di ogni clic sui pulsanti */
const BUTTON_FACTOR = 1.5;
/** Movimento minimo prima che un clic diventi un trascinamento */
const DRAG_THRESHOLD = 4;
/** Movimento minimo prima di decidere se il dito sposta il diagramma o scorre la pagina */
const TOUCH_THRESHOLD = 8;
/** Altezza minima massima del riquadro dei diagrammi larghi e bassi */
const MAX_BOX_HEIGHT = 400;
/**
 * Frazione della larghezza piena sotto la quale il testo di un diagramma diventa
 * difficile da leggere: il riquadro dei diagrammi larghi e bassi è alto quanto il
 * diagramma a questa larghezza, così si possono ingrandire
 */
const READABLE_FRACTION = 0.65;
const ANIMATION_MS = 200;
const EPSILON = 0.001;

/** Misure del riquadro e del diagramma (in coordinate del riquadro, senza zoom) */
interface Geometry {
  viewWidth: number;
  viewHeight: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

type TouchGesture =
  | { mode: 'pending'; startX: number; startY: number }
  | { mode: 'pan'; lastX: number; lastY: number }
  | { mode: 'pinch'; distance: number; scale: number; anchorX: number; anchorY: number; geometry: Geometry }
  /** Il gesto è del browser (scorrimento della pagina) fino a quando si alzano le dita */
  | { mode: 'native' };

/**
 * Aggiunge lo zoom ai diagrammi di un host man mano che compaiono. attach() va
 * richiamato dopo ogni rendering, destroy() quando l'host viene distrutto.
 */
export class MermaidZoom {
  private readonly diagrams = new Set<DiagramZoom>();
  private readonly byElement = new WeakMap<Element, DiagramZoom>();
  /** Riquadro più largo o più stretto (finestra, vista dell'editor): si ricalcolano i limiti */
  private readonly resizeObserver =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
          for (const entry of entries) this.byElement.get(entry.target)?.refresh();
        })
      : null;

  constructor(private readonly label: (key: MermaidZoomLabel) => string) {}

  attach(host: HTMLElement): void {
    // Diagrammi tolti dal DOM (nuovo rendering dell'anteprima): ResizeObserver li terrebbe in memoria
    for (const diagram of this.diagrams) {
      if (!diagram.svg.isConnected) this.release(diagram);
    }

    host.querySelectorAll<SVGSVGElement>(ZOOM_SELECTOR).forEach((svg) => {
      const viewport = svg.parentElement;
      // Senza viewBox l'SVG non si può scalare; largo 0 (anteprima nascosta) non si può
      // misurare: si riprova al prossimo rendering
      const viewBox = svg.viewBox.baseVal;
      if (!viewport || !viewBox?.width || !viewBox.height || !viewport.clientWidth) return;
      svg.setAttribute(ZOOM_ATTR, '');
      const previous = this.byElement.get(viewport);
      if (previous) this.release(previous);

      const diagram = new DiagramZoom(viewport, svg, this.label);
      this.diagrams.add(diagram);
      this.byElement.set(viewport, diagram);
      this.byElement.set(svg, diagram);
      this.resizeObserver?.observe(viewport);
      this.resizeObserver?.observe(svg);
    });
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    for (const diagram of this.diagrams) diagram.destroy();
    this.diagrams.clear();
  }

  private release(diagram: DiagramZoom): void {
    this.resizeObserver?.unobserve(diagram.viewport);
    this.resizeObserver?.unobserve(diagram.svg);
    this.diagrams.delete(diagram);
    diagram.destroy();
  }
}

class DiagramZoom {
  private scale = 1;
  private x = 0;
  private y = 0;

  private readonly controls: HTMLElement;
  private readonly zoomInButton: HTMLButtonElement;
  private readonly zoomOutButton: HTMLButtonElement;
  private readonly resetButton: HTMLButtonElement;
  private animationTimer = 0;
  /** Larghezza del diagramma a dimensione piena e quella minima ancora leggibile */
  private readonly naturalWidth: number;
  private readonly readableWidth: number;
  private readonly aspect: number;

  private mouse: { id: number; startX: number; startY: number; lastX: number; lastY: number; dragging: boolean } | null =
    null;
  /** Il clic che segue un trascinamento non deve aprire i link del diagramma */
  private suppressClick = false;
  private touch: TouchGesture | null = null;
  private touchMoved = false;

  private readonly listeners: [EventTarget, string, EventListener, AddEventListenerOptions | undefined][] = [];

  constructor(
    readonly viewport: HTMLElement,
    readonly svg: SVGSVGElement,
    label: (key: MermaidZoomLabel) => string
  ) {
    viewport.querySelector(`:scope > .${CONTROLS_CLASS}`)?.remove();
    viewport.classList.add(ZOOMABLE_CLASS);

    // Il diagramma parte intero, adattato alla larghezza della nota (Mermaid mette
    // width="100%" e la larghezza piena in max-width); la larghezza minima leggibile
    // serve solo a dimensionare il riquadro
    const viewBox = svg.viewBox.baseVal;
    this.naturalWidth = parseFloat(svg.style.maxWidth) || viewBox.width;
    this.readableWidth = this.naturalWidth * READABLE_FRACTION;
    this.aspect = viewBox.height / viewBox.width;

    this.controls = document.createElement('div');
    this.controls.className = CONTROLS_CLASS;
    this.zoomInButton = this.button('in', label('diagramZoomIn'), () => this.zoomBy(BUTTON_FACTOR));
    this.zoomOutButton = this.button('out', label('diagramZoomOut'), () => this.zoomBy(1 / BUTTON_FACTOR));
    this.resetButton = this.button('reset', label('diagramZoomReset'), () => this.reset());
    viewport.append(this.controls);

    this.listen(viewport, 'pointerdown', this.onPointerDown);
    this.listen(viewport, 'pointermove', this.onPointerMove);
    this.listen(viewport, 'pointerup', this.onPointerEnd);
    this.listen(viewport, 'pointercancel', this.onPointerEnd);
    this.listen(viewport, 'click', this.onClick, { capture: true });
    this.listen(viewport, 'dragstart', (e) => e.preventDefault());
    this.listen(viewport, 'wheel', this.onWheel, { passive: false });
    this.listen(viewport, 'touchstart', this.onTouchStart, { passive: true });
    this.listen(viewport, 'touchmove', this.onTouchMove, { passive: false });
    this.listen(viewport, 'touchend', this.onTouchEnd, { passive: false });
    this.listen(viewport, 'touchcancel', () => (this.touch = null));

    this.updateMinHeight();
    this.updateControls(this.geometry());
  }

  /** Dimensioni cambiate: stessa vista, entro i nuovi limiti */
  refresh(): void {
    this.updateMinHeight();
    const g = this.geometry();
    this.set(Math.max(this.scale, minScale(g)), this.x, this.y, g, false);
  }

  destroy(): void {
    clearTimeout(this.animationTimer);
    for (const [target, type, listener, options] of this.listeners) {
      target.removeEventListener(type, listener, options);
    }
    this.listeners.length = 0;
  }

  // --- Vista ---

  /**
   * Riquadro abbastanza alto da poter ingrandire anche i diagrammi larghi e bassi:
   * alto come il diagramma alla larghezza leggibile, al massimo MAX_BOX_HEIGHT e il 60% dello schermo.
   * Mai più basso dei pulsanti dello zoom, che altrimenti il riquadro taglierebbe.
   * Il diagramma resta centrato in verticale (vedi _markdown-content.scss)
   */
  private updateMinHeight(): void {
    const width = this.viewport.clientWidth;
    const fitted = Math.min(width, this.naturalWidth) * this.aspect;
    const readable = clamp(width, this.readableWidth, this.naturalWidth) * this.aspect;
    const target = Math.min(readable, MAX_BOX_HEIGHT, window.innerHeight * 0.6);
    const style = getComputedStyle(this.viewport);
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    // Pulsanti con lo stesso margine sopra e sotto (0 in stampa, dove sono nascosti)
    const controls = this.controls.offsetHeight + 2 * this.controls.offsetTop;
    const height = Math.max(target > fitted + 1 ? target + padding : 0, controls);
    const minHeight = height > fitted + padding + 1 ? `${Math.round(height)}px` : '';
    if (this.viewport.style.minHeight !== minHeight) this.viewport.style.minHeight = minHeight;
  }

  /** Zoom massimo: almeno il doppio della dimensione piena, per leggere i diagrammi molto grandi */
  private maxScale(g: Geometry): number {
    return g.width ? Math.max(MAX_SCALE, (2 * this.naturalWidth) / g.width) : MAX_SCALE;
  }

  private zoomBy(factor: number): void {
    this.zoomAt(this.viewport.clientWidth / 2, this.viewport.clientHeight / 2, this.scale * factor, true);
  }

  /** Zoom che tiene fermo sotto (px, py) il punto del diagramma che c'era prima */
  private zoomAt(px: number, py: number, target: number, animate: boolean): void {
    const g = this.geometry();
    const scale = clamp(target, minScale(g), this.maxScale(g));
    const anchorX = (px - g.left - this.x) / this.scale;
    const anchorY = (py - g.top - this.y) / this.scale;
    this.set(scale, px - g.left - anchorX * scale, py - g.top - anchorY * scale, g, animate);
  }

  private panBy(dx: number, dy: number): void {
    this.set(this.scale, this.x + dx, this.y + dy, this.geometry(), false);
  }

  /** Spostando il diagramma di (dx, dy) si vedrebbe qualcosa di nuovo? */
  private canPan(dx: number, dy: number): boolean {
    const g = this.geometry();
    const x = clampOffset(this.x + dx, g.viewWidth, g.left, g.width * this.scale);
    const y = clampOffset(this.y + dy, g.viewHeight, g.top, g.height * this.scale);
    return Math.abs(x - this.x) > 0.5 || Math.abs(y - this.y) > 0.5;
  }

  private reset(): void {
    this.set(1, 0, 0, this.geometry(), true);
  }

  private set(scale: number, x: number, y: number, g: Geometry, animate: boolean): void {
    this.scale = scale;
    this.x = clampOffset(x, g.viewWidth, g.left, g.width * scale);
    this.y = clampOffset(y, g.viewHeight, g.top, g.height * scale);
    const identity = Math.abs(scale - 1) < EPSILON && Math.abs(this.x) < 0.5 && Math.abs(this.y) < 0.5;
    if (identity) {
      this.scale = 1;
      this.x = 0;
      this.y = 0;
    }

    clearTimeout(this.animationTimer);
    this.viewport.classList.toggle('is-animating', animate);
    if (animate) {
      this.animationTimer = window.setTimeout(() => this.viewport.classList.remove('is-animating'), ANIMATION_MS + 50);
    }
    this.svg.style.transform = identity ? '' : `translate(${this.x}px, ${this.y}px) scale(${this.scale})`;
    this.updateControls(g);
  }

  private updateControls(g: Geometry): void {
    const identity = this.scale === 1 && this.x === 0 && this.y === 0;
    this.zoomInButton.disabled = this.scale >= this.maxScale(g) - EPSILON;
    this.zoomOutButton.disabled = this.scale <= minScale(g) + EPSILON;
    this.resetButton.disabled = identity;
    this.viewport.classList.toggle(
      'is-pannable',
      g.width * this.scale > g.viewWidth + 1 || g.height * this.scale > g.viewHeight + 1
    );
  }

  /**
   * Misure lette dalla trasformazione davvero applicata, così restano giuste anche
   * durante l'animazione dei pulsanti
   */
  private geometry(): Geometry {
    const view = this.viewport.getBoundingClientRect();
    const box = this.svg.getBoundingClientRect();
    const transform = getComputedStyle(this.svg).transform;
    const matrix = new DOMMatrixReadOnly(transform && transform !== 'none' ? transform : undefined);
    return {
      viewWidth: this.viewport.clientWidth,
      viewHeight: this.viewport.clientHeight,
      left: box.left - view.left - this.viewport.clientLeft - matrix.e,
      top: box.top - view.top - this.viewport.clientTop - matrix.f,
      width: box.width / (matrix.a || 1),
      height: box.height / (matrix.d || 1),
    };
  }

  /** Coordinate della pagina → coordinate del riquadro */
  private local(clientX: number, clientY: number): { x: number; y: number } {
    const view = this.viewport.getBoundingClientRect();
    return { x: clientX - view.left - this.viewport.clientLeft, y: clientY - view.top - this.viewport.clientTop };
  }

  // --- Mouse e penna ---

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' || e.button !== 0 || this.isControl(e.target)) return;
    this.mouse = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, dragging: false };
  };

  private onPointerMove = (e: PointerEvent): void => {
    const mouse = this.mouse;
    if (!mouse || e.pointerId !== mouse.id) return;
    // Tasto rilasciato fuori dal diagramma prima di iniziare a trascinare
    if (e.buttons === 0) {
      this.mouse = null;
      return;
    }
    if (!mouse.dragging) {
      if (Math.hypot(e.clientX - mouse.startX, e.clientY - mouse.startY) < DRAG_THRESHOLD) return;
      if (!this.viewport.classList.contains('is-pannable')) {
        this.mouse = null;
        return;
      }
      mouse.dragging = true;
      this.viewport.setPointerCapture(e.pointerId);
      this.viewport.classList.add('is-dragging');
    }
    this.panBy(e.clientX - mouse.lastX, e.clientY - mouse.lastY);
    mouse.lastX = e.clientX;
    mouse.lastY = e.clientY;
  };

  private onPointerEnd = (e: PointerEvent): void => {
    const mouse = this.mouse;
    if (!mouse || e.pointerId !== mouse.id) return;
    this.mouse = null;
    if (!mouse.dragging) return;
    this.viewport.classList.remove('is-dragging');
    if (this.viewport.hasPointerCapture(e.pointerId)) this.viewport.releasePointerCapture(e.pointerId);
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false));
  };

  private onClick = (e: Event): void => {
    if (!this.suppressClick) return;
    this.suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  };

  private onWheel = (e: WheelEvent): void => {
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.viewport.clientHeight : 1;
    if (e.ctrlKey || e.metaKey) {
      // Senza preventDefault il browser ingrandirebbe tutta la pagina
      e.preventDefault();
      const delta = e.deltaY * unit;
      // Il pizzico sul trackpad manda tanti delta piccoli, la rotellina pochi e grandi
      const factor = Math.exp(-delta * (Math.abs(delta) < 40 ? 0.01 : 0.002));
      const point = this.local(e.clientX, e.clientY);
      this.zoomAt(point.x, point.y, this.scale * clamp(factor, 0.5, 2), false);
      return;
    }
    // Trackpad in orizzontale, o Maiusc + rotellina se il browser non lo converte già
    const horizontal = e.deltaX ? Math.abs(e.deltaX) > Math.abs(e.deltaY) : e.shiftKey;
    if (!horizontal) return;
    const dx = -(e.deltaX || e.deltaY) * unit;
    if (!this.canPan(dx, 0)) return;
    e.preventDefault();
    this.panBy(dx, 0);
  };

  // --- Touch ---

  private onTouchStart = (e: TouchEvent): void => {
    if (this.isControl(e.target) || this.touch?.mode === 'native') return;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      this.touch = { mode: 'pending', startX: t.clientX, startY: t.clientY };
      this.touchMoved = false;
    } else if (e.touches.length >= 2) {
      this.startPinch(e.touches);
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    let gesture = this.touch;
    if (!gesture || gesture.mode === 'native') return;

    if (gesture.mode === 'pending') {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - gesture.startX;
      const dy = t.clientY - gesture.startY;
      if (Math.hypot(dx, dy) < TOUCH_THRESHOLD) return;
      // Il diagramma prende il gesto solo se nella direzione del dito c'è altro da vedere
      const ours = e.cancelable && (Math.abs(dx) > Math.abs(dy) ? this.canPan(dx, 0) : this.canPan(0, dy));
      if (!ours) {
        this.touch = { mode: 'native' };
        return;
      }
      gesture = this.touch = { mode: 'pan', lastX: gesture.startX, lastY: gesture.startY };
    }

    // La pagina ha già iniziato a scorrere: il gesto ormai è del browser
    if (!e.cancelable) {
      this.touch = { mode: 'native' };
      return;
    }
    e.preventDefault();
    this.touchMoved = true;

    if (gesture.mode === 'pan') {
      const t = e.touches[0];
      this.panBy(t.clientX - gesture.lastX, t.clientY - gesture.lastY);
      gesture.lastX = t.clientX;
      gesture.lastY = t.clientY;
    } else if (gesture.mode === 'pinch' && e.touches.length >= 2) {
      const [a, b] = [e.touches[0], e.touches[1]];
      const g = gesture.geometry;
      const scale = clamp(
        (gesture.scale * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / gesture.distance,
        minScale(g),
        this.maxScale(g)
      );
      const mid = this.local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      this.set(scale, mid.x - g.left - gesture.anchorX * scale, mid.y - g.top - gesture.anchorY * scale, g, false);
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    const gesture = this.touch;
    if (!gesture) return;
    if (e.touches.length === 0) {
      // Niente clic sui link alla fine di uno spostamento
      if (this.touchMoved && e.cancelable) e.preventDefault();
      this.touch = null;
    } else if (gesture.mode === 'pinch' && e.touches.length === 1) {
      // Si alza un dito: si continua a spostare con l'altro
      const t = e.touches[0];
      this.touch = { mode: 'pan', lastX: t.clientX, lastY: t.clientY };
    }
  };

  private startPinch(touches: TouchList): void {
    const [a, b] = [touches[0], touches[1]];
    const g = this.geometry();
    const mid = this.local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    this.touch = {
      mode: 'pinch',
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
      scale: this.scale,
      anchorX: (mid.x - g.left - this.x) / this.scale,
      anchorY: (mid.y - g.top - this.y) / this.scale,
      geometry: g,
    };
  }

  // --- Utilità ---

  private button(kind: string, text: string, action: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `mermaid-zoom-button mermaid-zoom-${kind}`;
    button.title = text;
    button.setAttribute('aria-label', text);
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      action();
    });
    this.controls.append(button);
    return button;
  }

  private isControl(target: EventTarget | null): boolean {
    return target instanceof Node && this.controls.contains(target);
  }

  private listen<E extends Event>(
    target: EventTarget,
    type: string,
    listener: (e: E) => void,
    options?: AddEventListenerOptions
  ): void {
    target.addEventListener(type, listener as EventListener, options);
    this.listeners.push([target, type, listener as EventListener, options]);
  }
}

/** Zoom minimo: il diagramma intero, com'è all'inizio */
function minScale(g: Geometry): number {
  if (!g.width || !g.height) return 1;
  return Math.min(1, g.viewWidth / g.width, g.viewHeight / g.height);
}

/**
 * Spostamento consentito su un asse: un diagramma più piccolo del riquadro resta
 * centrato, uno più grande non può lasciare spazi vuoti ai bordi
 */
function clampOffset(offset: number, view: number, start: number, size: number): number {
  if (size <= view) return (view - size) / 2 - start;
  return clamp(offset, view - start - size, -start);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
