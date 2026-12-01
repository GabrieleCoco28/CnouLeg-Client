import {
  Component,
  ElementRef,
  ViewChild,
  ChangeDetectionStrategy,
  OnInit,
  AfterViewInit,
  OnDestroy
} from '@angular/core';
import { CnouLegAPIService, Note, User, Users } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { StaticVariables } from '../static-variables';
import { NgxSpinnerService } from 'ngx-spinner';
import { MatDialog } from '@angular/material/dialog';
import { FilterDialogComponent, FilterDialogData } from '../filter-dialog/filter-dialog.component';
import { Subject, of, EMPTY, defer } from 'rxjs';
import { debounceTime, switchMap, tap, catchError, finalize, takeUntil } from 'rxjs/operators';

interface SearchParams {
  text: string;
  rating: number;
  tags: string[];
  subject: string;
  school: string;
}

@Component({
  selector: 'app-search',
  templateUrl: './search.component.html',
  styleUrl: './search.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class SearchComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('search') searchBar!: ElementRef<HTMLInputElement>;

  public searchBarValue = '';
  public noteInfo: Note[] = [];
  public idsLoaded: string[] = [];
  public filters: FilterDialogData = { rating: 0, tags: [], school: 'all', subject: 'all' };

  private searchTrigger$ = new Subject<SearchParams>();
  private destroy$ = new Subject<void>();

  constructor(
    private cnoulegAPIService: CnouLegAPIService,
    private el: ElementRef,
    public translator: TranslatorService,
    private spinner: NgxSpinnerService,
    public dialog: MatDialog
  ) { }

  ngOnInit(): void {
    this.searchTrigger$
      .pipe(
        // Assorbe i click/invii ravvicinati entro 250ms
        debounceTime(250),
        // Annulla automaticamente le chiamate HTTP precedenti ancora in corso
        switchMap((params) =>
          defer(() => {
            this.spinner.show();
            return this.cnoulegAPIService.getArticles(
              params.text,
              params.rating,
              params.tags,
              params.subject,
              params.school
            );
          }).pipe(
            switchMap((response) => {
              this.noteInfo = response.notes ?? [];

              // Svuota l'array precedente ed elimina gli author_id duplicati
              this.idsLoaded = Array.from(
                new Set(this.noteInfo.map((v) => v.author_id).filter(Boolean))
              );

              if (this.idsLoaded.length === 0) {
                return of(null);
              }

              return this.cnoulegAPIService.getUsersById(this.idsLoaded);
            }),
            tap((usersResponse: Users | null) => {
              if (usersResponse?.users) {
                this.noteInfo.forEach((v) => {
                  v.author_name = usersResponse.users.find(
                    (v2) => v2._id === v.author_id
                  )?.username;
                });

                usersResponse.users.forEach((v: User) => {
                  const elements = (<HTMLElement>this.el.nativeElement).querySelectorAll(
                    '._' + v._id
                  );
                  elements.forEach((e) => {
                    if (v.profile_pic_url && v.profile_pic_url.trim().length > 0) {
                      e.setAttribute(
                        'style',
                        `background-image: url(${this.cnoulegAPIService.apiUrl}/profile_pics/${v.profile_pic_url})`
                      );
                    }
                  });
                });
              }

              const searchRoot = this.el.nativeElement.querySelector('.search-root');
              if (searchRoot) {
                searchRoot.style.display = 'block';
              }

              if (StaticVariables.elementID !== '') {
                setTimeout(() => {
                  this.el.nativeElement
                    .querySelector('._id' + StaticVariables.elementID)
                    ?.scrollIntoView({ block: 'center' });
                });
              }
            }),
            catchError((err) => {
              if (err.status !== 0) {
                console.error('Errore durante il caricamento delle note:', err);
              }
              return EMPTY;
            }),
            finalize(() => this.spinner.hide())
          )
        ),
        takeUntil(this.destroy$)
      )
      .subscribe();

    // Caricamento iniziale
    this.loadNotes('', 0, [], 'all', 'all');
  }

  ngAfterViewInit(): void {
    this.searchBar.nativeElement.onkeydown = (e) => {
      if (e.key === 'Enter') {
        this.setSearchValue();
        this.searchBar.nativeElement.blur();
      }
    };
  }

  saveElementID(id: string): void {
    StaticVariables.elementID = id;
  }

  openFilterDialog(): void {
    const dialogRef = this.dialog.open(FilterDialogComponent, {
      data: {
        rating: this.filters.rating,
        tags: this.filters.tags,
        subject: this.filters.subject,
        school: this.filters.school
      }
    });

    dialogRef.afterClosed().subscribe((v: FilterDialogData) => {
      if (!v) return;
      this.filters = v;
      this.noteInfo = [];
      this.loadNotes(
        this.searchBarValue,
        this.filters.rating,
        this.filters.tags,
        this.filters.subject,
        this.filters.school
      );
    });
  }

  setSearchValue(): void {
    this.searchBarValue = this.searchBar.nativeElement.value.trim();
    this.noteInfo = [];
    this.loadNotes(
      this.searchBarValue,
      this.filters.rating,
      this.filters.tags,
      this.filters.subject,
      this.filters.school
    );
  }

  loadNotes(text: string, rating: number, tags: string[], subject: string, school: string): void {
    this.searchTrigger$.next({ text, rating, tags, subject, school });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}