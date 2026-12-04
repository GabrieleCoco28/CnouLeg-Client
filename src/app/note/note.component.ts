import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CopyButtonComponent } from '../copy-button/copy-button.component';
import { observeMermaidPies } from '../mermaid-pie-layout';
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

declare const renderMathInElement: any;

@Component({
  selector: 'app-note',
  templateUrl: './note.component.html',
  styleUrls: [
    './note.component.scss',
    '../../../node_modules/keen-slider/keen-slider.min.css',
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class NoteComponent implements OnInit, OnDestroy {
  @ViewChild('markdownContainer', { read: ElementRef })
  markdownContainer?: ElementRef;

  readonly copyComponent = CopyButtonComponent;
  public noteInfo: Note = {} as Note;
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

  public readyCalls = 0;

  public imagesPath: string[] = [];

  public videosPath: string[] = [];

  public documentsPath: string[] = [];

  public comments: Comment[] = [];

  public rating = 0;

  public parameters: any;

  private stopPieObserver?: () => void;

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
                this.noteInfo.author_name = response.users[0].username;
                if (response.users[0].profile_pic_url.trim().length > 0) {
                  (<HTMLElement>el.nativeElement)
                    .querySelector('.user-subtitle-avatar')
                    ?.setAttribute(
                      'style',
                      `background-image: url(${cnoulegAPIService.apiUrl}/profile_pics/${response.users[0].profile_pic_url})`
                    );
                }
              });
            el.nativeElement.addEventListener('keydown', (e: KeyboardEvent) => {
              if (e.key === 'Escape') {
                history.back();
              }
            });

            cnoulegAPIService.getRating(this.noteInfo._id).subscribe({
              next: (v) => {
                if (v) {
                  this.rating = v.rating;
                  this.setFilledStars();
                } else {
                  this.rating = 0;
                  this.setFilledStars();
                }
              },
              error: () => {
                this.rating = 0;
                this.setFilledStars();
              },
            });
          },
          error: (e) => {
            this.router.navigateByUrl('/noteNotFound');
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
            error: (e) => {
              console.log(e);
            },
          });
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

  ngOnInit(): void {
    // console.log('gemini requested');
    // this.cnoulegAPIService.testGeminiCall().subscribe({
    //   next: (v: any) => {
    //     console.log(v.response);
    //   }
    // })
  }

  openImageSlider(i: number) {
    StaticVariables.lastContent = 'imagesList';
  }

  openVideoSlider(i: number) {
    StaticVariables.lastContent = 'videosList';
  }

  ngAfterViewInit() {
    this.stopPieObserver = observeMermaidPies(this.elementRef.nativeElement);
    this.spinner.show();
    this.auth();
  }

  ngOnDestroy(): void {
    this.stopPieObserver?.();
  }

  load() {
    this.readyCalls++;
    if (this.readyCalls >= 2) {
      this.el.nativeElement.querySelector('.noteElementRoot').style.display =
        'block';
      this.spinner.hide();
      if (
        StaticVariables.lastContent != '' &&
        this.el.nativeElement.querySelector('.' + StaticVariables.lastContent)
      ) {
        this.el.nativeElement
          .querySelector('.' + StaticVariables.lastContent)
          .scrollIntoView({ block: 'center' });
        StaticVariables.lastContent = '';
      } else {
        window.scrollTo(0, 0);
      }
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
    this.load();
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
        .subscribe((res) => {
          this.cnoulegAPIService.getUserByJwt().subscribe((v) => {
            this.comments.unshift({
              _id: res.insertedId,
              text: input.value.trim(),
              user_id: v.users[0]._id,
              post_id: this.noteInfo._id,
              parent_id: null,
              likes: 0,
              date: res.uploadDate,
              has_children: false,
            });
            input.value = '';
            this.ref.detectChanges();
          });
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
    this.cnoulegAPIService.auth().subscribe({
      next: () => {
        this.rating = n === this.rating ? 0 : n;
        this.cnoulegAPIService
          .setRating(this.noteInfo._id, this.rating)
          .subscribe((v) => {
            this.noteInfo.avg_rating = v.rating;
            this.noteInfo.no_of_ratings = v.numberOfRatings;
            this.setFilledStars(this.rating);
          });
      },
      error: () => {
        this.dialog.open(AccessDialogComponent);
      },
    });
  }

  auth() {
    if (localStorage.getItem('access_token')) {
      this.cnoulegAPIService.auth().subscribe({
        next: (v) => {
          this.cnoulegAPIService.getUserByJwt().subscribe((v) => {
            if (v.users[0].profile_pic_url === '') {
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