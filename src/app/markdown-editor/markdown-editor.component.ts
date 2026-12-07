import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  NgZone,
} from '@angular/core';
import { TranslatorService } from '../translator.service';
import { NavigationHistoryService } from '../navigation-history.service';
import { ScanNotesDialogComponent } from '../scan-notes-dialog/scan-notes-dialog.component';
import { MatSnackBar } from '@angular/material/snack-bar';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { COMMA, ENTER, TAB } from '@angular/cdk/keycodes';
import { MatChipEditedEvent, MatChipInputEvent } from '@angular/material/chips';
import { MermaidAPI } from 'ngx-markdown';
import { CopyButtonComponent } from '../copy-button/copy-button.component';
import { observeMermaidDiagrams } from '../mermaid-pie-layout';
import { MERMAID_TEMPLATE_GROUPS, MERMAID_TEMPLATES } from './mermaid-templates';
import {
  CALLOUT_ICONS,
  createMarkdownFormatter,
  observeAnchorLinks,
  renderMath,
} from '../markdown-rendering';
import {
  getObsidianMermaidOptions,
  observeMermaidTheme,
} from '../mermaid-obsidian-config';
import { MarkdownLinkDialogComponent } from '../markdown-link-dialog/markdown-link-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { ImageCompressionService } from '../image-compression/image-compression.service';
import { CnouLegAPIService } from '../cnou-leg-api.service';
import { ActivatedRoute, Router } from '@angular/router';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { MediaItem, MediaViewerComponent } from '../media-viewer/media-viewer.component';
import { errorMessageKey, isAuthError } from '../api-error.interceptor';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { NgxSpinnerService } from 'ngx-spinner';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';

export type EditorViewMode = 'write' | 'split' | 'preview';

/** Immagine allegata: finché la compressione non è finita file è l'originale e mancano gli indirizzi */
interface ImageAttachment {
  file: File;
  /** Immagine intera, per il visualizzatore */
  link?: string;
  /** Miniatura dell'elenco (ritaglio quadrato leggero) */
  thumb?: string;
  /** Si risolve a compressione finita: false se il file non era un'immagine valida */
  ready: Promise<boolean>;
  abort: AbortController;
}
const VIEW_MODE_KEY = 'cnouleg-editor-view';
/** Bozza della scheda, salvata lasciando la pagina e ripristinata tornando indietro */
const DRAFT_KEY = 'cnouleg-editor-draft';
/** Oltre questo tempo una bozza lasciata nella scheda non viene più ripristinata */
const DRAFT_MAX_AGE_MS = 6 * 60 * 60 * 1000;

interface EditorDraft {
  path: string;
  savedAt: number;
  viewMode: EditorViewMode;
  markdown: string;
  title: string;
  description: string;
  subject: string;
  school: string;
  tags: string[];
}

interface EditorSnapshot {
  value: string;
  start: number;
  end: number;
}

/** Un livello di rientro (Tab, Maiusc+Tab, Backspace a inizio riga) */
const INDENT_UNIT = '  ';

/**
 * Il punto `lineStart` è dentro un blocco ``` o ~~~ (anche citato con >)? Un blocco
 * si chiude con lo stesso carattere, ripetuto almeno altrettante volte
 */
function isInsideCodeFence(value: string, lineStart: number): boolean {
  let open: string | null = null;
  for (const raw of value.substring(0, lineStart).split('\n')) {
    const line = raw.replace(/^[ \t]*(?:>[ \t]?)*[ \t]*/, '');
    const fence = line.match(/^(`{3,}|~{3,})(.*)$/);
    if (!fence) continue;
    if (!open) open = fence[1];
    else if (fence[1][0] === open[0] && fence[1].length >= open.length && !fence[2].trim()) open = null;
  }
  return open !== null;
}

@Component({
  selector: 'app-markdown-editor',
  templateUrl: './markdown-editor.component.html',
  styleUrl: './markdown-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class MarkdownEditorComponent implements AfterViewInit, OnDestroy {
  private nav = inject(NavigationHistoryService);
  private zone = inject(NgZone);
  private snackBar = inject(MatSnackBar);
  @ViewChild('titleRef') titleRef!: ElementRef<HTMLInputElement>;
  @ViewChild('descriptionRef') descriptionRef!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('markdownRef') markdownRef!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('markdownContainer', { read: ElementRef })
  markdownContainer?: ElementRef;

  public titleControl = new FormControl('', [Validators.required]);
  public titleErrorMessage = '';

  public descriptionControl = new FormControl('', [Validators.required]);
  public descriptionErrorMessage = '';

  public markdownControl = new FormControl('', [Validators.required]);
  public markdownErrorMessage = '';

  public schoolValue = 'other';
  public subjectValue = 'other';

  readonly copyComponent = CopyButtonComponent;
  readonly separatorKeysCodes = [ENTER, COMMA, TAB] as const;
  public addOnBlur = true;
  public tags: string[] = [];
  public mdSelection = { start: 0, end: 0 };
  public cursorPosition = 0;

  public text = '';
  public link = '';

  private history: EditorSnapshot[] = [{ value: '', start: 0, end: 0 }];
  private historyIndex = 0;

  // Linguaggi proposti nel menu "blocco di codice" (id di Prism). L'evidenziazione
  // funziona comunque con qualsiasi linguaggio supportato da Prism, anche se non è
  // in questa lista, grazie all'autoloader (vedi main.ts).
  public languages = [
    'nasm',
    'bash',
    'c',
    'clojure',
    'cpp',
    'csharp',
    'css',
    'dart',
    'diff',
    'docker',
    'elixir',
    'fsharp',
    'go',
    'graphql',
    'groovy',
    'haskell',
    'ini',
    'java',
    'javascript',
    'json',
    'jsx',
    'julia',
    'kotlin',
    'latex',
    'lua',
    'makefile',
    'markdown',
    'markup',
    'matlab',
    'nginx',
    'objectivec',
    'perl',
    'php',
    'powershell',
    'python',
    'r',
    'regex',
    'ruby',
    'rust',
    'scala',
    'scss',
    'sql',
    'swift',
    'toml',
    'tsx',
    'typescript',
    'vbnet',
    'yaml',
  ].sort();

  /**
   * Linguaggi con il logo in assets/lang-icons/<id>.svg (icone brand di CoreUI, CC0)
   * e colore del brand per tema chiaro / scuro. Senza colore (marchi neri come
   * Markdown e Apple) il logo usa il colore delle icone del menu.
   */
  private readonly languageLogos: Record<string, { light?: string; dark?: string }> = {
    c: { light: '#3d6ea6', dark: '#7fa7d6' },
    clojure: { light: '#5881d8', dark: '#7fa2ea' },
    cpp: { light: '#00599c', dark: '#4c9be0' },
    csharp: { light: '#512bd4', dark: '#9a7cf2' },
    css: { light: '#1572b6', dark: '#3fa2e8' },
    diff: { light: '#f05032', dark: '#f05032' },
    docker: { light: '#2496ed', dark: '#2496ed' },
    fsharp: { light: '#378bba', dark: '#5fb0db' },
    go: { light: '#00add8', dark: '#00add8' },
    graphql: { light: '#e10098', dark: '#f25cc1' },
    groovy: { light: '#4298b8', dark: '#5fb3d3' },
    haskell: { light: '#5d4f85', dark: '#9e8bd6' },
    java: { light: '#e76f00', dark: '#f08a24' },
    javascript: { light: '#d4b400', dark: '#f7df1e' },
    json: { light: '#d49a00', dark: '#f2c94c' },
    jsx: { light: '#087ea4', dark: '#61dafb' },
    kotlin: { light: '#7f52ff', dark: '#9f7dff' },
    latex: { light: '#008080', dark: '#3fb3b3' },
    lua: { light: '#000080', dark: '#7b88ff' },
    markdown: {},
    markup: { light: '#e34f26', dark: '#f06529' },
    matlab: { light: '#e16737', dark: '#f0855a' },
    nginx: { light: '#009639', dark: '#2fbf63' },
    objectivec: {},
    php: { light: '#777bb4', dark: '#8f93d2' },
    powershell: { light: '#2671be', dark: '#5391fe' },
    python: { light: '#3776ab', dark: '#5a9fd4' },
    r: { light: '#276dc3', dark: '#5a9be6' },
    ruby: { light: '#cc342d', dark: '#e5534b' },
    rust: { light: '#b7410e', dark: '#dea584' },
    scala: { light: '#dc322f', dark: '#e8524f' },
    scss: { light: '#cc6699', dark: '#d97aae' },
    swift: { light: '#f05138', dark: '#f26b52' },
    tsx: { light: '#087ea4', dark: '#61dafb' },
    typescript: { light: '#3178c6', dark: '#4a93e0' },
    vbnet: { light: '#512bd4', dark: '#9a7cf2' },
  };

  // Icona Material Symbols per i linguaggi senza logo
  private readonly languageFallbackIcons: Record<string, string> = {
    bash: 'terminal',
    nasm: 'memory',
    sql: 'database',
    ini: 'settings',
    toml: 'settings',
    yaml: 'settings',
    makefile: 'build',
    regex: 'regular_expression',
  };

  /** URL CSS del logo del linguaggio, o null se non disponibile */
  languageLogo(lang: string): string | null {
    return lang in this.languageLogos ? `url(assets/lang-icons/${lang}.svg)` : null;
  }

  /** Colore del logo per tema; undefined = colore delle icone del menu */
  languageColor(lang: string, theme: 'light' | 'dark'): string | undefined {
    return this.languageLogos[lang]?.[theme];
  }

  languageFallbackIcon(lang: string): string {
    return this.languageFallbackIcons[lang] ?? 'code';
  }

  /**
   * Tipi di callout proposti nel menu, raggruppati per colore come in
   * _markdown-obsidian.scss (le icone sono le stesse usate nel rendering).
   */
  readonly calloutGroups = [
    { color: 'blue', types: ['NOTE', 'INFO', 'TODO'] },
    { color: 'cyan', types: ['ABSTRACT', 'SUMMARY', 'TLDR', 'TIP', 'HINT', 'IMPORTANT'] },
    { color: 'green', types: ['SUCCESS', 'CHECK', 'DONE'] },
    { color: 'orange', types: ['QUESTION', 'HELP', 'FAQ', 'WARNING', 'CAUTION', 'ATTENTION'] },
    { color: 'red', types: ['FAILURE', 'FAIL', 'MISSING', 'DANGER', 'ERROR', 'BUG'] },
    { color: 'purple', types: ['EXAMPLE'] },
    { color: 'gray', types: ['QUOTE', 'CITE'] },
  ];
  readonly calloutIcons = CALLOUT_ICONS;
  /** Modelli di diagrammi Mermaid, un sottomenu per gruppo */
  readonly mermaidTemplateGroups = MERMAID_TEMPLATE_GROUPS;

  public announcer = inject(LiveAnnouncer);

  public mermaidOptions: MermaidAPI.MermaidConfig = getObsidianMermaidOptions();
  /** Markdown pre-elaborato in stile Obsidian (ricalcolato solo se il testo cambia) */
  readonly formatMarkdown = createMarkdownFormatter((type) =>
    this.translator.calloutTitle(type)
  );

  /** Vista dell'editor: solo testo, affiancata all'anteprima o solo anteprima */
  public viewMode: EditorViewMode = MarkdownEditorComponent.loadViewMode();
  readonly minMarkdownChars = 100;

  public loadedImages: ImageAttachment[] = [];
  public loadedVideos: File[] = [];
  public loadedDocuments: File[] = [];
  readonly maxImages = MAX_IMAGES;
  readonly maxVideos = MAX_VIDEOS;
  readonly maxDocuments = MAX_DOCUMENTS;

  public parameters: any;

  private stopDiagramObserver?: () => void;
  private stopAnchorLinks?: () => void;
  private stopThemeObserver?: () => void;
  private textareaResizeObserver?: ResizeObserver;
  /** Bozza ripristinata tornando indietro (vince sul contenuto caricato di una nota esistente) */
  private restoredDraft: EditorDraft | null = null;
  /** Testo sotto lo spinner durante le conversioni lunghe (vuoto = solo spinner) */
  spinnerMessage = '';

  constructor(
    public translator: TranslatorService,
    public linkDialog: MatDialog,
    public cnoulegAPIService: CnouLegAPIService,
    public router: Router,
    public dialog: MatDialog,
    private spinner: NgxSpinnerService,
    public route: ActivatedRoute,
    private elementRef: ElementRef<HTMLElement>,
    private imageCompression: ImageCompressionService,
  ) {
    // Nuova nota: si parte sempre dalla vista affiancata, anche da mobile, così
    // si vede subito l'anteprima. La preferenza salvata vale per le note esistenti
    if (!this.route.snapshot.paramMap.has('id')) {
      this.viewMode = 'split';
    }
    this.restoredDraft = this.takeDraft();
    if (this.restoredDraft) this.applyDraft(this.restoredDraft);

    merge(this.titleControl.statusChanges, this.titleControl.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateTitleErrorMessage());

    merge(
      this.descriptionControl.statusChanges,
      this.descriptionControl.valueChanges
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateDescriptionErrorMessage());

    merge(this.markdownControl.statusChanges, this.markdownControl.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateMarkdownErrorMessage());

    setTimeout(() => {
      this.route.params.subscribe((params) => {
        this.parameters = params;
        if (params['id']) {
          cnoulegAPIService.getArticleByID(params['id']).subscribe({
            // Nota inesistente o id non valido; con un errore di rete resta qui (messaggio dall'intercettore)
            error: (err) => {
              if (err?.status !== 0) router.navigateByUrl('/noteNotFound', { replaceUrl: true });
            },
            next: (note) => {
              this.cnoulegAPIService.auth().subscribe({
                error: (err) => {
                  if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
                },
                next: (v) => {
                if (note.author_id === v.id) {
                  // Tornando indietro valgono le modifiche non ancora salvate
                  const draft = this.restoredDraft;
                  const title = draft?.title ?? note.title;
                  const description = draft?.description ?? note.description;
                  const markdown = draft?.markdown ?? note.markdown;
                  this.titleRef.nativeElement.value = title;
                  this.titleControl.setValue(title);
                  this.subjectValue = draft?.subject ?? note.subject;
                  this.schoolValue = draft?.school ?? note.class;
                  this.descriptionRef.nativeElement.value = description;
                  this.descriptionControl.setValue(description);
                  this.markdownRef.nativeElement.value = markdown;
                  this.markdownControl.setValue(markdown);
                  this.history = [{ value: markdown, start: 0, end: 0 }];
                  this.historyIndex = 0;
                  this.tags.splice(0, this.tags.length, ...(draft?.tags ?? note.tags));
                  setTimeout(() => {
                    this.autoResizeDescription();
                    this.autoResizeTextarea(
                      this.markdownRef?.nativeElement,
                      false
                    );
                  });
                } else {
                  router.navigateByUrl('/editor', { replaceUrl: true });
                }
                },
              });
            },
          });
        }
      });
    });
  }

  ngAfterViewInit(): void {
    // Fuori da Angular: trascinamento e zoom non devono avviare il change detection a ogni movimento
    this.stopDiagramObserver = this.zone.runOutsideAngular(() =>
      observeMermaidDiagrams(this.elementRef.nativeElement, (key) => this.translator.t(key))
    );
    // Link #titolo nell'anteprima: scorrono fin sotto la barra fissa dell'editor
    this.stopAnchorLinks = observeAnchorLinks(
      this.elementRef.nativeElement,
      () => this.elementRef.nativeElement.querySelector<HTMLElement>('.markdown-card-header')?.offsetHeight ?? 0
    );
    // Nuovo oggetto di opzioni = ngx-markdown ridisegna i diagrammi col tema giusto
    this.stopThemeObserver = observeMermaidTheme((theme) => {
      this.mermaidOptions = getObsidianMermaidOptions(theme);
    });
    this.autoResizeDescription();
    const textarea = this.markdownRef?.nativeElement;
    if (textarea) {
      this.autoResizeTextarea(textarea, false);
    }

    // Nuova nota al computer: si può iniziare a scrivere subito. Su touch no,
    // per non aprire la tastiera prima che l'utente abbia scelto cosa fare
    const isNewNote = !this.route.snapshot.paramMap.has('id');
    const finePointer = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
    if (textarea && isNewNote && finePointer && this.viewMode !== 'preview') {
      setTimeout(() => textarea.focus({ preventScroll: true }));
    }

    window.addEventListener('pagehide', this.saveDraft);

    // L'altezza dipende dalla larghezza: va ricalcolata quando questa cambia
    // (cambio di vista con l'animazione della larghezza, finestra, rotazione)
    if (textarea && typeof ResizeObserver !== 'undefined') {
      let lastWidth = textarea.clientWidth;
      this.textareaResizeObserver = new ResizeObserver(() => {
        const width = textarea.clientWidth;
        if (!width || width === lastWidth) return;
        lastWidth = width;
        this.autoResizeTextarea(textarea, false);
      });
      this.textareaResizeObserver.observe(textarea);
    }
  }

  ngOnDestroy(): void {
    this.stopDiagramObserver?.();
    this.stopAnchorLinks?.();
    this.stopThemeObserver?.();
    window.removeEventListener('pagehide', this.saveDraft);
    this.textareaResizeObserver?.disconnect();
    this.loadedImages.forEach((image) => this.releaseImage(image));
  }

  /**
   * Lasciando la pagina (link aperto dall'anteprima, ricarica) la bozza viene
   * salvata nella scheda: tornando indietro il browser ricarica l'app e i campi
   * sarebbero vuoti. Nei campi è disattivato il ripristino del browser, che li
   * riempirebbe senza avvisare Angular (anteprima e contatori resterebbero vuoti).
   */
  private readonly saveDraft = (): void => {
    const draft: EditorDraft = {
      path: location.pathname,
      savedAt: Date.now(),
      viewMode: this.viewMode,
      markdown: this.markdownControl.value ?? '',
      title: this.titleControl.value ?? '',
      description: this.descriptionControl.value ?? '',
      subject: this.subjectValue,
      school: this.schoolValue,
      tags: [...this.tags],
    };
    if (!draft.markdown.trim() && !draft.title.trim() && !draft.description.trim()) {
      sessionStorage.removeItem(DRAFT_KEY);
      return;
    }
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  };

  /**
   * Restituisce (e cancella) la bozza da ripristinare: solo se l'app è stata
   * appena caricata tornando indietro o ricaricando proprio questa pagina, e da poco.
   */
  private takeDraft(): EditorDraft | null {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(DRAFT_KEY);

    const navigation = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const returning = navigation?.type === 'back_forward' || navigation?.type === 'reload';
    // Pagina aperta al caricamento dell'app, non raggiunta navigando al suo interno
    if (!returning || this.router.navigated) return null;

    try {
      const draft = JSON.parse(raw) as EditorDraft;
      if (draft.path !== location.pathname || Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) {
        return null;
      }
      return draft;
    } catch {
      return null;
    }
  }

  /** Riporta la bozza nei campi: i FormControl aggiornano anche textarea e anteprima */
  private applyDraft(draft: EditorDraft): void {
    this.viewMode = draft.viewMode;
    this.markdownControl.setValue(draft.markdown);
    this.history = [{ value: draft.markdown, start: 0, end: 0 }];
    this.historyIndex = 0;
    this.titleControl.setValue(draft.title);
    this.descriptionControl.setValue(draft.description);
    this.subjectValue = draft.subject;
    this.schoolValue = draft.school;
    this.tags.splice(0, this.tags.length, ...draft.tags);
  }

  private static loadViewMode(): EditorViewMode {
    const saved = localStorage.getItem(VIEW_MODE_KEY);
    if (saved === 'write' || saved === 'preview') return saved;
    // Sugli schermi stretti la vista affiancata impilerebbe editor e anteprima
    const wide = typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches;
    return wide ? 'split' : 'write';
  }

  setViewMode(mode: EditorViewMode) {
    if (mode === this.viewMode) return;
    this.viewMode = mode;
    localStorage.setItem(VIEW_MODE_KEY, mode);

    if (mode !== 'preview') {
      // La textarea era nascosta: l'altezza va ricalcolata quando torna visibile
      setTimeout(() => this.autoResizeTextarea(this.markdownRef?.nativeElement, false));
    }
    if (mode !== 'write') {
      // I diagrammi disegnati ad anteprima nascosta non sono stati misurati:
      // un nuovo oggetto di opzioni fa ridisegnare l'anteprima a ngx-markdown
      this.mermaidOptions = { ...this.mermaidOptions };
    }
  }

  get markdownLength(): number {
    return (this.markdownControl.value ?? '').trim().length;
  }

  /** Cosa manca per poter pubblicare (mostrato nella barra in fondo) */
  get missingFields(): string[] {
    const missing: string[] = [];
    if (!(this.titleControl.value ?? '').trim()) {
      missing.push(this.translator.t('title'));
    }
    if (!(this.descriptionControl.value ?? '').trim()) {
      missing.push(this.translator.t('description'));
    }
    const left = this.minMarkdownChars - this.markdownLength;
    if (left > 0) {
      missing.push(this.translator.t('charactersLeft').replace('{n}', String(left)));
    }
    return missing;
  }

  get canUndo(): boolean {
    return this.historyIndex > 0;
  }

  get canRedo(): boolean {
    return this.historyIndex < this.history.length - 1;
  }

  private pushHistory(value: string, start: number, end: number) {
    const current = this.history[this.historyIndex];
    if (current && current.value === value) return;
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push({ value, start, end });
    if (this.history.length > 80) {
      this.history.shift();
    }
    this.historyIndex = this.history.length - 1;
  }

  undo() {
    if (!this.canUndo) return;
    this.historyIndex--;
    const snap = this.history[this.historyIndex];
    this.applyTextareaUpdate(snap.value, snap.start, snap.end, false);
  }

  redo() {
    if (!this.canRedo) return;
    this.historyIndex++;
    const snap = this.history[this.historyIndex];
    this.applyTextareaUpdate(snap.value, snap.start, snap.end, false);
  }

  public add(event: MatChipInputEvent): void {
    if (this.tags.length >= 5) return;
    const value = (event.value || '').trim();
    if (value && !this.tags.includes(value)) {
      this.tags.push(value);
    }
    event.chipInput!.clear();
  }

  public remove(tag: string): void {
    const index = this.tags.indexOf(tag);
    if (index >= 0) {
      this.tags.splice(index, 1);
      this.announcer.announce(`${this.translator.t('tagRemoved')}: ${tag}`);
    }
  }

  public edit(tag: string, event: MatChipEditedEvent) {
    const value = event.value.trim();
    if (!value) {
      this.remove(tag);
      return;
    }
    const index = this.tags.indexOf(tag);
    if (index >= 0) {
      this.tags[index] = value;
    }
  }

  public keys(object: Object) {
    return Object.keys(object);
  }

  selectionChange(e: Event) {
    const target = e.target as HTMLTextAreaElement;
    this.mdSelection.start = target.selectionStart;
    this.mdSelection.end = target.selectionEnd;
    this.cursorPosition = target.selectionStart;
  }

  setCursorPosition(e: Event) {
    const target = e.target as HTMLTextAreaElement;
    this.mdSelection.start = target.selectionStart;
    this.mdSelection.end = target.selectionEnd;
    this.cursorPosition = target.selectionStart;
  }

  private getSelectionRange(): { start: number; end: number } {
    const textarea = this.markdownRef?.nativeElement;
    if (textarea) {
      const start = textarea.selectionStart ?? this.mdSelection.start;
      const end = textarea.selectionEnd ?? this.mdSelection.end;
      return {
        start: Math.min(start, end),
        end: Math.max(start, end),
      };
    }
    return {
      start: Math.min(this.mdSelection.start, this.mdSelection.end),
      end: Math.max(this.mdSelection.start, this.mdSelection.end),
    };
  }

  private applyTextareaUpdate(
    newValue: string,
    selectionStart: number,
    selectionEnd: number,
    recordHistory = true
  ) {
    const textarea = this.markdownRef.nativeElement;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    if (recordHistory) {
      this.pushHistory(
        textarea.value,
        textarea.selectionStart ?? selectionStart,
        textarea.selectionEnd ?? selectionEnd
      );
      this.pushHistory(newValue, selectionStart, selectionEnd);
    }

    textarea.value = newValue;
    // Subito, non solo nel setTimeout: assegnare value porta il cursore in fondo e
    // un tasto premuto prima del timeout (es. Invio tenuto premuto) finirebbe lì
    if (document.activeElement === textarea) textarea.setSelectionRange(selectionStart, selectionEnd);
    this.markdownControl.setValue(newValue);
    this.checkMinMarkdownChars();

    this.mdSelection.start = selectionStart;
    this.mdSelection.end = selectionEnd;
    this.cursorPosition = selectionStart;

    setTimeout(() => {
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(selectionStart, selectionEnd);
      window.scrollTo(scrollX, scrollY);
      this.autoResizeTextarea(textarea, true);
    });
  }

  onMarkdownInput() {
    const textarea = this.markdownRef?.nativeElement;
    if (textarea) {
      this.pushHistory(
        textarea.value,
        textarea.selectionStart ?? 0,
        textarea.selectionEnd ?? 0
      );
      this.autoResizeTextarea(textarea, true);
    }
  }

  onMarkdownKeydown(event: KeyboardEvent) {
    // Composizione in corso (tastiere asiatiche, suggerimenti su Android): i tasti sono suoi
    if (event.isComposing || event.keyCode === 229) return;
    const mod = event.ctrlKey || event.metaKey;

    if (mod && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'b') {
        event.preventDefault();
        this.insertChars('**');
      } else if (key === 'i') {
        event.preventDefault();
        this.insertChars('*');
      } else if (key === 'u') {
        event.preventDefault();
        this.insertTag('u');
      } else if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        this.undo();
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        this.redo();
      }
      return;
    }

    if (event.key === 'Tab' && !event.altKey) {
      event.preventDefault();
      this.indentSelection(event.shiftKey);
      return;
    }

    // Backspace negli spazi a inizio riga: toglie un livello di rientro, non uno spazio
    if (event.key === 'Backspace' && !event.shiftKey && !event.altKey) {
      const value = this.markdownRef.nativeElement.value;
      const { start, end } = this.getSelectionRange();
      if (start !== end) return;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const before = value.substring(lineStart, start);
      if (before.length < INDENT_UNIT.length || !/^ +$/.test(before)) return;
      event.preventDefault();
      const remove = before.length % INDENT_UNIT.length || INDENT_UNIT.length;
      this.applyTextareaUpdate(value.substring(0, start - remove) + value.substring(start), start - remove, start - remove);
      return;
    }

    // Continuazione automatica citazioni/callout (>), elenchi puntati, task list ed elenchi numerati
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const textarea = this.markdownRef.nativeElement;
      const { start, end } = this.getSelectionRange();
      if (start !== end) return;

      const value = textarea.value;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const nextNewline = value.indexOf('\n', start);
      const lineEnd = nextNewline === -1 ? value.length : nextNewline;
      const beforeCursorInLine = value.substring(lineStart, start);
      const afterCursorInLine = value.substring(start, lineEnd);

      // Rileva eventuale prefisso citazione/callout (es. "> " o ">> ")
      const quoteMatch = beforeCursorInLine.match(/^([ \t]*(?:>[ \t]*)+)(.*)$/);
      const rawQuotePrefix = quoteMatch ? quoteMatch[1] : '';
      const quotePrefix = rawQuotePrefix
        ? rawQuotePrefix.replace(/\s*$/, ' ')
        : '';
      const contentInLine = quoteMatch ? quoteMatch[2] : beforeCursorInLine;
      // Nei blocchi ``` (codice, Mermaid) niente elenchi automatici: solo il rientro
      const inCode = isInsideCodeFence(value, lineStart);

      // 1. Task list (- [ ] voce, anche dentro >)
      const taskMatch = inCode
        ? null
        : contentInLine.match(/^([ \t]*)([-*+])\s+\[[ xX]\]\s+(.*)$/);
      if (taskMatch) {
        event.preventDefault();
        const [, indent, bullet, contentBefore] = taskMatch;
        if (!contentBefore.trim() && !afterCursorInLine.trim()) {
          const fallbackPrefix = quotePrefix + indent;
          const newValue =
            value.substring(0, lineStart) +
            fallbackPrefix +
            value.substring(lineEnd);
          const cursor = lineStart + fallbackPrefix.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        } else {
          const insertion = `\n${quotePrefix}${indent}${bullet} [ ] `;
          const newValue =
            value.substring(0, start) + insertion + value.substring(start);
          const cursor = start + insertion.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        }
        return;
      }

      // 2. Elenco puntato (- voce / * voce / + voce, anche dentro >)
      const bulletMatch = inCode ? null : contentInLine.match(/^([ \t]*)([-*+])\s+(.*)$/);
      if (bulletMatch) {
        event.preventDefault();
        const [, indent, bullet, contentBefore] = bulletMatch;
        if (!contentBefore.trim() && !afterCursorInLine.trim()) {
          const fallbackPrefix = quotePrefix + indent;
          const newValue =
            value.substring(0, lineStart) +
            fallbackPrefix +
            value.substring(lineEnd);
          const cursor = lineStart + fallbackPrefix.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        } else {
          const insertion = `\n${quotePrefix}${indent}${bullet} `;
          const newValue =
            value.substring(0, start) + insertion + value.substring(start);
          const cursor = start + insertion.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        }
        return;
      }

      // 3. Elenco numerato (1. voce / 1) voce, anche dentro >)
      const orderedMatch = inCode ? null : contentInLine.match(/^([ \t]*)(\d+)([.)])\s+(.*)$/);
      if (orderedMatch) {
        event.preventDefault();
        const [, indent, numStr, punct, contentBefore] = orderedMatch;
        if (!contentBefore.trim() && !afterCursorInLine.trim()) {
          const fallbackPrefix = quotePrefix + indent;
          const newValue =
            value.substring(0, lineStart) +
            fallbackPrefix +
            value.substring(lineEnd);
          const cursor = lineStart + fallbackPrefix.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        } else {
          const nextNum = parseInt(numStr, 10) + 1;
          const fullIndent = quotePrefix + indent;
          const insertion = `\n${fullIndent}${nextNum}${punct} `;
          const beforePart = value.substring(0, start) + insertion;
          const afterPart = this.renumberFollowingOrderedItems(
            value.substring(start),
            fullIndent,
            punct,
            nextNum + 1
          );
          const newValue = beforePart + afterPart;
          const cursor = beforePart.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        }
        return;
      }

      // 4. Citazione / Callout (> testo), con il rientro del testo dopo ">"
      if (quoteMatch) {
        event.preventDefault();
        // Riga vuota: si esce dalla citazione, tranne dentro un blocco di codice citato
        if (!inCode && !contentInLine.trim() && !afterCursorInLine.trim()) {
          const leadingIndent = rawQuotePrefix.match(/^[ \t]*/)?.[0] ?? '';
          const newValue =
            value.substring(0, lineStart) +
            leadingIndent +
            value.substring(lineEnd);
          const cursor = lineStart + leadingIndent.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        } else {
          const contentIndent = (rawQuotePrefix.match(/>([ \t]*)$/)?.[1] ?? '').slice(1);
          const insertion = `\n${quotePrefix}${contentIndent}`;
          const newValue =
            value.substring(0, start) + insertion + value.substring(start);
          const cursor = start + insertion.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        }
        return;
      }

      // 5. Rientro mantenuto (codice, Mermaid, testo rientrato)
      const indent = beforeCursorInLine.match(/^[ \t]*/)?.[0] ?? '';
      if (!indent) return;
      event.preventDefault();
      if (!beforeCursorInLine.trim() && !afterCursorInLine.trim()) {
        // Riga di soli spazi: resta vuota, il rientro passa alla riga nuova
        const newValue = value.substring(0, lineStart) + '\n' + indent + value.substring(lineEnd);
        const cursor = lineStart + 1 + indent.length;
        this.applyTextareaUpdate(newValue, cursor, cursor);
      } else {
        const insertion = '\n' + indent;
        const cursor = start + insertion.length;
        this.applyTextareaUpdate(value.substring(0, start) + insertion + value.substring(start), cursor, cursor);
      }
    }
  }

  /**
   * Tab: rientro al cursore, o di tutte le righe se la selezione ne prende più
   * d'una. Maiusc+Tab toglie un livello di rientro alle righe selezionate.
   */
  private indentSelection(outdent: boolean): void {
    const value = this.markdownRef.nativeElement.value;
    const { start, end } = this.getSelectionRange();
    const multiLine = value.substring(start, end).includes('\n');
    if (!outdent && !multiLine) {
      const cursor = start + INDENT_UNIT.length;
      this.applyTextareaUpdate(value.substring(0, start) + INDENT_UNIT + value.substring(end), cursor, cursor);
      return;
    }

    const blockStart = value.lastIndexOf('\n', start - 1) + 1;
    // Selezione che finisce a inizio riga: quella riga non è selezionata
    const lastSelected = end > start && value[end - 1] === '\n' ? end - 1 : end;
    const nextNewline = value.indexOf('\n', lastSelected);
    const blockEnd = nextNewline === -1 ? value.length : nextNewline;

    const edits: { at: number; removed: number; inserted: number }[] = [];
    let at = blockStart;
    const lines = value.substring(blockStart, blockEnd).split('\n').map((line) => {
      let result = line;
      if (outdent) {
        const removed = line.startsWith('\t') ? 1 : (line.match(/^ +/)?.[0].length ?? 0);
        const count = Math.min(removed, line.startsWith('\t') ? 1 : INDENT_UNIT.length);
        if (count) {
          result = line.substring(count);
          edits.push({ at, removed: count, inserted: 0 });
        }
      } else if (line.trim()) {
        // Le righe vuote restano senza spazi
        result = INDENT_UNIT + line;
        edits.push({ at, removed: 0, inserted: INDENT_UNIT.length });
      }
      at += line.length + 1;
      return result;
    });
    if (!edits.length) return;

    // Posizioni del cursore e della selezione dopo le modifiche
    const map = (position: number) =>
      edits.reduce(
        (shift, edit) =>
          position > edit.at ? shift + edit.inserted - Math.min(edit.removed, position - edit.at) : shift,
        position
      );
    const newValue = value.substring(0, blockStart) + lines.join('\n') + value.substring(blockEnd);
    this.applyTextareaUpdate(newValue, map(start), map(end));
  }

  private renumberFollowingOrderedItems(
    afterText: string,
    indent: string,
    punct: string,
    startNum: number
  ): string {
    const lines = afterText.split('\n');
    const escapedIndent = indent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedPunct = punct.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const itemRegex = new RegExp(
      `^${escapedIndent}(\\d+)${escapedPunct}(\\s+.*)$`
    );

    let currentNum = startNum;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(itemRegex);
      if (match) {
        lines[i] = `${indent}${currentNum++}${punct}${match[2]}`;
      } else if (
        line.trim() === '' ||
        line.startsWith(indent + '  ') ||
        line.startsWith(indent + '\t')
      ) {
        continue;
      } else {
        break;
      }
    }
    return lines.join('\n');
  }

  autoResizeDescription() {
    const textarea = this.descriptionRef?.nativeElement;
    if (!textarea) return;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
    window.scrollTo(scrollX, scrollY);
  }

  autoResizeTextarea(textarea?: HTMLTextAreaElement, keepCaretInView = true) {
    if (!textarea) return;

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;

    window.scrollTo(scrollX, scrollY);

    if (keepCaretInView && document.activeElement === textarea) {
      this.scrollCaretIfBelowViewport(textarea);
    }
  }

  private scrollCaretIfBelowViewport(textarea: HTMLTextAreaElement) {
    const caretBottom = this.getCaretViewportBottom(textarea);
    const bottomThreshold = window.innerHeight - 36;

    if (caretBottom > bottomThreshold) {
      window.scrollBy({
        top: caretBottom - bottomThreshold,
        behavior: 'instant' as ScrollBehavior,
      });
    }
  }

  private getCaretViewportBottom(textarea: HTMLTextAreaElement): number {
    const style = window.getComputedStyle(textarea);
    const mirror = document.createElement('div');

    const propertiesToCopy = [
      'boxSizing',
      'width',
      'paddingTop',
      'paddingRight',
      'paddingBottom',
      'paddingLeft',
      'borderTopWidth',
      'borderRightWidth',
      'borderBottomWidth',
      'borderLeftWidth',
      'fontFamily',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'letterSpacing',
      'lineHeight',
      'textTransform',
      'wordSpacing',
      'textIndent',
    ] as const;

    mirror.style.position = 'fixed';
    mirror.style.top = '0';
    mirror.style.left = '-9999px';
    mirror.style.visibility = 'hidden';
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.wordWrap = 'break-word';
    mirror.style.overflowWrap = 'break-word';

    for (const prop of propertiesToCopy) {
      mirror.style[prop] = style[prop];
    }

    const pos = textarea.selectionEnd ?? textarea.value.length;
    mirror.textContent = textarea.value.substring(0, pos);

    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    mirror.appendChild(marker);

    document.body.appendChild(mirror);
    const lineHeight =
      parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4 || 22;
    const markerOffsetTop = marker.offsetTop;
    document.body.removeChild(mirror);

    const rect = textarea.getBoundingClientRect();
    return rect.top + markerOffsetTop + lineHeight - textarea.scrollTop;
  }

  insertChars(chars: string) {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;

    if (start === end) {
      const newValue =
        value.substring(0, start) + chars + chars + value.substring(end);
      const cursor = start + chars.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    const selected = value.substring(start, end);
    const before = value.substring(0, start);
    const after = value.substring(end);

    const isSingleConflict = (str: string, atEnd: boolean) => {
      if (chars.length !== 1) return false;
      const double = chars + chars;
      const triple = double + chars;
      return atEnd
        ? str.endsWith(double) && !str.endsWith(triple)
        : str.startsWith(double) && !str.startsWith(triple);
    };

    if (
      before.endsWith(chars) &&
      after.startsWith(chars) &&
      !isSingleConflict(before, true) &&
      !isSingleConflict(after, false)
    ) {
      const newValue =
        before.slice(0, -chars.length) + selected + after.slice(chars.length);
      const newStart = start - chars.length;
      this.applyTextareaUpdate(newValue, newStart, newStart + selected.length);
      return;
    }

    if (
      selected.length >= chars.length * 2 &&
      selected.startsWith(chars) &&
      selected.endsWith(chars) &&
      !isSingleConflict(selected, false) &&
      !isSingleConflict(selected, true)
    ) {
      const unwrapped = selected.slice(chars.length, -chars.length);
      const newValue = before + unwrapped + after;
      this.applyTextareaUpdate(newValue, start, start + unwrapped.length);
      return;
    }

    const leadingSpaces = selected.match(/^(?:[ \t]*>[ \t]*|\s*)/)?.[0] ?? '';
    const trailingSpaces = selected.match(/\s*$/)?.[0] ?? '';
    const core = selected.slice(
      leadingSpaces.length,
      selected.length - trailingSpaces.length
    );

    if (!core) {
      const newValue = before + chars + chars + after;
      const cursor = start + chars.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    const newValue =
      before + leadingSpaces + chars + core + chars + trailingSpaces + after;
    const newStart = start + leadingSpaces.length + chars.length;
    const newEnd = newStart + core.length;
    this.applyTextareaUpdate(newValue, newStart, newEnd);
  }

  insertTag(tag: string) {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;
    const openTag = `<${tag}>`;
    const closeTag = `</${tag}>`;

    if (start === end) {
      const newValue =
        value.substring(0, start) + openTag + closeTag + value.substring(end);
      const cursor = start + openTag.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    const selected = value.substring(start, end);
    const before = value.substring(0, start);
    const after = value.substring(end);

    if (before.endsWith(openTag) && after.startsWith(closeTag)) {
      const newValue =
        before.slice(0, -openTag.length) +
        selected +
        after.slice(closeTag.length);
      const newStart = start - openTag.length;
      this.applyTextareaUpdate(newValue, newStart, newStart + selected.length);
      return;
    }

    if (
      selected.startsWith(openTag) &&
      selected.endsWith(closeTag) &&
      selected.length >= openTag.length + closeTag.length
    ) {
      const unwrapped = selected.slice(openTag.length, -closeTag.length);
      const newValue = before + unwrapped + after;
      this.applyTextareaUpdate(newValue, start, start + unwrapped.length);
      return;
    }

    const leadingSpaces = selected.match(/^\s*/)?.[0] ?? '';
    const trailingSpaces = selected.match(/\s*$/)?.[0] ?? '';
    const core = selected.slice(
      leadingSpaces.length,
      selected.length - trailingSpaces.length
    );

    if (!core) {
      const newValue = before + openTag + closeTag + after;
      const cursor = start + openTag.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    const newValue =
      before +
      leadingSpaces +
      openTag +
      core +
      closeTag +
      trailingSpaces +
      after;
    const newStart = start + leadingSpaces.length + openTag.length;
    const newEnd = newStart + core.length;
    this.applyTextareaUpdate(newValue, newStart, newEnd);
  }

  insertCallout(type: string) {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;
    const before = value.substring(0, start);
    const after = value.substring(end);

    const prefix =
      before.length === 0
        ? ''
        : before.endsWith('\n\n')
          ? ''
          : before.endsWith('\n')
            ? '\n'
            : '\n\n';
    const suffix = after.startsWith('\n\n')
      ? ''
      : after.startsWith('\n')
        ? '\n'
        : '\n\n';

    const selected = value.substring(start, end).trim();
    const bodyText = selected || 'Testo...';
    const quotedBody = bodyText
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    const header = `> [!${type}]`;
    const block = `${header}\n${quotedBody}`;

    const newValue = before + prefix + block + suffix + after;
    const textStart = before.length + prefix.length + header.length + 3;
    this.applyTextareaUpdate(newValue, textStart, textStart + bodyText.length);
  }

  insertMermaid(type: string) {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;
    const before = value.substring(0, start);
    const after = value.substring(end);

    const prefix =
      before.length === 0
        ? ''
        : before.endsWith('\n\n')
          ? ''
          : before.endsWith('\n')
            ? '\n'
            : '\n\n';
    const suffix = after.startsWith('\n\n')
      ? ''
      : after.startsWith('\n')
        ? '\n'
        : '\n\n';

    const diagram =
      value.substring(start, end).trim() ||
      MERMAID_TEMPLATES[type] ||
      MERMAID_TEMPLATES['flowchart'];
    const block = `${prefix}\`\`\`mermaid\n${diagram}\n\`\`\`${suffix}`;
    const newValue = before + block + after;
    const codeStart = before.length + prefix.length + 11;
    this.applyTextareaUpdate(newValue, codeStart, codeStart + diagram.length);
  }

  clearFormatting() {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    if (start === end) return;

    const value = textarea.value;
    const selected = value.substring(start, end);

    const cleaned = selected
      .replace(/<\/?(u|mark|sup|sub|b|i|s|em|strong)>/gi, '')
      .replace(/(\*\*|~~|\$\$|\*|`|\$)/g, '')
      .replace(
        /^[ \t]*(?:#{1,6}\s+|>\s+\[![A-Z]+\]\s*|>\s+|-\s+\[[ xX]\]\s+|-\s+|\d+[.)]\s+)/gim,
        ''
      );

    const newValue = value.substring(0, start) + cleaned + value.substring(end);
    this.applyTextareaUpdate(newValue, start, start + cleaned.length);
  }

  insertHorizontalLine() {
    const textarea = this.markdownRef.nativeElement;
    const { end } = this.getSelectionRange();
    const value = textarea.value;

    const nextNewline = value.indexOf('\n', end);
    const pos = nextNewline === -1 ? value.length : nextNewline;

    const before = value.substring(0, pos);
    const after = value.substring(pos);
    const prefix =
      before.length === 0
        ? ''
        : before.endsWith('\n\n')
          ? ''
          : before.endsWith('\n')
            ? '\n'
            : '\n\n';
    const suffix = after.startsWith('\n\n')
      ? ''
      : after.startsWith('\n')
        ? '\n'
        : '\n\n';

    const snippet = `${prefix}---${suffix}`;
    const newValue = before + snippet + after;
    const cursor = before.length + snippet.length;
    this.applyTextareaUpdate(newValue, cursor, cursor);
  }

  insertTable() {
    const textarea = this.markdownRef.nativeElement;
    const { end } = this.getSelectionRange();
    const value = textarea.value;

    const nextNewline = value.indexOf('\n', end);
    const pos = nextNewline === -1 ? value.length : nextNewline;

    const before = value.substring(0, pos);
    const after = value.substring(pos);
    const prefix =
      before.length === 0
        ? ''
        : before.endsWith('\n\n')
          ? ''
          : before.endsWith('\n')
            ? '\n'
            : '\n\n';
    const suffix = after.startsWith('\n\n')
      ? ''
      : after.startsWith('\n')
        ? '\n'
        : '\n\n';

    const table =
      '| Column 1 | Column 2 |\n| -------- | -------- |\n| Content  | Content  |\n| Content  | Content  |';
    const newValue = before + prefix + table + suffix + after;
    const colStart = before.length + prefix.length + 2;
    this.applyTextareaUpdate(newValue, colStart, colStart + 8);
  }

  insertLatex() {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;

    if (start === end) {
      const before = value.substring(0, start);
      const after = value.substring(end);
      const prefix =
        before.length === 0
          ? ''
          : before.endsWith('\n\n')
            ? ''
            : before.endsWith('\n')
              ? '\n'
              : '\n\n';
      const suffix = after.startsWith('\n\n')
        ? ''
        : after.startsWith('\n')
          ? '\n'
          : '\n\n';
      const block = `${prefix}$$\n\n$$${suffix}`;
      const newValue = before + block + after;
      const cursor = before.length + prefix.length + 3;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    const selected = value.substring(start, end);
    const before = value.substring(0, start);
    const after = value.substring(end);

    if (before.endsWith('$$') && after.startsWith('$$')) {
      const newValue = before.slice(0, -2) + selected + after.slice(2);
      const newStart = start - 2;
      this.applyTextareaUpdate(newValue, newStart, newStart + selected.length);
      return;
    }

    if (
      selected.startsWith('$$') &&
      selected.endsWith('$$') &&
      selected.length >= 4
    ) {
      const unwrapped = selected.slice(2, -2).replace(/^\n|\n$/g, '');
      const newValue = before + unwrapped + after;
      this.applyTextareaUpdate(newValue, start, start + unwrapped.length);
      return;
    }

    const leadingSpaces = selected.match(/^[ \t]*/)?.[0] ?? '';
    const trailingSpaces = selected.match(/[ \t]*$/)?.[0] ?? '';
    const core = selected.slice(
      leadingSpaces.length,
      selected.length - trailingSpaces.length
    );

    if (!core) {
      const newValue = before + '$$\n\n$$' + after;
      const cursor = start + 3;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    if (core.includes('\n')) {
      const trimmedCore = core.replace(/^\n+|\n+$/g, '');
      const prefix =
        before.length === 0 ? '' : before.endsWith('\n') ? '' : '\n';
      const suffix = after.length === 0 || after.startsWith('\n') ? '' : '\n';
      const block = `${prefix}$$\n${trimmedCore}\n$$${suffix}`;
      const newValue = before + block + after;
      const newStart = before.length + prefix.length + 3;
      this.applyTextareaUpdate(
        newValue,
        newStart,
        newStart + trimmedCore.length
      );
    } else {
      const newValue =
        before + leadingSpaces + '$$' + core + '$$' + trailingSpaces + after;
      const newStart = start + leadingSpaces.length + 2;
      this.applyTextareaUpdate(newValue, newStart, newStart + core.length);
    }
  }

  insertCodeBlock(language: string) {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;
    const before = value.substring(0, start);
    const after = value.substring(end);
    const prefix =
      before.length === 0 ? '' : before.endsWith('\n') ? '' : '\n';
    const suffix = after.length === 0 || after.startsWith('\n') ? '' : '\n';

    if (start === end) {
      const block = `${prefix}\`\`\`${language}\n\n\`\`\`${suffix}`;
      const newValue = before + block + after;
      const cursor = before.length + prefix.length + 4 + language.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);
      return;
    }

    const selected = value.substring(start, end).replace(/^\n+|\n+$/g, '');
    const block = `${prefix}\`\`\`${language}\n${selected}\n\`\`\`${suffix}`;
    const newValue = before + block + after;
    const newStart = before.length + prefix.length + 4 + language.length;
    this.applyTextareaUpdate(newValue, newStart, newStart + selected.length);
  }

  insertInLineStarts(chars: string) {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const value = textarea.value;

    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const effectiveEnd =
      end > start && value.charAt(end - 1) === '\n' ? end - 1 : end;
    const nextNewline = value.indexOf('\n', effectiveEnd);
    const lineEnd = nextNewline === -1 ? value.length : nextNewline;

    const block = value.substring(lineStart, lineEnd);
    const lines = block.split('\n');
    const isOrderedList = /^\d+\.\s$/.test(chars);
    const isHeading = /^#{1,6}\s$/.test(chars);

    const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
    const targetLines = nonEmptyLines.length > 0 ? nonEmptyLines : lines;

    const allAlreadyHavePrefix = targetLines.every((line) =>
      isOrderedList ? /^\d+\.\s/.test(line) : line.startsWith(chars)
    );

    let listIndex = 1;
    const updatedLines = lines.map((line) => {
      if (nonEmptyLines.length > 0 && line.trim().length === 0) {
        return line;
      }
      if (allAlreadyHavePrefix) {
        return isOrderedList
          ? line.replace(/^\d+\.\s/, '')
          : line.slice(chars.length);
      }
      if (isHeading && /^#{1,6}\s/.test(line)) {
        return line.replace(/^#{1,6}\s/, chars);
      }
      const prefix = isOrderedList ? `${listIndex++}. ` : chars;
      return prefix + line;
    });

    const updatedBlock = updatedLines.join('\n');
    const newValue =
      value.substring(0, lineStart) + updatedBlock + value.substring(lineEnd);

    if (start === end) {
      const delta = updatedBlock.length - block.length;
      const newCursor = Math.max(lineStart, start + delta);
      this.applyTextareaUpdate(newValue, newCursor, newCursor);
    } else {
      this.applyTextareaUpdate(
        newValue,
        lineStart,
        lineStart + updatedBlock.length
      );
    }
  }

  insertImage() {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const selectedText = textarea.value.substring(start, end).trim();

    const dialogRef = this.linkDialog.open(MarkdownLinkDialogComponent, {
      data: { text: selectedText || this.text, link: this.link, mode: 'image' },
    });

    dialogRef.afterClosed().subscribe((data) => {
      if (!data) return;
      const altText = (data.text || selectedText || '').trim();
      const url = (data.link || '').trim();
      if (!url) return;

      const currentVal = textarea.value;
      const before = currentVal.substring(0, start);
      const after = currentVal.substring(end);
      const prefix =
        before.length === 0
          ? ''
          : before.endsWith('\n\n')
            ? ''
            : before.endsWith('\n')
              ? '\n'
              : '\n\n';
      const suffix = after.startsWith('\n\n')
        ? ''
        : after.startsWith('\n')
          ? '\n'
          : '\n\n';

      const snippet = `${prefix}![${altText}](${url})${suffix}`;
      const newValue = before + snippet + after;
      const cursor = before.length + snippet.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);

      this.text = '';
      this.link = '';
    });
  }

  insertLink() {
    const textarea = this.markdownRef.nativeElement;
    const { start, end } = this.getSelectionRange();
    const selectedText = textarea.value.substring(start, end);

    const dialogRef = this.linkDialog.open(MarkdownLinkDialogComponent, {
      data: { text: selectedText || this.text, link: this.link },
    });

    dialogRef.afterClosed().subscribe((data) => {
      if (!data) return;
      const url = (data.link || '').trim();
      if (!url) return;
      const linkText = (data.text || selectedText || url).trim();

      const currentVal = textarea.value;
      const markdownLink = `[${linkText}](${url})`;
      const newValue =
        currentVal.substring(0, start) +
        markdownLink +
        currentVal.substring(end);
      const cursor = start + markdownLink.length;
      this.applyTextareaUpdate(newValue, cursor, cursor);

      this.text = '';
      this.link = '';
    });
  }

  /**
   * Le immagini scelte compaiono subito (con lo spinner) nell'ordine di
   * selezione; intanto vengono compresse una alla volta fuori dalla pagina.
   * Quelle che non si aprono vengono tolte con un avviso.
   */
  onChangeImage(event: Event) {
    const files = selectedFiles(event);
    if (!files.length) return;
    const added = files.slice(0, Math.max(0, MAX_IMAGES - this.loadedImages.length));
    if (added.length < files.length) this.showAttachmentNotice('attachmentsLimitImages');

    const results = added.map((file) => this.addImage(file).ready);
    Promise.all(results).then((ok) => {
      if (ok.includes(false)) this.showAttachmentNotice('attachmentsInvalidImages');
    });
  }

  private addImage(original: File): ImageAttachment {
    const abort = new AbortController();
    const image: ImageAttachment = { file: original, abort, ready: Promise.resolve(true) };
    image.ready = this.imageCompression.prepare(original, abort.signal).then(
      ({ file, thumb }) => {
        if (abort.signal.aborted) return true;
        image.file = file;
        image.link = URL.createObjectURL(file);
        image.thumb = thumb === file ? image.link : URL.createObjectURL(thumb);
        return true;
      },
      () => {
        // Tolta dall'utente mentre era in coda: niente avviso
        if (abort.signal.aborted) return true;
        this.removeImage(image);
        return false;
      },
    );
    this.loadedImages.push(image);
    return image;
  }

  deleteImage(index: number) {
    this.removeImage(this.loadedImages[index]);
  }

  private removeImage(image: ImageAttachment) {
    const index = this.loadedImages.indexOf(image);
    if (index >= 0) this.loadedImages.splice(index, 1);
    this.releaseImage(image);
  }

  /** Ferma la compressione (se ancora in coda) e libera gli indirizzi locali */
  private releaseImage(image: ImageAttachment) {
    image.abort.abort();
    if (image.thumb && image.thumb !== image.link) URL.revokeObjectURL(image.thumb);
    if (image.link) URL.revokeObjectURL(image.link);
    image.link = image.thumb = undefined;
  }

  onChangeVideo(event: Event) {
    this.addFiles(selectedFiles(event), this.loadedVideos, MAX_VIDEOS, 'attachmentsLimitVideos');
  }

  deleteVideo(index: number) {
    this.loadedVideos.splice(index, 1);
  }

  onChangeDocument(event: Event) {
    this.addFiles(selectedFiles(event), this.loadedDocuments, MAX_DOCUMENTS, 'attachmentsLimitDocuments');
  }

  /** Punto in cui è iniziato il click su un allegato: se poi si è spostato era un trascinamento */
  private attachmentPointer?: { x: number; y: number };

  onAttachmentPointerDown(event: PointerEvent) {
    this.attachmentPointer = { x: event.clientX, y: event.clientY };
  }

  /** Apre foto e video allegati nello stesso visualizzatore della nota */
  openAttachmentViewer(type: MediaItem['type'], index: number, event?: MouseEvent) {
    if (this.wasAttachmentDragged(event)) return;

    if (type === 'image') {
      // Solo le immagini già pronte (le altre hanno ancora lo spinner)
      const ready = this.loadedImages.filter((image) => image.link);
      const start = ready.indexOf(this.loadedImages[index]);
      if (start < 0) return;
      const items: MediaItem[] = ready.map((image) => ({ type, name: image.file.name, url: image.link! }));
      MediaViewerComponent.open(this.dialog, { items, index: start });
      return;
    }
    // I video restano File fino alla pubblicazione: indirizzi locali solo finché il viewer è aperto
    const urls = this.loadedVideos.map((video) => URL.createObjectURL(video));
    const items: MediaItem[] = this.loadedVideos.map((video, i) => ({ type, name: video.name, url: urls[i] }));
    MediaViewerComponent.open(this.dialog, { items, index })
      .afterClosed()
      .subscribe(() => urls.forEach((url) => URL.revokeObjectURL(url)));
  }

  /**
   * Apre un documento allegato come nella nota: il browser mostra quelli che sa
   * visualizzare (in una nuova scheda, per non lasciare l'editor) e scarica gli altri.
   */
  openAttachmentDocument(index: number, event?: MouseEvent) {
    if (this.wasAttachmentDragged(event)) return;
    const file = this.loadedDocuments[index];
    if (!file) return;

    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    if (INLINE_DOCUMENT_TYPES.test(file.type)) {
      link.target = '_blank';
      link.rel = 'noopener';
    } else {
      link.download = file.name;
    }
    link.click();
    // La nuova scheda carica il file subito: poi l'indirizzo locale non serve più
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  /** Il click chiude un trascinamento (riordino) e non va considerato un'apertura */
  private wasAttachmentDragged(event?: MouseEvent): boolean {
    const start = this.attachmentPointer;
    return !!event && !!start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5;
  }

  /** Aggiunge i file scelti fino al limite della lista e avvisa di quelli rimasti fuori */
  private addFiles(files: File[], list: File[], max: number, limitKey: string) {
    const added = files.slice(0, Math.max(0, max - list.length));
    list.push(...added);
    if (added.length < files.length) this.showAttachmentNotice(limitKey);
  }

  private showAttachmentNotice(key: string) {
    this.snackBar.open(this.translator.t(key), undefined, { duration: 4000 });
  }

  deleteDocument(index: number) {
    this.loadedDocuments.splice(index, 1);
  }

  /** Riordina un allegato trascinato: l'ordine della lista è quello di caricamento */
  moveAttachment<T>(list: T[], event: CdkDragDrop<T[]>) {
    moveItemInArray(list, event.previousIndex, event.currentIndex);
  }

  setSchool(school: string) {
    this.schoolValue = school;
  }

  setSubject(subject: string) {
    this.subjectValue = subject;
  }

  uploadNote() {
    this.titleRef.nativeElement.focus();
    this.titleRef.nativeElement.blur();
    this.descriptionRef.nativeElement.focus();
    this.descriptionRef.nativeElement.blur();
    this.markdownRef.nativeElement.focus();
    this.markdownRef.nativeElement.blur();

    this.updateTitleErrorMessage();
    this.updateDescriptionErrorMessage();
    this.updateMarkdownErrorMessage();

    if (
      this.markdownRef.nativeElement.value.trim().length < 100 ||
      this.descriptionRef.nativeElement.value.trim().length <= 0 ||
      this.titleRef.nativeElement.value.trim().length <= 0
    )
      return;
    if (!localStorage.getItem('access_token')) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    this.spinner.show();
    if (this.parameters['id']) {
      this.cnoulegAPIService.auth().subscribe({
        next: () => {
          this.cnoulegAPIService
            .updateNote(
              this.titleRef.nativeElement.value.trim(),
              this.subjectValue,
              this.schoolValue,
              this.tags,
              this.descriptionRef.nativeElement.value.trim(),
              this.markdownRef.nativeElement.value.trim(),
              this.parameters['id']
            )
            .subscribe({
              next: () => {
                this.spinner.hide();
                this.nav.leaveTo('/note/' + this.parameters['id']);
              },
              error: (err) => this.onPublishError(err),
            });
        },
        error: (err) => this.onPublishError(err),
      });
    } else {
      // Si aspettano le immagini ancora in compressione (quelle non valide vengono tolte)
      if (this.loadedImages.some((image) => !image.link)) this.showSpinner('attachmentsPreparing');
      Promise.all(this.loadedImages.map((image) => image.ready)).then(() => {
        this.spinnerMessage = '';
        this.publishNewNote();
      });
    }
  }

  private publishNewNote() {
    this.cnoulegAPIService.auth().subscribe({
      next: () => {
        const [images, videos, documents] = uniqueFileNames([
          this.loadedImages.map((image) => image.file),
          this.loadedVideos,
          this.loadedDocuments,
        ]);
        this.cnoulegAPIService
          .uploadNote(
            images,
            videos,
            documents,
            this.titleRef.nativeElement.value.trim(),
            this.subjectValue,
            this.schoolValue,
            this.tags,
            this.descriptionRef.nativeElement.value.trim(),
            this.markdownRef.nativeElement.value.trim()
          )
          .subscribe({
            next: (res: any) => {
              this.spinner.hide();
              this.nav.leaveTo('/note/' + res.id);
            },
            error: (err) => this.onPublishError(err),
          });
      },
      error: (err) => this.onPublishError(err),
    });
  }

  /**
   * Pubblicazione non riuscita: la nota resta nell'editor. Con la sessione
   * scaduta si chiede di accedere. Gli errori 400 li gestisce l'editor: se il
   * server non riesce a rendere sicuro l'HTML scritto nel markdown lo si dice
   * con un messaggio specifico; gli altri li mostra l'intercettore.
   */
  private onPublishError(err: unknown): void {
    this.spinner.hide();
    if (isAuthError(err)) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    if (!(err instanceof HttpErrorResponse) || err.status !== 400) return;
    const reason = String(err.error?.error ?? '');
    const key = /could not be made safe/i.test(reason) ? 'noteUnsafeHtml' : errorMessageKey(err);
    this.snackBar.open(this.translator.t(key), undefined, { duration: 7000 });
  }

  updateTitleErrorMessage() {
    if (this.titleControl.hasError('required')) {
      this.titleErrorMessage =
        this.translator.t('titleEmptyError');
    } else {
      this.titleErrorMessage = '';
    }
  }

  updateDescriptionErrorMessage() {
    if (this.descriptionControl.hasError('required')) {
      this.descriptionErrorMessage =
        this.translator.t('descriptionEmptyError');
    } else {
      this.descriptionErrorMessage = '';
    }
  }

  updateMarkdownErrorMessage() {
    if (this.markdownControl.hasError('required')) {
      this.markdownErrorMessage =
        this.translator.t('markdownEmptyError');
    } else if (this.markdownControl.hasError('notEnough')) {
      this.markdownErrorMessage =
        this.translator.t('markdownMinCharsError');
    } else {
      this.markdownErrorMessage = '';
    }
  }

  checkMinMarkdownChars() {
    if (
      this.markdownRef.nativeElement.value.trim().length < 100 &&
      this.markdownRef.nativeElement.value.trim().length > 0
    )
      this.markdownControl.setErrors({ notEnough: true });
    else {
      this.markdownControl.setErrors({ notEnough: null });
      this.markdownControl.updateValueAndValidity();
    }
  }

  renderKatex(): void {
    renderMath(this.markdownContainer?.nativeElement);
  }

  /**
   * Apre il dialog di scansione (fino a 4 foto, con ritaglio) e converte
   * le immagini scelte in Markdown, aggiungendolo in fondo all'editor.
   */
  openScanDialog(): void {
    ScanNotesDialogComponent.open(this.dialog)
      .afterClosed()
      .subscribe((files) => {
        if (files?.length) this.convertImagesToMarkdown(files);
      });
  }

  /** Invia le immagini (nell'ordine scelto) all'API in un'unica richiesta */
  private convertImagesToMarkdown(images: File[]): void {
    this.showSpinner('scanConverting');
    this.cnoulegAPIService.gemini(images).subscribe({
      next: (res: any) => {
        this.hideSpinner();
        const scannedMarkdown = (res?.responce ?? res?.response ?? '').trim();
        if (scannedMarkdown) this.appendMarkdown(scannedMarkdown);
      },
      // Anche gli errori di Gemini, che il server invia con HTTP 200 nel corpo,
      // arrivano qui: l'intercettore li trasforma in errori con il loro status
      error: (err) => {
        this.hideSpinner();
        if (isAuthError(err)) {
          this.dialog.open(AccessDialogComponent);
          return;
        }
        console.error('Scan conversion error:', err);
        // Rete assente o timeout: messaggio specifico
        if (err?.status === 0) return this.showSnack(errorMessageKey(err));
        // Foto rifiutata dal server ("Image 2 is not a valid image..."): si dice quale
        const reason = String(err?.error?.error ?? '');
        const rejected = err?.status === 400 ? /^Image (\d+) /.exec(reason) : null;
        if (/too large in total/i.test(reason)) this.showSnack('scanTooLargeTotal');
        else if (rejected) {
          const text = this.translator.t('scanImageRejected').replace('{n}', rejected[1]);
          this.snackBar.open(text, undefined, { duration: 4000 });
        } else this.showSnack('scanFailed');
      },
    });
  }

  /**
   * Appende del Markdown in fondo all'editor (separato da una riga vuota),
   * registrandolo nella history così da poterlo annullare con Ctrl+Z.
   */
  private appendMarkdown(markdown: string): void {
    if (!markdown) return;
    const textarea = this.markdownRef.nativeElement;
    const cleanCurrent = (textarea.value || '').replace(/\s+$/, '');
    const separator = cleanCurrent.length > 0 ? '\n\n' : '';
    const newValue = `${cleanCurrent}${separator}${markdown}`;
    const newCursorPos = newValue.length;

    this.applyTextareaUpdate(newValue, newCursorPos, newCursorPos, true);
    this.updateMarkdownErrorMessage();
  }

  /**
   * Legge il file Markdown scelto e ne aggiunge il contenuto all'editor.
   * Se il titolo è ancora vuoto, lo ricava dal nome del file.
   */
  async onMarkdownFileSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    if (!/\.(md|markdown|mdown|txt)$/i.test(file.name)) {
      console.warn('The file selected is not a Markdown file.');
      return;
    }

    try {
      // Normalizza i fine riga di Windows e rimuove l'eventuale BOM
      const content = (await file.text())
        .replace(/^﻿/, '')
        .replace(/\r\n?/g, '\n')
        .trim();
      this.appendMarkdown(content);
      this.fillTitleFromFileName(file.name);
    } catch (err) {
      console.error('Markdown file read error:', err);
    }
  }

  /**
   * Invia il documento scelto all'API e ne aggiunge il Markdown in fondo
   * all'editor. Word, LibreOffice, RTF, ePub, Excel, CSV, PowerPoint, notebook
   * Jupyter, LaTeX e Typst vengono convertiti in pochi secondi; i PDF (max 10 pagine)
   * da Gemini, che può metterci un minuto.
   */
  onDocumentFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    if (!DOCUMENT_EXTENSIONS.test(file.name)) {
      this.showSnack('documentUnsupported');
      return;
    }
    const isPdf = /\.pdf$/i.test(file.name);
    if (file.size > (isPdf ? PDF_MAX_BYTES : DOCUMENT_MAX_BYTES)) {
      this.showSnack(isPdf ? 'pdfTooLarge' : 'documentTooLarge');
      return;
    }
    // L'endpoint richiede l'accesso: meglio chiederlo prima di caricare il file
    if (!localStorage.getItem('access_token')) {
      this.dialog.open(AccessDialogComponent);
      return;
    }

    this.showSpinner(isPdf ? 'pdfConverting' : '');
    this.cnoulegAPIService.convertDocument(file).subscribe({
      next: (res) => {
        this.hideSpinner();
        const markdown = stripLocalImages(res?.response ?? '');
        if (!markdown) {
          this.showSnack('documentEmpty');
          return;
        }
        this.appendMarkdown(markdown);
        this.fillTitleFromFileName(file.name);
      },
      // Anche gli errori di Gemini sui PDF (HTTP 200 con l'errore nel corpo)
      // arrivano qui: l'intercettore li trasforma in errori con il loro status
      error: (err) => {
        this.hideSpinner();
        if (isAuthError(err)) {
          this.dialog.open(AccessDialogComponent);
          return;
        }
        console.error('Document conversion error:', err);
        this.showDocumentError(err, isPdf);
      },
    });
  }

  /**
   * 400: file rifiutato (formato, dimensione, Markdown risultante oltre 1 MB o,
   * per i PDF, troppe pagine o file che non è davvero un PDF);
   * 422: file illeggibile; 500: Gemini non è riuscito a convertire il PDF
   * (o errore del server su CSV/TSV); 502: pandoc non raggiungibile;
   * 0: rete assente o timeout
   */
  private showDocumentError(err: HttpErrorResponse, isPdf: boolean): void {
    const error: string = err?.error?.error ?? '';
    switch (err?.status) {
      case 400: {
        const pages = error.match(/PDF too long: (\d+) pages/)?.[1];
        if (pages) {
          this.snackBar.open(this.translator.t('pdfTooManyPages').replace('{n}', pages), undefined, { duration: 5000 });
        } else if (/PDF too large/.test(error)) {
          this.showSnack('pdfTooLarge');
        } else if (/Document too large/.test(error)) {
          this.showSnack('documentTooLarge');
        } else if (/Converted document too long/.test(error)) {
          this.showSnack('documentTooLong');
        } else if (/not a valid PDF/.test(error)) {
          // Estensione .pdf ma contenuto diverso (es. file rinominato)
          this.showSnack('documentConvertFailed');
        } else {
          this.showSnack('documentUnsupported');
        }
        break;
      }
      case 422:
        this.showSnack('documentConvertFailed');
        break;
      case 500:
        this.showSnack(isPdf ? 'pdfConvertFailed' : 'documentConvertFailed');
        break;
      case 0:
        this.showSnack(errorMessageKey(err));
        break;
      default:
        this.showSnack('documentServiceUnavailable');
    }
  }

  private showSnack(key: string): void {
    this.snackBar.open(this.translator.t(key), undefined, { duration: 4000 });
  }

  /** Spinner a tutto schermo, con un messaggio sotto per le attese lunghe (Gemini) */
  private showSpinner(messageKey: string): void {
    this.spinnerMessage = messageKey ? this.translator.t(messageKey) : '';
    this.spinner.show();
  }

  private hideSpinner(): void {
    this.spinner.hide();
    this.spinnerMessage = '';
  }

  /** Se il titolo è ancora vuoto, lo ricava dal nome del file importato */
  private fillTitleFromFileName(fileName: string): void {
    if (this.titleRef.nativeElement.value.trim()) return;
    const title = fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, this.titleRef.nativeElement.maxLength || 60);
    if (title) {
      this.titleRef.nativeElement.value = title;
      this.titleControl.setValue(title);
    }
  }
}

/** Documenti convertibili dall'API: Gemini per i PDF, il server per CSV e TSV, pandoc per gli altri */
const DOCUMENT_EXTENSIONS = /\.(pdf|docx|odt|rtf|epub|xlsx|csv|tsv|pptx|ipynb|tex|typ)$/i;
/** Limite dell'API per un documento */
const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
/** Limite dell'API per un PDF (inviato a Gemini in base64); le pagine le controlla il server */
const PDF_MAX_BYTES = 14 * 1024 * 1024;

/** Allegati per nota: gli stessi limiti di /api/notes */
const MAX_IMAGES = 10;
const MAX_VIDEOS = 5;
const MAX_DOCUMENTS = 5;

/**
 * Documenti che il browser mostra da sé. Esclusi HTML e SVG: aperti da un
 * indirizzo locale avrebbero l'origine del sito e potrebbero eseguire script.
 */
const INLINE_DOCUMENT_TYPES = /^(application\/pdf|text\/plain|image\/(png|jpeg|gif|webp|avif|bmp)|video\/|audio\/)/;

/**
 * Il server salva gli allegati di una nota nella stessa cartella con il loro
 * nome: due "image.jpg" (come li chiama iOS) si sovrascriverebbero.
 * I doppioni ricevono un suffisso: image.jpg, image-2.jpg, …
 */
function uniqueFileNames(groups: File[][]): File[][] {
  const used = new Set<string>();
  return groups.map((files) =>
    files.map((file) => {
      const dot = file.name.lastIndexOf('.');
      const base = dot > 0 ? file.name.slice(0, dot) : file.name;
      const extension = dot > 0 ? file.name.slice(dot) : '';
      let name = file.name;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}${extension}`;
      used.add(name.toLowerCase());
      return name === file.name ? file : new File([file], name, { type: file.type, lastModified: file.lastModified });
    }),
  );
}

/** File scelti in un input (anche più di uno), nell'ordine di selezione */
function selectedFiles(event: Event): File[] {
  return Array.from((event.target as HTMLInputElement | null)?.files ?? []);
}

/**
 * Pandoc lascia le immagini del documento come link a file interni che non
 * esistono qui (es. `![](media/image1.png)` da Word e PowerPoint, le figure di
 * \includegraphics in LaTeX, gli output grafici dei notebook): si tolgono,
 * mantenendo quelle con un indirizzo web o incorporate.
 */
function stripLocalImages(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\((?!https?:|data:)[^)]*\)(\{[^}]*\})?/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}