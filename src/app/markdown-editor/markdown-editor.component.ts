import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { TranslatorService } from '../translator.service';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { COMMA, ENTER, TAB } from '@angular/cdk/keycodes';
import { MatChipEditedEvent, MatChipInputEvent } from '@angular/material/chips';
import { MermaidAPI } from 'ngx-markdown';
import { CopyButtonComponent } from '../copy-button/copy-button.component';
import { observeMermaidPies } from '../mermaid-pie-layout';
import { MarkdownLinkDialogComponent } from '../markdown-link-dialog/markdown-link-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { validateImage } from 'image-validator';
import { CnouLegAPIService } from '../cnou-leg-api.service';
import { ActivatedRoute, Router } from '@angular/router';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { FormControl, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { NgxSpinnerService } from 'ngx-spinner';

declare const renderMathInElement: any;

interface EditorSnapshot {
  value: string;
  start: number;
  end: number;
}

export interface ScannedDocumentResult {
  file: File;
  dataUrl: string;
  source: 'camera' | 'upload';
}

@Component({
  selector: 'app-markdown-editor',
  templateUrl: './markdown-editor.component.html',
  styleUrl: './markdown-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class MarkdownEditorComponent implements AfterViewInit, OnDestroy {
  @ViewChild('titleRef') titleRef!: ElementRef<HTMLInputElement>;
  @ViewChild('descriptionRef') descriptionRef!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('markdownRef') markdownRef!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('markdownContainer', { read: ElementRef })
  markdownContainer?: ElementRef;

  scannedDocumentFile: File | null = null;
  scannedDocumentSource: 'camera' | 'upload' | null = null;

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

  public languages = [
    'c',
    'cpp',
    'csharp',
    'css',
    'java',
    'javascript',
    'json',
    'markup',
    'typescript',
    'python',
    'bash',
    'dart',
    'go',
    'kotlin',
    'regex',
    'sql',
    'swift',
  ].sort();

  public announcer = inject(LiveAnnouncer);

  public mermaidOptions: MermaidAPI.MermaidConfig = {
    theme: 'dark',
    securityLevel: 'strict',
    themeVariables: {
      darkMode: true,
      background: 'transparent',
      primaryColor: '#262629',
      primaryTextColor: '#e4e4e7',
      primaryBorderColor: '#7f6df2',
      lineColor: '#8e8e98',
      secondaryColor: '#1f1f23',
      tertiaryColor: '#2c2c31',
      mainBkg: '#262629',
      nodeBorder: '#52525b',
      clusterBkg: 'rgba(255, 255, 255, 0.025)',
      clusterBorder: '#3f3f46',
      titleColor: '#f4f4f5',
      edgeLabelBackground: '#1c1c1f',

      /* Sequence Diagram */
      actorBkg: '#262629',
      actorBorder: '#52525b',
      actorTextColor: '#f4f4f5',
      actorLineColor: '#52525b',
      signalColor: '#a1a1aa',
      signalTextColor: '#e4e4e7',
      labelBoxBkgColor: '#262629',
      labelBoxBorderColor: '#52525b',
      labelTextColor: '#e4e4e7',
      loopTextColor: '#a1a1aa',
      noteBkgColor: '#2e2618',
      noteBorderColor: '#b45309',
      noteTextColor: '#fde68a',
      activationBkgColor: 'rgba(127, 109, 242, 0.22)',
      activationBorderColor: '#7f6df2',

      /* Git Graph */
      git0: '#7f6df2',
      git1: '#38bdf8',
      git2: '#10b981',
      git3: '#f59e0b',
      git4: '#f43f5e',
      git5: '#a78bfa',
      git6: '#2dd4bf',
      git7: '#fb923c',
      gitBranchLabel0: '#f4f4f5',
      gitBranchLabel1: '#f4f4f5',
      gitBranchLabel2: '#f4f4f5',
      gitBranchLabel3: '#f4f4f5',
      gitBranchLabel4: '#f4f4f5',
      gitBranchLabel5: '#f4f4f5',
      gitBranchLabel6: '#f4f4f5',
      gitBranchLabel7: '#f4f4f5',
      commitLabelColor: '#e4e4e7',
      commitLabelBackground: '#262629',
      tagLabelColor: '#fde68a',
      tagLabelBackground: '#2e2618',
      tagLabelBorder: '#b45309',

      /* Pie Chart (palette categoriale validata per daltonismo su sfondo scuro) */
      pie1: '#338ced',
      pie2: '#e76624',
      pie3: '#00a888',
      pie4: '#d28e05',
      pie5: '#e24d8b',
      pie6: '#0aac23',
      pie7: '#9887ef',
      pie8: '#eb6263',
      pie9: '#a1a1aa',
      pie10: '#71717a',
      pie11: '#d4d4d8',
      pie12: '#52525b',
      pieOpacity: '1',
      pieStrokeColor: '#1c1c1f',
      pieStrokeWidth: '2px',
      pieOuterStrokeWidth: '0px',
      pieTitleTextSize: '18px',
      pieTitleTextColor: '#f4f4f5',
      pieSectionTextSize: '13px',
      pieSectionTextColor: '#ffffff',
      pieLegendTextSize: '14px',
      pieLegendTextColor: '#e4e4e7',

      /* Mindmap & Timeline */
      cScale0: '#2e294e',
      cScale1: '#1e3246',
      cScale2: '#1b3832',
      cScale3: '#3d2e18',
      cScale4: '#3f1f2b',
      cScale5: '#2b2645',
      cScale6: '#1a3638',
      cScale7: '#3a271a',
      cScaleLabel0: '#f4f4f5',
      cScaleLabel1: '#f4f4f5',
      cScaleLabel2: '#f4f4f5',
      cScaleLabel3: '#f4f4f5',
      cScaleLabel4: '#f4f4f5',
      cScaleLabel5: '#f4f4f5',
      cScaleLabel6: '#f4f4f5',
      cScaleLabel7: '#f4f4f5',
    },
    flowchart: {
      curve: 'basis',
      padding: 15,
      htmlLabels: true,
      useMaxWidth: true,
    },
    sequence: {
      diagramMarginX: 25,
      diagramMarginY: 20,
      bottomMarginAdj: 20,
      actorMargin: 50,
      messageMargin: 36,
      mirrorActors: true,
      useMaxWidth: false,
    },
    gantt: {
      // Larghezza logica fissa: su schermi stretti il diagramma scorre
      // orizzontalmente invece di essere schiacciato
      useWidth: 860,
      useMaxWidth: true,
      barHeight: 24,
      barGap: 6,
      fontSize: 12,
      sectionFontSize: 12,
      leftPadding: 90,
    },
  };

  public loadedImages: any[] = [];
  public loadedVideos: File[] = [];
  public loadedDocuments: File[] = [];

  public parameters: any;

  private stopPieObserver?: () => void;

  constructor(
    public translator: TranslatorService,
    public linkDialog: MatDialog,
    public cnoulegAPIService: CnouLegAPIService,
    public router: Router,
    public dialog: MatDialog,
    private spinner: NgxSpinnerService,
    public route: ActivatedRoute,
    private elementRef: ElementRef<HTMLElement>,
  ) {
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
            next: (note) => {
              this.cnoulegAPIService.auth().subscribe((v) => {
                if (note.author_id === v.id) {
                  this.titleRef.nativeElement.value = note.title;
                  this.titleControl.setValue(note.title);
                  this.subjectValue = note.subject;
                  this.schoolValue = note.class;
                  this.descriptionRef.nativeElement.value = note.description;
                  this.descriptionControl.setValue(note.description);
                  this.markdownRef.nativeElement.value = note.markdown;
                  this.markdownControl.setValue(note.markdown);
                  this.history = [{ value: note.markdown, start: 0, end: 0 }];
                  this.historyIndex = 0;
                  for (let i = 0; i < note.tags.length; i++) {
                    this.tags.push(note.tags[i]);
                  }
                  setTimeout(() => {
                    this.autoResizeDescription();
                    this.autoResizeTextarea(
                      this.markdownRef?.nativeElement,
                      false
                    );
                  });
                } else {
                  router.navigateByUrl('/editor');
                }
              });
            },
          });
        }
      });
    });
  }

  renderXyLineDots(): void {
    requestAnimationFrame(() => {
      const host = this.elementRef.nativeElement;
      const lineGroups = host.querySelectorAll(
        'svg[aria-roledescription="xychart"] g[class^="line-plot-"]'
      );

      lineGroups.forEach((group) => {
        if (group.querySelector('.xy-line-dot')) return;

        const path = group.querySelector('path');
        const d = path?.getAttribute('d');
        if (!d) return;

        const stroke = path?.getAttribute('stroke') || '#10b981';
        const coords = [...d.matchAll(/[ML]\s*([\d.+-]+)[,\s]+([\d.+-]+)/g)];

        coords.forEach(([, cx, cy]) => {
          const circle = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'circle'
          );
          circle.setAttribute('cx', cx);
          circle.setAttribute('cy', cy);
          circle.setAttribute('r', '4');
          circle.setAttribute('class', 'xy-line-dot');
          circle.style.stroke = stroke;
          group.appendChild(circle);
        });
      });
    });
  }

  ngAfterViewInit(): void {
    this.stopPieObserver = observeMermaidPies(this.elementRef.nativeElement);
    this.autoResizeDescription();
    const textarea = this.markdownRef?.nativeElement;
    if (textarea) {
      this.autoResizeTextarea(textarea, false);
    }
  }

  ngOnDestroy(): void {
    this.stopPieObserver?.();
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
      this.announcer.announce(`Removed ${tag}`);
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
    this.renderXyLineDots();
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

    if (event.key === 'Tab') {
      event.preventDefault();
      const textarea = this.markdownRef.nativeElement;
      const { start, end } = this.getSelectionRange();
      const val = textarea.value;
      const newVal = val.substring(0, start) + '  ' + val.substring(end);
      this.applyTextareaUpdate(newVal, start + 2, start + 2);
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

      // 1. Task list (- [ ] voce, anche dentro >)
      const taskMatch = contentInLine.match(
        /^([ \t]*)([-*+])\s+\[[ xX]\]\s+(.*)$/
      );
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
      const bulletMatch = contentInLine.match(/^([ \t]*)([-*+])\s+(.*)$/);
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
      const orderedMatch = contentInLine.match(/^([ \t]*)(\d+)([.)])\s+(.*)$/);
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

      // 4. Citazione / Callout (> testo)
      if (quoteMatch) {
        event.preventDefault();
        if (!contentInLine.trim() && !afterCursorInLine.trim()) {
          const leadingIndent = rawQuotePrefix.match(/^[ \t]*/)?.[0] ?? '';
          const newValue =
            value.substring(0, lineStart) +
            leadingIndent +
            value.substring(lineEnd);
          const cursor = lineStart + leadingIndent.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        } else {
          const insertion = `\n${quotePrefix}`;
          const newValue =
            value.substring(0, start) + insertion + value.substring(start);
          const cursor = start + insertion.length;
          this.applyTextareaUpdate(newValue, cursor, cursor);
        }
      }
    }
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
    const templates: Record<string, string> = {
      flowchart:
        'flowchart TD\n    A[Start] --> B{Condition}\n    B -->|Yes| C[Action 1]\n    B -->|No| D[Action 2]',
      sequence:
        'sequenceDiagram\n    Alice->>Bob: Request\n    Bob-->>Alice: Response',
      class:
        'classDiagram\n    class Entity {\n        +String id\n        +execute()\n    }',
      mindmap:
        'mindmap\n  root((Argomento))\n    Concetto 1\n      Dettaglio A\n    Concetto 2',
      gantt:
        'gantt\n    title Pianificazione Progetto\n    dateFormat YYYY-MM-DD\n    section Fase 1\n    Attività 1 :a1, 2026-01-01, 7d\n    Attività 2 :after a1, 5d',
      pie:
        'pie title Distribuzione\n    "Categoria A" : 45\n    "Categoria B" : 30\n    "Categoria C" : 25',
      xychart:
        'xychart-beta\n    title "Andamento"\n    x-axis [Gen, Feb, Mar, Apr, Mag]\n    y-axis "Valore" 0 --> 100\n    bar [30, 55, 45, 75, 90]\n    line [25, 50, 48, 70, 88]',
    };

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
      templates[type] ||
      templates['flowchart'];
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
      data: { text: selectedText || this.text, link: this.link },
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

  onChangeImage(event: Event) {
    if (event.target !== null) {
      const file = (event.target as HTMLInputElement).files![0];
      validateImage(file).then((isvalid) => {
        if (!isvalid) return;
        this.loadedImages.push({
          file,
          link: URL.createObjectURL(file),
        });
      });
    }
  }

  deleteImage(index: number) {
    this.loadedImages.splice(index, 1);
  }

  onChangeVideo(event: Event) {
    if (event.target !== null) {
      this.loadedVideos.push((event.target as HTMLInputElement).files![0]);
    }
  }

  deleteVideo(index: number) {
    this.loadedVideos.splice(index, 1);
  }

  onChangeDocument(event: Event) {
    if (event.target !== null) {
      this.loadedDocuments.push((event.target as HTMLInputElement).files![0]);
    }
  }

  deleteDocument(index: number) {
    this.loadedDocuments.splice(index, 1);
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
            .subscribe(() => {
              this.spinner.hide();
              this.router.navigateByUrl('/note/' + this.parameters['id']);
            });
        },
        error: () => {
          this.dialog.open(AccessDialogComponent);
        },
      });
    } else {
      this.cnoulegAPIService.auth().subscribe({
        next: () => {
          const images = [];
          for (let i = 0; i < this.loadedImages.length; i++) {
            images.push(this.loadedImages[i].file);
          }
          this.cnoulegAPIService
            .uploadNote(
              images,
              this.loadedVideos,
              this.loadedDocuments,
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
                this.router.navigateByUrl('/note/' + res.id);
              },
              error: (e) => {
                console.error(e);
              },
            });
        },
        error: () => {
          this.dialog.open(AccessDialogComponent);
        },
      });
    }
  }

  updateTitleErrorMessage() {
    if (this.titleControl.hasError('required')) {
      this.titleErrorMessage =
        this.translator.labels.titleEmptyError[this.translator.getLanguage()];
    } else {
      this.titleErrorMessage = '';
    }
  }

  updateDescriptionErrorMessage() {
    if (this.descriptionControl.hasError('required')) {
      this.descriptionErrorMessage =
        this.translator.labels.descriptionEmptyError[
        this.translator.getLanguage()
        ];
    } else {
      this.descriptionErrorMessage = '';
    }
  }

  updateMarkdownErrorMessage() {
    if (this.markdownControl.hasError('required')) {
      this.markdownErrorMessage =
        this.translator.labels.markdownEmptyError[
        this.translator.getLanguage()
        ];
    } else if (this.markdownControl.hasError('notEnough')) {
      this.markdownErrorMessage =
        this.translator.labels.markdownMinCharsError[
        this.translator.getLanguage()
        ];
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

  formatMarkdown(content: string | null | undefined): string {
    if (!content) return '';

    const normalized = content.replace(/\r\n?/g, '\n');

    const calloutMeta: Record<string, { icon: string; label: string }> = {
      NOTE: { icon: 'info', label: 'Note' },
      ABSTRACT: { icon: 'article', label: 'Abstract' },
      SUMMARY: { icon: 'article', label: 'Summary' },
      TLDR: { icon: 'article', label: 'TL;DR' },
      INFO: { icon: 'info', label: 'Info' },
      TODO: { icon: 'check_circle', label: 'Todo' },
      TIP: { icon: 'lightbulb', label: 'Tip' },
      HINT: { icon: 'lightbulb', label: 'Hint' },
      SUCCESS: { icon: 'check_circle', label: 'Success' },
      CHECK: { icon: 'check_circle', label: 'Check' },
      DONE: { icon: 'check_circle', label: 'Done' },
      QUESTION: { icon: 'help', label: 'Question' },
      HELP: { icon: 'help', label: 'Help' },
      FAQ: { icon: 'help', label: 'FAQ' },
      IMPORTANT: { icon: 'priority_high', label: 'Important' },
      WARNING: { icon: 'warning', label: 'Warning' },
      CAUTION: { icon: 'warning', label: 'Caution' },
      ATTENTION: { icon: 'warning', label: 'Attention' },
      FAILURE: { icon: 'close', label: 'Failure' },
      FAIL: { icon: 'close', label: 'Fail' },
      MISSING: { icon: 'close', label: 'Missing' },
      DANGER: { icon: 'error', label: 'Danger' },
      ERROR: { icon: 'error', label: 'Error' },
      BUG: { icon: 'bug_report', label: 'Bug' },
      EXAMPLE: { icon: 'school', label: 'Example' },
      QUOTE: { icon: 'format_quote', label: 'Quote' },
      CITE: { icon: 'format_quote', label: 'Cite' },
    };

    const calloutHeaderRegex = /^[ \t]*>[ \t]*\[!([A-Z0-9_-]+)\][ \t]*(.*)$/i;

    const withCalloutsAndMath = normalized
      // 1. Mantiene unito il callout anche se tra due paragrafi c'è una riga vuota senza '>'
      .replace(
        /(^[ \t]*>[ \t]*\[![A-Z0-9_-]+\][^\n]*(?:\n[ \t]*>[^\n]*)*)\n[ \t]*\n(?=[ \t]*>(?![ \t]*\[![A-Z0-9_-]+\]))/gim,
        '$1\n>\n'
      )
      // 2. Formatta i blocchi $$...$$ interni a citazioni/callout preservando il LaTeX grezzo (incluse matrici con \\)
      .replace(
        /(```[\s\S]*?```)|(^|\n)([ \t]*>[ \t]*)(?:([^\n$]*?)[ \t]*)?\$\$([\s\S]+?)\$\$(?:[ \t]*([^\n]*))?/g,
        (
          match,
          codeBlock,
          lineBreak,
          quotePrefix,
          textBefore,
          mathBlock,
          textAfter
        ) => {
          if (codeBlock) return codeBlock;

          const cleanMath = mathBlock
            .split('\n')
            .map((line: string) => line.replace(/^[ \t]*>[ \t]?/, ''))
            .join('\n')
            .trim();

          const quotedMathLines = cleanMath
            .split('\n')
            .map((line: string) => `${quotePrefix}${line}`)
            .join('\n');

          const before = textBefore?.trim()
            ? `${lineBreak}${quotePrefix}${textBefore.trim()}\n${quotePrefix}\n`
            : `${lineBreak}${quotePrefix}\n`;

          const after = textAfter?.trim()
            ? `\n${quotePrefix}\n${quotePrefix}${textAfter.trim()}`
            : `\n${quotePrefix}`;

          return `${before}${quotePrefix}$$\n${quotedMathLines}\n${quotePrefix}$$${after}`;
        }
      )
      // 3. Converte l'intestazione [!TYPE] usando classi CSS
      .replace(
        /(```[\s\S]*?```)|((?:^[ \t]*>[^\n]*(?:\n|$))+)/gm,
        (match, codeBlock, quoteBlock) => {
          if (codeBlock) return codeBlock;

          const rawLines = quoteBlock.replace(/\n$/, '').split('\n');
          if (!calloutHeaderRegex.test(rawLines[0])) return match;

          const sections: string[][] = [];
          for (const line of rawLines) {
            if (calloutHeaderRegex.test(line)) {
              sections.push([line]);
            } else if (sections.length > 0) {
              sections[sections.length - 1].push(line);
            }
          }

          return (
            sections
              .map((sectionLines) => {
                const headerMatch = sectionLines[0].match(calloutHeaderRegex)!;
                const type = headerMatch[1].toUpperCase();
                const fallbackLabel =
                  type.charAt(0) + type.slice(1).toLowerCase();
                const meta = calloutMeta[type] ?? {
                  icon: 'info',
                  label: fallbackLabel,
                };
                const title = headerMatch[2].trim() || meta.label;
                const bodyLines = sectionLines.slice(1);

                const headerLine =
                  `> <span class="md-callout-header md-callout-${type.toLowerCase()}">` +
                  `<span class="material-symbols-rounded md-callout-icon">${meta.icon}</span>` +
                  `<span>${title}</span>` +
                  `</span>`;

                if (bodyLines.length === 0) {
                  return headerLine;
                }

                return `${headerLine}\n>\n${bodyLines.join('\n')}`;
              })
              .join('\n\n') + '\n'
          );
        }
      )
      // 4. Isola i blocchi $$...$$ fuori dalle citazioni mantenendo il LaTeX grezzo
      .replace(
        /(```[\s\S]*?```)|\$\$([\s\S]+?)\$\$/g,
        (match, codeBlock, mathBlock) => {
          if (codeBlock || /\n[ \t]*>/.test(mathBlock)) return match;
          const cleanMath = mathBlock.trim();
          return `\n\n$$\n${cleanMath}\n$$\n\n`;
        }
      )
      // 5. Converte ==testo== in <mark>testo</mark> ignorando codice e formule matematiche
      .replace(
        /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$)|==([^\s=](?:[^=\n]*?[^\s=])?)==/g,
        (match, protectedBlock, highlightedText) => {
          if (protectedBlock) return protectedBlock;
          if (highlightedText !== undefined) {
            return `<mark>${highlightedText}</mark>`;
          }
          return match;
        }
      );

    // 6. Preserva i singoli ritorni a capo nel testo semplice (fuori da codice, math, tabelle, liste)
    const lines = withCalloutsAndMath.split('\n');
    let inCodeFence = false;
    let inDisplayMath = false;

    const isBlockStart = (text: string): boolean =>
      /^(?:#{1,6}(?:\s|$)|(?:[-*_]\s*){3,}$|(?:[-*+]|\d+[.)])\s+|```|~~~|\$\$|\|)/.test(
        text
      );

    return lines
      .map((line, idx) => {
        const stripped = line.replace(/^[ \t]*(?:>[ \t]*)*/, '').trim();

        if (/^(?:```|~~~)/.test(stripped)) {
          inCodeFence = !inCodeFence;
          return line;
        }

        if (!inCodeFence && stripped === '$$') {
          inDisplayMath = !inDisplayMath;
          return line;
        }

        if (inCodeFence || inDisplayMath || idx === lines.length - 1) {
          return line;
        }

        const nextLine = lines[idx + 1];
        const nextStripped = nextLine
          .replace(/^[ \t]*(?:>[ \t]*)*/, '')
          .trim();

        if (
          stripped === '' ||
          nextStripped === '' ||
          line.endsWith('  ') ||
          isBlockStart(stripped) ||
          isBlockStart(nextStripped) ||
          /\|[ \t]*$/.test(stripped)
        ) {
          return line;
        }

        const currIsQuote = /^[ \t]*>/.test(line);
        const nextIsQuote = /^[ \t]*>/.test(nextLine);
        if (currIsQuote !== nextIsQuote) {
          return line;
        }

        return `${line}  `;
      })
      .join('\n');
  }

  renderKatex(): void {
    this.renderXyLineDots();
    setTimeout(() => {
      if (
        typeof renderMathInElement === 'function' &&
        this.markdownContainer?.nativeElement
      ) {
        renderMathInElement(this.markdownContainer.nativeElement, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
            { left: '\\[', right: '\\]', display: true },
          ],
          throwOnError: false,
        });
      }
    });
  }

  /**
 * Recupera il file scattato o caricato e ne salva solo il riferimento
 * per la successiva chiamata API.
 */
  onDocumentScanned(event: Event, source: 'camera' | 'upload'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    // Validazione base del tipo file
    if (!file.type.startsWith('image/')) {
      console.warn('The file selected is not a valid image.');
      return;
    }

    // Salvataggio esclusivo del riferimento
    this.scannedDocumentFile = file;
    this.scannedDocumentSource = source;

    // Avvia la richiesta API
    this.convertDocumentToMarkdown(file);
  }

  /**
   * Invia il file binario via multipart/form-data all'API.
   */
  private convertDocumentToMarkdown(file: File): void {
    this.spinner.show();
    this.cnoulegAPIService.gemini(file).subscribe({
      next: (res: any) => {
        const scannedMarkdown = (res?.responce ?? res?.response ?? '').trim();

        if (scannedMarkdown) {
          const textarea = this.markdownRef.nativeElement;
          const cleanCurrent = (textarea.value || '').replace(/\s+$/, '');
          const separator = cleanCurrent.length > 0 ? '\n\n' : '';
          const newValue = `${cleanCurrent}${separator}${scannedMarkdown}`;
          const newCursorPos = newValue.length;

          // Appende il testo, aggiorna la history (undo/redo) e mette in focus la textarea
          this.applyTextareaUpdate(newValue, newCursorPos, newCursorPos, true);
          this.updateMarkdownErrorMessage();
        }

        this.clearScannedDocument();
        this.spinner.hide();
      },
      error: (err) => {
        console.error('Document conversion error:', err);
        this.clearScannedDocument();
        this.spinner.hide();
      },
    });
  }

  /**
   * Resetta il riferimento al documento salvato.
   */
  clearScannedDocument(): void {
    this.scannedDocumentFile = null;
    this.scannedDocumentSource = null;
  }
}