import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  Inject,
  OnDestroy,
  QueryList,
  ViewChild,
  ViewChildren,
  inject,
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Router, Scroll } from '@angular/router';
import { Subscription, filter, take } from 'rxjs';
import { TranslatorService } from '../translator.service';

export interface MediaItem {
  url: string;
  name: string;
  type: 'image' | 'video';
}

export interface MediaViewerData {
  items: MediaItem[];
  index: number;
}

/** Estensione da aggiungere al nome scaricato se non ce l'ha, in base al tipo del file */
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

/** Per quanto resta visibile l'avviso di download non riuscito */
const DOWNLOAD_NOTICE_MS = 4000;

/** Nome del file scaricato: quello mostrato, senza cartelle, con l'estensione se manca */
export function downloadFileName(name: string, mimeType: string): string {
  const base = (name.split(/[\\/]/).pop() ?? '').trim() || 'cnouleg';
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  const extension = EXTENSIONS[mimeType.split(';')[0].trim().toLowerCase()];
  return extension ? `${base}.${extension}` : base;
}

/** Marca la voce di cronologia aggiunta all'apertura, così "indietro" chiude il viewer */
const HISTORY_FLAG = 'mediaViewer';

/** Ingrandimento di un clic (PC) o di un doppio tocco (telefono), come WhatsApp */
const TAP_ZOOM = 2.5;
/** Ingrandimento dei tasti + e − */
const KEY_ZOOM_FACTOR = 1.5;
/** Due tocchi entro questo tempo e questa distanza sono un doppio tocco */
const DOUBLE_TAP_MS = 280;
const DOUBLE_TAP_DISTANCE = 30;
/** Oltre questo movimento un tocco o un clic diventa un trascinamento */
const MOVE_THRESHOLD = 6;
const ZOOM_ANIMATION_MS = 220;

/** Ingrandimento della foto corrente: scala e spostamento dal centro, in pixel */
interface ZoomState {
  scale: number;
  x: number;
  y: number;
}

/** Gesto touch in corso sulla foto corrente */
type TouchGesture =
  | { mode: 'tap'; startX: number; startY: number; time: number }
  | { mode: 'pan'; lastX: number; lastY: number }
  | { mode: 'pinch'; distance: number; start: ZoomState; anchorX: number; anchorY: number }
  /** Gesto lasciato al browser (swipe tra le foto) fino al rilascio */
  | { mode: 'native' };

/**
 * Visualizzatore a tutto schermo per le immagini e i video di una nota.
 * Scorrimento nativo (scroll-snap) con swipe, rotella, frecce e tastiera;
 * supporta lo schermo intero e si chiude con Esc, click fuori o tasto indietro.
 */
@Component({
  selector: 'app-media-viewer',
  templateUrl: './media-viewer.component.html',
  styleUrls: ['./media-viewer.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class MediaViewerComponent implements AfterViewInit, OnDestroy {
  @ViewChild('viewer', { static: true }) viewerRef!: ElementRef<HTMLElement>;
  @ViewChild('track', { static: true }) trackRef!: ElementRef<HTMLElement>;
  @ViewChildren('video') videoRefs!: QueryList<ElementRef<HTMLVideoElement>>;
  @ViewChildren('image') imageRefs!: QueryList<ElementRef<HTMLImageElement>>;

  readonly items: MediaItem[];
  index: number;
  readonly loaded = new Set<number>();
  readonly failed = new Set<number>();
  readonly fullscreenSupported =
    typeof document !== 'undefined' && !!document.fullscreenEnabled;
  isFullscreen = false;
  /** Barre nascoste con un tap sull'immagine, per vederla senza distrazioni */
  chromeHidden = false;
  /** Foto corrente ingrandita: niente swipe tra le foto, frecce e pallini nascosti */
  zoomed = false;

  private zoom: ZoomState = { scale: 1, x: 0, y: 0 };
  /** Trascinamento col mouse della foto ingrandita */
  private drag?: { id: number; startX: number; startY: number; lastX: number; lastY: number; moved: boolean };
  /** Il clic che chiude un trascinamento non deve anche cambiare lo zoom */
  private suppressClick = false;
  private touch?: TouchGesture;
  private lastTap?: { x: number; y: number; time: number };
  private singleTapTimer?: ReturnType<typeof setTimeout>;
  private zoomAnimationTimer?: ReturnType<typeof setTimeout>;
  private readonly removeListeners: Array<() => void> = [];

  private wheelLocked = false;
  /** Destinazione di uno scroll animato: gli eventi intermedi vanno ignorati */
  private scrollTarget: number | null = null;
  private scrollTargetTimer?: ReturnType<typeof setTimeout>;
  private closedByHistory = false;
  /** Posizione della pagina sotto il viewer, presa all'apertura (vedi keepPageScroll) */
  private pageScrollY = 0;
  private readonly router = inject(Router);
  private keySub?: Subscription;

  /** Download in corso: spinner al posto dell'icona */
  downloading = false;
  /** Download non riuscito: avviso dentro il viewer per qualche secondo */
  downloadFailed = false;
  private downloadNoticeTimer?: ReturnType<typeof setTimeout>;

  constructor(
    @Inject(MAT_DIALOG_DATA) data: MediaViewerData,
    private dialogRef: MatDialogRef<MediaViewerComponent>,
    public translator: TranslatorService,
    private cdr: ChangeDetectorRef,
  ) {
    this.items = data.items;
    this.index = Math.min(Math.max(data.index, 0), Math.max(this.items.length - 1, 0));

    history.pushState({ ...(history.state ?? {}), [HISTORY_FLAG]: true }, '');

    this.keySub = dialogRef.keydownEvents().subscribe((e) => this.onKeydown(e));
  }

  /**
   * Scarica l'elemento mostrato. Il file sta sul dominio dell'API, dove l'attributo
   * download di un link viene ignorato (il browser aprirebbe la foto o il video): lo si
   * legge con fetch (il server risponde con CORS aperto) e lo si salva da un URL locale,
   * col suo nome. Vale anche per gli URL blob: dell'editor.
   */
  async download(): Promise<void> {
    const item = this.current;
    if (!item || this.downloading) return;
    this.downloading = true;
    this.downloadFailed = false;
    clearTimeout(this.downloadNoticeTimer);
    try {
      const response = await fetch(item.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = downloadFileName(item.name, blob.type);
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Il browser ha già preso il file: l'URL locale si libera poco dopo
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      this.downloadFailed = true;
      this.downloadNoticeTimer = setTimeout(() => {
        this.downloadFailed = false;
        this.cdr.markForCheck();
      }, DOWNLOAD_NOTICE_MS);
    } finally {
      this.downloading = false;
      this.cdr.markForCheck();
    }
  }

  /** Apre il viewer in un dialog a schermo pieno */
  static open(dialog: MatDialog, data: MediaViewerData): MatDialogRef<MediaViewerComponent> {
    // Letta prima dell'apertura: col dialog aperto la pagina è bloccata e scrollY vale 0
    const pageScrollY = window.scrollY;
    const ref = dialog.open(MediaViewerComponent, {
      data,
      panelClass: 'media-viewer-panel',
      backdropClass: 'media-viewer-backdrop',
      width: '100vw',
      height: '100dvh',
      maxWidth: '100vw',
      maxHeight: '100dvh',
      autoFocus: 'dialog',
      restoreFocus: true,
      closeOnNavigation: false,
    });
    ref.componentInstance.pageScrollY = pageScrollY;
    return ref;
  }

  get current(): MediaItem | undefined {
    return this.items[this.index];
  }

  get hasPrev(): boolean {
    return this.index > 0;
  }

  get hasNext(): boolean {
    return this.index < this.items.length - 1;
  }

  ngAfterViewInit(): void {
    this.scrollToIndex(this.index, false);
    // Il video su cui si è cliccato parte subito, come nel vecchio slider
    this.playCurrentVideo();

    // Gesti dello zoom: a mano, non passivi (preventDefault) e senza un change detection a ogni movimento
    const track = this.trackRef.nativeElement;
    this.listen(track, 'pointerdown', this.onPointerDown);
    this.listen(track, 'pointermove', this.onPointerMove);
    this.listen(track, 'pointerup', this.onPointerEnd);
    this.listen(track, 'pointercancel', this.onPointerEnd);
    this.listen(track, 'touchstart', this.onTouchStart, { passive: false });
    this.listen(track, 'touchmove', this.onTouchMove, { passive: false });
    this.listen(track, 'touchend', this.onTouchEnd, { passive: false });
    this.listen(track, 'touchcancel', this.onTouchEnd, { passive: false });
    // Safari su iPhone: il pizzico non deve ingrandire la pagina
    this.listen(this.viewerRef.nativeElement, 'gesturestart', (e: Event) => e.preventDefault());
  }

  ngOnDestroy(): void {
    clearTimeout(this.downloadNoticeTimer);
    this.removeListeners.forEach((remove) => remove());
    clearTimeout(this.singleTapTimer);
    clearTimeout(this.zoomAnimationTimer);
    this.keySub?.unsubscribe();
    clearTimeout(this.scrollTargetTimer);
    this.pauseAllVideos();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    this.keepPageScroll();
    // Chiuso con X/Esc/click fuori: si toglie la voce di cronologia aggiunta all'apertura
    if (!this.closedByHistory && history.state?.[HISTORY_FLAG]) {
      history.back();
    }
  }

  /**
   * Chiudendo, la voce di cronologia del viewer se ne va (Indietro del browser o
   * history.back()): il router lo vede come un ritorno allo stesso indirizzo e, con
   * scrollPositionRestoration 'top', porterebbe la pagina in cima. Dopo il suo
   * scroll (microtask: prima che la pagina venga disegnata) la si rimette dov'era.
   */
  private keepPageScroll(): void {
    const top = this.pageScrollY;
    const sub = this.router.events
      .pipe(filter((e): e is Scroll => e instanceof Scroll), take(1))
      .subscribe(() => queueMicrotask(() => window.scrollTo({ top, behavior: 'instant' })));
    setTimeout(() => sub.unsubscribe(), 1000);
  }

  // ---------------------------------------------------------------- navigazione

  prev(): void {
    if (this.hasPrev) this.scrollToIndex(this.index - 1);
  }

  next(): void {
    if (this.hasNext) this.scrollToIndex(this.index + 1);
  }

  goTo(i: number): void {
    if (i !== this.index) this.scrollToIndex(i);
  }

  private scrollToIndex(i: number, smooth = true): void {
    const track = this.trackRef.nativeElement;
    clearTimeout(this.scrollTargetTimer);
    this.scrollTarget = smooth ? i : null;
    if (smooth) {
      // Rete di sicurezza se l'animazione viene interrotta (es. da uno swipe)
      this.scrollTargetTimer = setTimeout(() => (this.scrollTarget = null), 900);
    }
    track.scrollTo({
      left: i * track.clientWidth,
      behavior: smooth ? 'smooth' : 'instant',
    });
    this.setIndex(i);
  }

  private setIndex(i: number): void {
    if (i === this.index) return;
    // La foto lasciata torna intera
    this.resetZoom(false);
    this.index = i;
    this.pauseAllVideos();
    this.playCurrentVideo();
    // Scroll e rotella non fanno partire da soli il change detection del dialog
    this.cdr.detectChanges();
  }

  /** L'elemento attivo segue lo scroll (swipe, trackpad, scroll-snap) */
  onScroll(): void {
    const track = this.trackRef.nativeElement;
    if (!track.clientWidth) return;
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (this.scrollTarget !== null) {
      if (i === this.scrollTarget) this.scrollTarget = null;
      return;
    }
    this.setIndex(Math.min(Math.max(i, 0), this.items.length - 1));
  }

  /**
   * Rotella: con Ctrl/⌘ (o il pizzico sul trackpad, che arriva così) ingrandisce
   * sotto il cursore; sulla foto ingrandita la sposta; altrimenti, in verticale,
   * passa all'elemento successivo o precedente
   */
  onWheel(e: WheelEvent): void {
    const image = this.currentImage();
    if (image && (e.ctrlKey || e.metaKey || this.zoomed)) {
      e.preventDefault();
      const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1;
      if (e.ctrlKey || e.metaKey) {
        const delta = Math.max(-50, Math.min(50, e.deltaY * unit));
        this.zoomAt(image, this.zoom.scale * Math.exp(-delta * 0.01), e.clientX, e.clientY, false);
      } else {
        this.panBy(image, -e.deltaX * unit, -e.deltaY * unit);
      }
      return;
    }
    if (this.items.length < 2 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    if (this.wheelLocked || Math.abs(e.deltaY) < 4) return;
    this.wheelLocked = true;
    setTimeout(() => (this.wheelLocked = false), 420);
    if (e.deltaY > 0) this.next();
    else this.prev();
  }

  private onKeydown(e: KeyboardEvent): void {
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault();
        this.next();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        this.prev();
        break;
      case 'Home':
        e.preventDefault();
        this.goTo(0);
        break;
      case 'End':
        e.preventDefault();
        this.goTo(this.items.length - 1);
        break;
      case '+':
      case '=':
        this.zoomByKey(KEY_ZOOM_FACTOR);
        break;
      case '-':
      case '_':
        this.zoomByKey(1 / KEY_ZOOM_FACTOR);
        break;
      case '0':
        if (this.zoomed) this.resetZoom(true);
        break;
      case 'f':
      case 'F':
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.toggleFullscreen();
        }
        break;
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    // Le misure della foto cambiano: si riparte dalla foto intera
    this.resetZoom(false);
    // Dopo un resize lo scroll resterebbe a metà tra due elementi
    this.scrollToIndex(this.index, false);
  }

  // ----------------------------------------------------------- schermo intero

  toggleFullscreen(): void {
    if (!this.fullscreenSupported) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      this.viewerRef.nativeElement.requestFullscreen().catch(() => {});
    }
  }

  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    this.isFullscreen = document.fullscreenElement === this.viewerRef.nativeElement;
    this.resetZoom(false);
    this.cdr.detectChanges();
    // Le dimensioni cambiano: si riallinea l'elemento corrente
    requestAnimationFrame(() => this.scrollToIndex(this.index, false));
  }

  // ------------------------------------------------------------------ chiusura

  close(): void {
    this.dialogRef.close();
  }

  @HostListener('window:popstate')
  onPopState(): void {
    this.closedByHistory = true;
    this.dialogRef.close();
  }

  /** Click sullo sfondo attorno al contenuto: chiude */
  onSlideClick(e: MouseEvent): void {
    if (e.target === e.currentTarget) this.close();
  }

  private toggleChrome(): void {
    this.chromeHidden = !this.chromeHidden;
    this.cdr.detectChanges();
  }

  // ---------------------------------------------------------------------- zoom

  /**
   * Clic col mouse sulla foto: ingrandisce sul punto cliccato o torna alla foto
   * intera (come WhatsApp). Il tocco lo gestisce onTouchEnd, che annulla questo clic
   */
  onImageClick(e: MouseEvent, i: number): void {
    // Non arriva allo sfondo della slide, che chiuderebbe il viewer
    e.stopPropagation();
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    const image = e.currentTarget as HTMLImageElement;
    if (i !== this.index || !this.loaded.has(i)) return;
    this.toggleZoomAt(image, e.clientX, e.clientY);
  }

  private toggleZoomAt(image: HTMLImageElement, clientX: number, clientY: number): void {
    if (this.zoomed) this.resetZoom(true);
    else this.zoomAt(image, TAP_ZOOM, clientX, clientY, true);
  }

  private zoomByKey(factor: number): void {
    const image = this.currentImage();
    if (!image) return;
    const rect = image.parentElement!.getBoundingClientRect();
    this.zoomAt(image, this.zoom.scale * factor, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
  }

  /** Foto corrente, se è un'immagine già caricata */
  private currentImage(): HTMLImageElement | undefined {
    if (this.current?.type !== 'image' || !this.loaded.has(this.index)) return undefined;
    return this.imageRefs?.find((ref) => Number(ref.nativeElement.dataset['index']) === this.index)?.nativeElement;
  }

  /**
   * Misure della foto senza zoom, nella slide (che la ritaglia): la slide è il suo
   * offsetParent, e gli offset non risentono della trasformazione
   */
  private geometry(image: HTMLImageElement) {
    const slide = image.parentElement!;
    return {
      slide,
      viewWidth: slide.clientWidth,
      viewHeight: slide.clientHeight,
      centerX: image.offsetLeft + image.offsetWidth / 2,
      centerY: image.offsetTop + image.offsetHeight / 2,
      width: image.offsetWidth,
      height: image.offsetHeight,
    };
  }

  /** Zoom massimo: almeno 4×, di più per le foto grandi, così si arriva ai pixel veri */
  private maxScale(image: HTMLImageElement): number {
    const ratio = image.offsetWidth ? image.naturalWidth / image.offsetWidth : 1;
    return Math.min(10, Math.max(4, ratio * 2));
  }

  /**
   * Ingrandisce a `scale` tenendo fermo il punto dello schermo (clientX, clientY):
   * il punto della foto sotto il cursore o tra le dita resta lì
   */
  private zoomAt(image: HTMLImageElement, scale: number, clientX: number, clientY: number, animate: boolean): void {
    const g = this.geometry(image);
    const rect = g.slide.getBoundingClientRect();
    const target = Math.min(this.maxScale(image), Math.max(1, scale));
    // Punto rispetto al centro della foto non ingrandita
    const qx = clientX - rect.left - g.centerX;
    const qy = clientY - rect.top - g.centerY;
    const { scale: s, x, y } = this.zoom;
    this.setZoom(image, { scale: target, x: qx - (target * (qx - x)) / s, y: qy - (target * (qy - y)) / s }, animate);
  }

  private panBy(image: HTMLImageElement, dx: number, dy: number): void {
    this.setZoom(image, { ...this.zoom, x: this.zoom.x + dx, y: this.zoom.y + dy }, false);
  }

  /**
   * Applica lo zoom, tenendo la foto dentro lo schermo: se è più grande non si
   * vede lo sfondo oltre i bordi, se è più piccola resta tutta visibile
   */
  private setZoom(image: HTMLImageElement, next: ZoomState, animate: boolean): void {
    const g = this.geometry(image);
    const scale = next.scale < 1.001 ? 1 : next.scale;
    const clampAxis = (value: number, size: number, view: number, center: number) => {
      const a = size / 2 - center;
      const b = view - center - size / 2;
      return Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b));
    };
    this.zoom =
      scale === 1
        ? { scale: 1, x: 0, y: 0 }
        : {
            scale,
            x: clampAxis(next.x, g.width * scale, g.viewWidth, g.centerX),
            y: clampAxis(next.y, g.height * scale, g.viewHeight, g.centerY),
          };
    this.applyTransform(image, animate);
    const zoomed = scale > 1;
    if (zoomed !== this.zoomed) {
      this.zoomed = zoomed;
      this.cdr.detectChanges();
    }
  }

  private applyTransform(image: HTMLImageElement, animate: boolean): void {
    clearTimeout(this.zoomAnimationTimer);
    image.classList.toggle('zoom-animating', animate);
    if (animate) this.zoomAnimationTimer = setTimeout(() => image.classList.remove('zoom-animating'), ZOOM_ANIMATION_MS);
    const { scale, x, y } = this.zoom;
    image.style.transform = scale === 1 ? '' : `translate(${x}px, ${y}px) scale(${scale})`;
  }

  /** Foto intera (tutte: anche quella appena lasciata) */
  private resetZoom(animate: boolean): void {
    const image = this.currentImage();
    this.imageRefs?.forEach((ref) => {
      if (ref.nativeElement !== image) ref.nativeElement.style.transform = '';
    });
    if (image) this.setZoom(image, { scale: 1, x: 0, y: 0 }, animate);
    else {
      this.zoom = { scale: 1, x: 0, y: 0 };
      if (this.zoomed) {
        this.zoomed = false;
        this.cdr.detectChanges();
      }
    }
  }

  // --------------------------------------------------- mouse: trascinamento

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    // Un clic nuovo: quello di un trascinamento precedente, se non è arrivato, non conta più
    this.suppressClick = false;
    if (e.button !== 0 || !this.zoomed) return;
    const image = this.currentImage();
    if (!image || e.target !== image) return;
    this.drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
    image.setPointerCapture(e.pointerId);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const drag = this.drag;
    const image = this.currentImage();
    if (!drag || e.pointerId !== drag.id || !image) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < MOVE_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      image.classList.add('is-dragging');
    }
    this.panBy(image, e.clientX - drag.lastX, e.clientY - drag.lastY);
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  };

  private readonly onPointerEnd = (e: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.id) return;
    this.drag = undefined;
    const image = this.currentImage();
    image?.classList.remove('is-dragging');
    if (image?.hasPointerCapture(e.pointerId)) image.releasePointerCapture(e.pointerId);
    // Trascinata: il clic che segue non deve rimpicciolirla
    if (drag.moved) this.suppressClick = true;
  };

  // ------------------------------------------- touch: pizzico, doppio tocco, pan

  private readonly onTouchStart = (e: TouchEvent): void => {
    const image = this.currentImage();
    if (!image || !this.inCurrentSlide(e.target)) {
      this.touch = { mode: 'native' };
      return;
    }
    if (e.touches.length >= 2) {
      // Già iniziato lo swipe tra le foto: resta quello
      if (!e.cancelable || this.touch?.mode === 'native') return;
      e.preventDefault();
      clearTimeout(this.singleTapTimer);
      this.touch = this.pinchStart(e.touches[0], e.touches[1]);
      return;
    }
    const t = e.touches[0];
    this.touch = this.zoomed
      ? { mode: 'pan', lastX: t.clientX, lastY: t.clientY }
      : { mode: 'tap', startX: t.clientX, startY: t.clientY, time: Date.now() };
    // Anche da ingrandita un tocco può essere un doppio tocco (per tornare indietro)
    if (this.zoomed) this.tapStart = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  /** Inizio dell'ultimo tocco da foto ingrandita, per riconoscere il doppio tocco */
  private tapStart?: { x: number; y: number; time: number };

  private pinchStart(a: Touch, b: Touch): TouchGesture {
    return {
      mode: 'pinch',
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
      start: { ...this.zoom },
      anchorX: (a.clientX + b.clientX) / 2,
      anchorY: (a.clientY + b.clientY) / 2,
    };
  }

  private readonly onTouchMove = (e: TouchEvent): void => {
    const gesture = this.touch;
    const image = this.currentImage();
    if (!gesture || gesture.mode === 'native' || !image) return;

    if (gesture.mode === 'pinch' && e.touches.length >= 2) {
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      // Il punto della foto che era tra le dita all'inizio segue le dita: zoom e spostamento insieme
      const g = this.geometry(image);
      const rect = g.slide.getBoundingClientRect();
      const s0 = gesture.start;
      const scale = Math.min(this.maxScale(image), Math.max(1, s0.scale * (distance / gesture.distance)));
      const px = (gesture.anchorX - rect.left - g.centerX - s0.x) / s0.scale;
      const py = (gesture.anchorY - rect.top - g.centerY - s0.y) / s0.scale;
      this.setZoom(image, { scale, x: midX - rect.left - g.centerX - scale * px, y: midY - rect.top - g.centerY - scale * py }, false);
      return;
    }

    const t = e.touches[0];
    if (gesture.mode === 'pan') {
      e.preventDefault();
      this.panBy(image, t.clientX - gesture.lastX, t.clientY - gesture.lastY);
      gesture.lastX = t.clientX;
      gesture.lastY = t.clientY;
      return;
    }
    // Foto intera: se il dito si sposta è uno swipe tra le foto, del browser
    if (gesture.mode === 'tap' && Math.hypot(t.clientX - gesture.startX, t.clientY - gesture.startY) > MOVE_THRESHOLD) {
      this.touch = { mode: 'native' };
    }
  };

  private readonly onTouchEnd = (e: TouchEvent): void => {
    const gesture = this.touch;
    const image = this.currentImage();
    if (!gesture || !image) {
      this.touch = undefined;
      return;
    }
    if (gesture.mode === 'pinch') {
      // Resta un dito: continua come spostamento
      if (e.touches.length === 1) {
        this.touch = this.zoomed ? { mode: 'pan', lastX: e.touches[0].clientX, lastY: e.touches[0].clientY } : { mode: 'native' };
      } else if (e.touches.length === 0) {
        this.touch = undefined;
      }
      this.lastTap = undefined;
      return;
    }
    if (e.touches.length > 0) return;
    this.touch = undefined;

    const point = e.changedTouches[0];
    const start =
      gesture.mode === 'tap'
        ? { x: gesture.startX, y: gesture.startY, time: gesture.time }
        : gesture.mode === 'pan'
          ? this.tapStart
          : undefined;
    const isTap =
      !!start &&
      !!point &&
      Math.hypot(point.clientX - start.x, point.clientY - start.y) <= MOVE_THRESHOLD &&
      Date.now() - start.time < 500;
    if (!isTap || !point) {
      this.lastTap = undefined;
      return;
    }
    // Tocco sullo sfondo (fuori dalla foto): resta il clic che chiude il viewer
    if (e.target !== image && !this.zoomed) return;
    // Niente clic sintetico: farebbe scattare lo zoom del mouse
    if (e.cancelable) e.preventDefault();

    const now = Date.now();
    const last = this.lastTap;
    if (last && now - last.time < DOUBLE_TAP_MS && Math.hypot(point.clientX - last.x, point.clientY - last.y) < DOUBLE_TAP_DISTANCE) {
      clearTimeout(this.singleTapTimer);
      this.lastTap = undefined;
      this.toggleZoomAt(image, point.clientX, point.clientY);
      return;
    }
    this.lastTap = { x: point.clientX, y: point.clientY, time: now };
    // Tocco singolo: barre nascoste o visibili, se non arriva il secondo tocco
    clearTimeout(this.singleTapTimer);
    this.singleTapTimer = setTimeout(() => {
      this.lastTap = undefined;
      this.toggleChrome();
    }, DOUBLE_TAP_MS);
  };

  private inCurrentSlide(target: EventTarget | null): boolean {
    const slide = (target as Element | null)?.closest?.('.viewer-slide');
    const slides = this.trackRef.nativeElement.children;
    return !!slide && slides[this.index] === slide;
  }

  private listen<K extends string>(
    target: EventTarget,
    type: K,
    handler: (e: any) => void,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler, options);
    this.removeListeners.push(() => target.removeEventListener(type, handler, options));
  }

  // --------------------------------------------------------------------- media

  onLoaded(i: number): void {
    this.loaded.add(i);
    this.cdr.detectChanges();
  }

  onFailed(i: number): void {
    this.failed.add(i);
    this.cdr.detectChanges();
  }

  private videoAt(i: number): HTMLVideoElement | undefined {
    return this.videoRefs
      ?.find((ref) => Number(ref.nativeElement.dataset['index']) === i)
      ?.nativeElement;
  }

  private playCurrentVideo(): void {
    if (this.current?.type !== 'video') return;
    this.videoAt(this.index)?.play().catch(() => {});
  }

  private pauseAllVideos(): void {
    this.videoRefs?.forEach((ref) => ref.nativeElement.pause());
  }
}
