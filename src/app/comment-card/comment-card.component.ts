import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ViewChild,
  ChangeDetectionStrategy,
  inject,
} from '@angular/core';
import {
  CnouLegAPIService,
  Comment,
  User,
  Users,
} from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { MatDialog } from '@angular/material/dialog';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { isAuthError } from '../api-error.interceptor';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';

@Component({
    selector: 'app-comment-card',
    templateUrl: './comment-card.component.html',
    styleUrl: './comment-card.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CommentCardComponent implements OnInit {
  @Input() data!: Comment;
  /** Autore della nota: può eliminare anche i commenti degli altri */
  @Input() noteAuthorId?: string;
  /** Commento principale eliminato (con le sue risposte): la nota lo toglie dalla lista */
  @Output() deleted = new EventEmitter<string>();
  private snackBar = inject(MatSnackBar);
  /** Utente collegato (dal token), per decidere quali azioni mostrare */
  private currentUserId?: string;
  /** Eliminazioni in corso, per non mandare due volte la stessa richiesta */
  private deleting = new Set<string>();
  @ViewChild("likeLabel") likeLabel!: ElementRef<HTMLElement>;
  public subcommentsIdsLoaded: string[] = [];
  public subcommentsInfo: Comment[] = [{} as Comment];
  panelOpenStateAnswer = false;
  panelOpenState = false;

  constructor(
    private cnoulegAPIService: CnouLegAPIService,
    private el: ElementRef,
    public translator: TranslatorService,
    private ref: ChangeDetectorRef,
    public dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.currentUserId = this.cnoulegAPIService.getUserIdFromJWT();
    this.loadComment();
    this.loadSubComments();
  }

  ngAfterViewInit() {
    this.auth();
  }

  loadComment() {
    this.cnoulegAPIService
      .getUsersById([this.data.user_id])
      .subscribe((response: Users) => {
        response.users.map((v: User) => {
          this.data.author_name = v.username;
          const elements = (<HTMLElement>(
            this.el.nativeElement
          )).querySelectorAll('._' + v._id);
          elements.forEach((e) => {
            if(v.profile_pic_url !== "") {
              e.setAttribute(
                'style',
                `background-image: url(${this.cnoulegAPIService.apiUrl}/profile_pics/${v.profile_pic_url})`
              );
            }
          });
        });
      });
  }

  loadSubComments() {
    this.cnoulegAPIService.getComments(this.data._id, 'comment').subscribe({
      next: (response) => {
        this.subcommentsInfo = response.comments;
        // Autori delle risposte appena caricate, senza duplicati
        this.subcommentsIdsLoaded = Array.from(
          new Set(this.subcommentsInfo.map((v) => v.user_id).filter(Boolean))
        );
        if (this.subcommentsIdsLoaded.length === 0) return;
        this.cnoulegAPIService
          .getUsersById(this.subcommentsIdsLoaded)
          .subscribe((response: Users) => {
            this.subcommentsInfo.map((v) => {
              v.author_name = response.users.find(
                (v2) => v2._id === v.user_id
              )?.username;
            });
            response.users.map((v: User) => {
              const elements = (<HTMLElement>(
                this.el.nativeElement
              )).querySelectorAll('._' + v._id);
              elements.forEach((e) => {
                if(v.profile_pic_url !== "") {
                  e.setAttribute(
                    'style',
                    `background-image: url(${this.cnoulegAPIService.apiUrl}/profile_pics/${v.profile_pic_url})`
                  );
                }
              });
            });
          });
      },
      error: (e) => {
        console.log(e);
      },
    });
  }
  toggleAnswerPanel(e: Event) {
    e.preventDefault();
    if (localStorage.getItem('access_token') === null) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    this.panelOpenStateAnswer = !this.panelOpenStateAnswer;
  }
  answer(e: Event) {
    e.preventDefault();
    if (localStorage.getItem('access_token') === null) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    const input = this.el.nativeElement.querySelector(
      '.answer'
    ) as HTMLInputElement;
    if (input.value.trim().length > 0) {
      this.cnoulegAPIService
        .addComment(input.value.trim(), null, this.data._id)
        .subscribe({
          // Il testo resta nel campo per riprovare; il messaggio è dell'intercettore
          error: (err) => {
            if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
          },
          next: (res) => {
            this.subcommentsInfo.push({
              _id: res.insertedId,
              text: input.value.trim(),
              // L'autore è l'utente del token: niente richiesta in più
              user_id: this.cnoulegAPIService.getUserIdFromJWT(),
              post_id: null,
              parent_id: this.data._id,
              likes: 0,
              date: res.uploadDate,
              has_children: false,
            });
            input.value = '';
            this.panelOpenStateAnswer = !this.panelOpenStateAnswer;
            this.panelOpenState = true;
            this.loadSubComments();
            this.ref.detectChanges();
          },
        });
    }
  }

  /** Elimina: chi ha scritto il commento o l'autore della nota (lo stesso controllo del server) */
  canDelete(comment: Comment): boolean {
    const user = this.currentUserId;
    return !!user && !!comment?._id && (comment.user_id === user || this.noteAuthorId === user);
  }

  /** Segnala: i commenti degli altri, anche senza aver fatto l'accesso */
  canReport(comment: Comment): boolean {
    return !!comment?._id && comment.user_id !== this.currentUserId;
  }

  confirmDelete(comment: Comment, isReply: boolean): void {
    const withReplies = !isReply && this.subcommentsInfo.some((reply) => reply._id);
    ConfirmDialogComponent.ask(this.dialog, {
      message: this.translator.t(withReplies ? 'deleteCommentWithRepliesConfirm' : 'deleteCommentConfirm'),
      confirm: this.translator.t('delete'),
      destructive: true,
    }).subscribe((confirmed) => {
      if (confirmed) this.deleteComment(comment, isReply);
    });
  }

  private deleteComment(comment: Comment, isReply: boolean): void {
    if (this.deleting.has(comment._id)) return;
    this.deleting.add(comment._id);
    const remove = () => {
      if (isReply) this.subcommentsInfo = this.subcommentsInfo.filter((reply) => reply._id !== comment._id);
      else this.deleted.emit(comment._id);
    };
    this.cnoulegAPIService.deleteComment(comment._id).subscribe({
      next: () => {
        this.deleting.delete(comment._id);
        remove();
        this.snackBar.open(this.translator.t('commentDeleted'), undefined, { duration: 3000 });
      },
      error: (err) => {
        this.deleting.delete(comment._id);
        // Già eliminato (es. dall'autore della nota in un'altra scheda): sparisce e basta
        if (err instanceof HttpErrorResponse && err.status === 404) remove();
        // Gli altri messaggi sono dell'intercettore
        else if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
      },
    });
  }

  /** Da implementare: per ora solo un avviso */
  report(): void {
    if (!localStorage.getItem('access_token')) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    this.snackBar.open(this.translator.t('reportComingSoon'), undefined, { duration: 3000 });
  }

  auth() {
    if (localStorage.getItem('access_token')) {
      this.cnoulegAPIService.auth().subscribe({
        next: (v) => {
          this.cnoulegAPIService.getUserByJwt().subscribe((v) => {
            if (!v.users[0]?.profile_pic_url) {
              (
                this.el.nativeElement.querySelector(
                  '.subcomment_avatar'
                ) as HTMLElement
              ).style.backgroundImage = `url(../../assets/default.svg)`;
            } else
              (
                this.el.nativeElement.querySelector(
                  '.subcomment_avatar'
                ) as HTMLElement
              ).style.backgroundImage = `url(${this.cnoulegAPIService.apiUrl}/profile_pics/${v.users[0].profile_pic_url})`;
          });
        },
        error: (v) => {
          (
            this.el.nativeElement.querySelector(
              '.subcomment_avatar'
            ) as HTMLElement
          ).style.backgroundImage = `url(../../assets/default.svg)`;
        },
      });
    } else {
      (
        this.el.nativeElement.querySelector('.subcomment_avatar') as HTMLElement
      ).style.backgroundImage = `url(../../assets/default.svg)`;
    }
  }

  setCommentLike(value: number) {
    if (!localStorage.getItem('access_token')) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    if(this.data.user_like) {
      this.cnoulegAPIService.setLike(this.data._id, (value === this.data.user_like ? 0 : value)).subscribe({
        next: () => {
          if(value === this.data.user_like)
            this.data.likes = this.data.likes - Math.sign(this.data.user_like);
          else
            this.data.likes = this.data.likes - Math.sign(this.data.user_like as number) + Math.sign(value);
          this.data.user_like = Math.sign((value === this.data.user_like ? 0 : value));
        },
        // Il like resta com'era; il messaggio è dell'intercettore
        error: (err) => {
          if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
        }
      })
    } else {
      this.cnoulegAPIService.setLike(this.data._id, value).subscribe({
        next: () => {
          this.data.likes = this.data.likes + Math.sign(value);
          this.data.user_like = Math.sign(value);
        },
        // Il like resta com'era; il messaggio è dell'intercettore
        error: (err) => {
          if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
        }
      })
    }
  }

  setSubcommentLike(value: number, index: number) {
    if (!localStorage.getItem('access_token')) {
      this.dialog.open(AccessDialogComponent);
      return;
    }
    if(this.subcommentsInfo[index].user_like) {
      this.cnoulegAPIService.setLike(this.subcommentsInfo[index]._id, (value === this.subcommentsInfo[index].user_like ? 0 : value)).subscribe({
        next: () => {
          if(value === this.subcommentsInfo[index].user_like)
            this.subcommentsInfo[index].likes = this.subcommentsInfo[index].likes - Math.sign(this.subcommentsInfo[index].user_like as number);
          else
            this.subcommentsInfo[index].likes = this.subcommentsInfo[index].likes - Math.sign(this.subcommentsInfo[index].user_like as number) + Math.sign(value);
          this.subcommentsInfo[index].user_like = Math.sign((value === this.subcommentsInfo[index].user_like ? 0 : value));
        },
        // Il like resta com'era; il messaggio è dell'intercettore
        error: (err) => {
          if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
        }
      })
    } else {
      this.cnoulegAPIService.setLike(this.subcommentsInfo[index]._id, value).subscribe({
        next: () => {
          this.subcommentsInfo[index].likes = this.subcommentsInfo[index].likes + Math.sign(value);
          this.subcommentsInfo[index].user_like = Math.sign(value);
        },
        // Il like resta com'era; il messaggio è dell'intercettore
        error: (err) => {
          if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
        }
      })
    }
  }
}
