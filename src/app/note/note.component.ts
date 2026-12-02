import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { CopyButtonComponent } from '../copy-button/copy-button.component';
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
  standalone: false
})
export class NoteComponent implements OnInit {
  @ViewChild('markdown') markdownElement!: ElementRef<HTMLElement>;
  readonly copyComponent = CopyButtonComponent;
  public noteInfo: Note = {} as Note;
  public mermaidOptions: MermaidAPI.MermaidConfig = {
    theme: 'dark',
  };

  public readyCalls = 0;

  public imagesPath: string[] = [];

  public videosPath: string[] = [];

  public documentsPath: string[] = [];

  public comments: Comment[] = [];

  public rating = 0;

  public parameters: any;

  constructor(
    public cnoulegAPIService: CnouLegAPIService,
    public route: ActivatedRoute,
    private router: Router,
    private el: ElementRef,
    public translator: TranslatorService,
    private spinner: NgxSpinnerService,
    private ref: ChangeDetectorRef,
    public dialog: MatDialog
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
              }
            })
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
  ngOnInit(): void { }

  openImageSlider(i: number) {
    StaticVariables.lastContent = 'imagesList';
  }

  openVideoSlider(i: number) {
    StaticVariables.lastContent = 'videosList';
  }

  ngAfterViewInit() {
    this.spinner.show();
    this.auth();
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

    return content
      .replace(
        /(```[\s\S]*?```)|(^|\n)([ \t]*>[ \t]*)(?:([^\n$]*?)[ \t]*)?\$\$([\s\S]+?)\$\$(?:[ \t]*([^\n]*))?/g,
        (match, codeBlock, lineBreak, quotePrefix, textBefore, mathBlock, textAfter) => {
          if (codeBlock) return codeBlock;

          const cleanMath = mathBlock
            .split('\n')
            .map((line: string) => line.replace(/^[ \t]*>[ \t]?/, ''))
            .join('\n')
            .replace(/\\\\/g, ' ')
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
      .replace(
        /(```[\s\S]*?```)|\$\$([\s\S]+?)\$\$/g,
        (match, codeBlock, mathBlock) => {
          if (codeBlock || /\n[ \t]*>/.test(mathBlock)) return match;
          const cleanMath = mathBlock.replace(/\\\\/g, ' ').trim();
          return `\n\n$$\n${cleanMath}\n$$\n\n`;
        }
      );
  }

  @ViewChild('markdownContainer', { read: ElementRef }) markdownContainer?: ElementRef;
  renderKatex(): void {
    this.load();
    setTimeout(() => {
      if (typeof renderMathInElement === 'function' && this.markdownContainer?.nativeElement) {
        renderMathInElement(this.markdownContainer.nativeElement, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
            { left: '\\[', right: '\\]', display: true }
          ],
          throwOnError: false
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
        this.cnoulegAPIService.setRating(this.noteInfo._id, this.rating).subscribe((v) => {
          this.noteInfo.avg_rating = v.rating;
          this.noteInfo.no_of_ratings = v.numberOfRatings;
          this.setFilledStars(this.rating);
        });
      },
      error: () => {
        this.dialog.open(AccessDialogComponent);
      }
    })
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
