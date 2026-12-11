import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  ChangeDetectionStrategy,
  inject,
  NgZone,
} from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';
import { CopyButtonComponent } from '../copy-button/copy-button.component';
import { observeMermaidDiagrams } from '../mermaid-pie-layout';
import {
  createMarkdownFormatter,
  observeAnchorLinks,
  renderMath,
} from '../markdown-rendering';
import {
  getObsidianMermaidOptions,
  observeMermaidTheme,
  whenMermaidIdle,
} from '../mermaid-obsidian-config';
import { MermaidAPI } from 'ngx-markdown';
import {
  CnouLegAPIService,
  Note,
  Users,
  Comment,
} from '../cnou-leg-api.service';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatorService } from '../translator.service';
import { StaticVariables } from '../static-variables';
import { NgxSpinnerService } from 'ngx-spinner';
import { MatDialog } from '@angular/material/dialog';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { isAuthError } from '../api-error.interceptor';
import { MediaItem, MediaViewerComponent } from '../media-viewer/media-viewer.component';
import { setAttachmentResolver } from '../markdown-attachments';

/** Attesa massima del rendering completo prima di mostrare comunque la nota */
const RENDER_TIMEOUT_MS = 10_000;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

@Component({
  selector: 'app-note',
  templateUrl: './note.component.html',
  styleUrls: ['./note.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class NoteComponent implements OnInit, OnDestroy {
  private nav = inject(NavigationHistoryService);
  private zone = inject(NgZone);
  @ViewChild('markdownContainer', { read: ElementRef })
  markdownContainer?: ElementRef;

  readonly copyComponent = CopyButtonComponent;
  public noteInfo: Note = {} as Note;
  public mermaidOptions: MermaidAPI.MermaidConfig = getObsidianMermaidOptions();
  /** Markdown pre-elaborato in stile Obsidian (ricalcolato solo se il testo cambia) */
  readonly formatMarkdown = createMarkdownFormatter((type) =>
    this.translator.calloutTitle(type)
  );

  /** Nota già mostrata (id): i rendering successivi non la nascondono né la riportano in cima */
  private shownNoteId?: string;

  public imagesPath: string[] = [];

  public videosPath: string[] = [];

  public documentsPath: string[] = [];

  public comments: Comment[] = [];

  public rating = 0;

  public parameters: any;

  private stopDiagramObserver?: () => void;
  private stopAnchorLinks?: () => void;
  private stopThemeObserver?: () => void;
  /** Immagini e link agli allegati nel testo (![](schema.webp)) puntano ai file della nota */
  private readonly stopAttachmentResolver = setAttachmentResolver((name) =>
    this.noteInfo?.contents?.some((content) => content.path === name)
      ? this.cnoulegAPIService.contentUrl(this.noteInfo._id, name)
      : null
  );
  /** Il prossimo (ready) è un nuovo rendering dovuto al cambio di tema */
  private themeRerender = false;
  /** Esportazione in PDF in corso (fino alla chiusura della finestra di stampa) */
  private exporting = false;

  constructor(
    public cnoulegAPIService: CnouLegAPIService,
    public route: ActivatedRoute,
    private router: Router,
    private el: ElementRef,
    public translator: TranslatorService,
    private spinner: NgxSpinnerService,
    private ref: ChangeDetectorRef,
    public dialog: MatDialog,
    private elementRef: ElementRef<HTMLElement>,
  ) {
    setTimeout(() => {
      this.route.params.subscribe((params) => {
        this.parameters = params;
        cnoulegAPIService.getArticleByID(params['id']).subscribe({
          next: (response) => {
            this.noteInfo = response;
            StaticVariables.elementID = this.noteInfo._id;
            el.nativeElement.setAttribute('tabindex', 0);
            el.nativeElement.focus();
            this.noteInfo.contents.map((v) => {
              switch (v.type) {
                case 'image':
                  this.imagesPath.push(v.path);
                  break;
                case 'video':
                  this.videosPath.push(v.path);
                  break;
                case 'document':
                  this.documentsPath.push(v.path);
                  break;
              }
            });
            cnoulegAPIService
              .getUsersById([this.noteInfo.author_id])
              .subscribe((response: Users) => {
                // Autore eliminato: la nota resta visibile senza nome né avatar
                const author = response.users?.[0];
                if (!author) return;
                this.noteInfo.author_name = author.username;
                this.noteInfo.author_staff_role = author.staff_role;
                if (author.profile_pic_url?.trim().length > 0) {
                  (<HTMLElement>el.nativeElement)
                    .querySelector('.user-subtitle-avatar')
                    ?.setAttribute(
                      'style',
                      `background-image: url(${cnoulegAPIService.apiUrl}/profile_pics/${author.profile_pic_url})`
                    );
                }
              });
            el.nativeElement.addEventListener('keydown', (e: KeyboardEvent) => {
              if (e.key === 'Escape') {
                this.nav.back('/');
              }
            });

            // Il voto dell'utente esiste solo se loggato: senza token il server
            // risponderebbe 401, quindi la richiesta non viene proprio fatta
            if (localStorage.getItem('access_token')) {
              cnoulegAPIService.getRating(this.noteInfo._id).subscribe({
                next: (v) => {
                  this.rating = v?.rating ?? 0;
                  this.setFilledStars();
                },
                // 404 = l'utente non ha ancora votato questa nota: nessun log
                error: () => {
                  this.rating = 0;
                  this.setFilledStars();
                },
              });
            } else {
              this.rating = 0;
              this.setFilledStars();
            }
          },
          // Nota inesistente o id non valido. Con un errore di rete o un timeout
          // resta qui: il messaggio lo mostra l'intercettore
          error: (e) => {
            if (e?.status !== 0) this.router.navigateByUrl('/noteNotFound', { replaceUrl: true });
          },
        });

        this.cnoulegAPIService
          .getComments(this.parameters['id'], 'note')
          .subscribe({
            next: (response) => {
              response.comments.map((e) => {
                this.comments.push(e);
              });
            },
            // Nessun commento (o errore di rete): la sezione resta vuota, senza log
            error: () => {},
          });
      });
    });
  }

  ngOnInit(): void {
    // console.log('gemini requested');
    // this.cnoulegAPIService.testGeminiCall().subscribe({
    //   next: (v: any) => {
    //     console.log(v.response);
    //   }
    // })
  }

  /** Apre il visualizzatore sopra la nota, partendo dall'elemento cliccato */
  openMediaViewer(type: MediaItem['type'], index: number) {
    const paths = type === 'image' ? this.imagesPath : this.videosPath;
    const items: MediaItem[] = paths.map((path) => ({
      type,
      name: path,
      url: this.cnoulegAPIService.contentUrl(this.noteInfo._id, path),
    }));
    MediaViewerComponent.open(this.dialog, { items, index });
  }

  ngAfterViewInit() {
    // Fuori da Angular: trascinamento e zoom non devono avviare il change detection a ogni movimento
    this.stopDiagramObserver = this.zone.runOutsideAngular(() =>
      observeMermaidDiagrams(this.elementRef.nativeElement, (key) => this.translator.t(key))
    );
    this.stopAnchorLinks = observeAnchorLinks(this.elementRef.nativeElement);
    // Nuovo oggetto di opzioni = ngx-markdown ridisegna i diagrammi col tema giusto
    this.stopThemeObserver = observeMermaidTheme((theme) => {
      this.themeRerender = true;
      this.mermaidOptions = getObsidianMermaidOptions(theme);
    });
    this.spinner.show();
    this.auth();
  }

  ngOnDestroy(): void {
    this.stopDiagramObserver?.();
    this.stopAnchorLinks?.();
    this.stopThemeObserver?.();
    this.stopAttachmentResolver();
  }

  async load() {
    // Ridisegno per cambio tema: niente scroll in cima né altri effetti del primo caricamento
    if (this.themeRerender) {
      this.themeRerender = false;
      if (this.shownNoteId) return;
    }
    // ngx-markdown emette ready anche per i rendering vuoti, a volte più d'uno, prima
    // che la nota arrivi dal server: conta solo quello con il testo della nota
    const id = this.noteInfo?._id;
    if (!id || id === this.shownNoteId || !this.isNoteContentRendered()) return;
    this.shownNoteId = id;

    // La nota resta nascosta sotto lo spinner finché non è disegnata del tutto
    await this.whenRendered();
    this.el.nativeElement.querySelector('.noteElementRoot').style.visibility = '';
    this.spinner.hide();
    window.scrollTo(0, 0);
  }

  /** Il markdown nella pagina è quello della nota (e non un rendering vuoto precedente) */
  private isNoteContentRendered(): boolean {
    if (!this.noteInfo.markdown?.trim()) return true;
    const container: HTMLElement | undefined = this.markdownContainer?.nativeElement;
    return !!container && container.childElementCount > 0;
  }

  renderKatex(): void {
    renderMath(this.markdownContainer?.nativeElement);
    this.load();
  }

  /**
   * Attende diagrammi, formule, font e immagini della nota, al massimo
   * RENDER_TIMEOUT_MS: oltre la nota si mostra comunque (es. immagine lentissima)
   */
  private async whenRendered(): Promise<void> {
    const container: HTMLElement | undefined = this.markdownContainer?.nativeElement;
    const rendered = async () => {
      // ngx-markdown emette ready prima che Mermaid abbia finito
      await whenMermaidIdle();
      // KaTeX (renderMath, in un setTimeout) e le sistemazioni dei diagrammi
      // (observeMermaidDiagrams, in un requestAnimationFrame)
      await new Promise((resolve) => setTimeout(resolve));
      await nextFrame();
      await nextFrame();
      const images = [...(container?.querySelectorAll('img') ?? [])]
        .filter((img) => !img.complete && img.loading !== 'lazy')
        .map(
          (img) =>
            new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true });
              img.addEventListener('error', resolve, { once: true });
            })
        );
      await Promise.all([document.fonts?.ready, ...images]);
    };
    await Promise.race([rendered(), new Promise((resolve) => setTimeout(resolve, RENDER_TIMEOUT_MS))]);
  }

  /**
   * Esporta in PDF solo il markdown disegnato, con la stampa del browser
   * ("Salva come PDF"): formule, diagrammi e codice restano come nella pagina,
   * nel tema che l'utente sta usando. Tutto il resto lo nasconde lo stile di
   * stampa (body.printing-note in styles.scss).
   */
  async exportPdf(): Promise<void> {
    if (this.exporting || !this.shownNoteId) return;
    this.exporting = true;
    const body = document.body;
    const title = document.title;

    const restore = () => {
      window.removeEventListener('afterprint', restore);
      body.classList.remove('printing-note');
      document.title = title;
      this.exporting = false;
    };

    this.spinner.show();
    try {
      await this.loadAllImages();
    } finally {
      this.spinner.hide();
    }

    // Nome proposto per il file: il titolo della nota
    document.title = this.noteInfo.title?.trim() || title;
    body.classList.add('printing-note');
    window.addEventListener('afterprint', restore);
    // Chrome desktop si ferma qui finché la finestra di stampa è aperta;
    // su mobile può tornare subito: allora si ripristina con afterprint
    window.print();
  }

  /** Le immagini caricate solo quando entrano nello schermo resterebbero vuote nel PDF */
  private async loadAllImages(): Promise<void> {
    const container: HTMLElement | undefined = this.markdownContainer?.nativeElement;
    const images = [...(container?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]') ?? [])];
    images.forEach((img) => (img.loading = 'eager'));
    await Promise.all(
      images
        .filter((img) => !img.complete)
        .map((img) => new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        }))
    );
  }

  /** Commento eliminato dal suo menu (con le sue risposte) */
  onCommentDeleted(id: string): void {
    this.comments = this.comments.filter((comment) => comment._id !== id);
  }

  comment(e: Event) {
    e.preventDefault();
    if (localStorage.getItem('access_token') === null) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    const input = this.el.nativeElement.querySelector(
      '.commentContent'
    ) as HTMLInputElement;
    if (input.value.trim().length > 0) {
      this.cnoulegAPIService
        .addComment(input.value.trim(), this.noteInfo._id, null)
        .subscribe({
          // Il testo resta nel campo per riprovare; il messaggio è dell'intercettore
          error: (err) => {
            if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
          },
          next: (res) => {
            // L'autore è l'utente del token: niente richiesta in più
            this.comments.unshift({
              _id: res.insertedId,
              text: input.value.trim(),
              user_id: this.cnoulegAPIService.getUserIdFromJWT(),
              post_id: this.noteInfo._id,
              parent_id: null,
              likes: 0,
              date: res.uploadDate,
              has_children: false,
            });
            input.value = '';
            this.ref.detectChanges();
          },
        });
    }
  }

  setFilledStars(n?: number) {
    for (let i = 1; i <= 5; i++) {
      (
        this.el.nativeElement.querySelector('.star_' + i) as HTMLElement
      ).className =
        'material-symbols-rounded star_' +
        i +
        (i <= (n ? n : this.rating) ? ' filled' : '');
    }
  }

  setGrade(n: number) {
    if (!localStorage.getItem('access_token')) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    const previous = this.rating;
    const next = n === previous ? 0 : n;
    this.cnoulegAPIService.setRating(this.noteInfo._id, next).subscribe({
      next: (v) => {
        this.rating = next;
        this.noteInfo.avg_rating = v.rating;
        this.noteInfo.no_of_ratings = v.numberOfRatings;
        this.setFilledStars(this.rating);
      },
      // Voto non salvato: le stelle tornano come prima (messaggio dall'intercettore)
      error: (err) => {
        this.rating = previous;
        this.setFilledStars();
        if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
      },
    });
  }

  auth() {
    if (localStorage.getItem('access_token')) {
      this.cnoulegAPIService.auth().subscribe({
        next: (v) => {
          this.cnoulegAPIService.getUserByJwt().subscribe((v) => {
            if (!v.users[0]?.profile_pic_url) {
              (
                this.el.nativeElement.querySelector(
                  '.user-comment-avatar'
                ) as HTMLElement
              ).style.backgroundImage = `url(../../assets/default.svg)`;
            } else
              (
                this.el.nativeElement.querySelector(
                  '.user-comment-avatar'
                ) as HTMLElement
              ).style.backgroundImage = `url(${this.cnoulegAPIService.apiUrl}/profile_pics/${v.users[0].profile_pic_url})`;
          });
        },
        error: (v) => {
          (
            this.el.nativeElement.querySelector(
              '.user-comment-avatar'
            ) as HTMLElement
          ).style.backgroundImage = `url(../../assets/default.svg)`;
        },
      });
    } else
      (
        this.el.nativeElement.querySelector(
          '.user-comment-avatar'
        ) as HTMLElement
      ).style.backgroundImage = `url(../../assets/default.svg)`;
  }
}