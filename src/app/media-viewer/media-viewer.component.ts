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
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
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

/** Marca la voce di cronologia aggiunta all'apertura, così "indietro" chiude il viewer */
const HISTORY_FLAG = 'mediaViewer';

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

  readonly items: MediaItem[];
  index: number;
  readonly loaded = new Set<number>();
  readonly failed = new Set<number>();
  readonly fullscreenSupported =
    typeof document !== 'undefined' && !!document.fullscreenEnabled;
  isFullscreen = false;
  /** Barre nascoste con un tap sull'immagine, per vederla senza distrazioni */
  chromeHidden = false;

  private wheelLocked = false;
  /** Destinazione di uno scroll animato: gli eventi intermedi vanno ignorati */
  private scrollTarget: number | null = null;
  private scrollTargetTimer?: ReturnType<typeof setTimeout>;
  private closedByHistory = false;
  private keySub?: Subscription;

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

  /** Apre il viewer in un dialog a schermo pieno */
  static open(dialog: MatDialog, data: MediaViewerData): MatDialogRef<MediaViewerComponent> {
    return dialog.open(MediaViewerComponent, {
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
  }

  ngOnDestroy(): void {
    this.keySub?.unsubscribe();
    clearTimeout(this.scrollTargetTimer);
    this.pauseAllVideos();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    // Chiuso con X/Esc/click fuori: si toglie la voce di cronologia aggiunta all'apertura
    if (!this.closedByHistory && history.state?.[HISTORY_FLAG]) {
      history.back();
    }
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

  /** Rotella verticale del mouse: un elemento per "scatto" */
  onWheel(e: WheelEvent): void {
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

  toggleChrome(e: MouseEvent): void {
    e.stopPropagation();
    this.chromeHidden = !this.chromeHidden;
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
