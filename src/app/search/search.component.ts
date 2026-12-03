import {
  Component,
  ElementRef,
  ViewChild,
  ChangeDetectionStrategy,
  OnInit,
  AfterViewInit,
  OnDestroy
} from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { CnouLegAPIService, Note, User, Users } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { StaticVariables } from '../static-variables';
import { NgxSpinnerService } from 'ngx-spinner';
import { MatDialog } from '@angular/material/dialog';
import { FilterDialogComponent, FilterDialogData } from '../filter-dialog/filter-dialog.component';
import { Subject, of, EMPTY, defer } from 'rxjs';
import {
  debounceTime,
  switchMap,
  tap,
  catchError,
  finalize,
  takeUntil,
  map,
  distinctUntilChanged
} from 'rxjs/operators';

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

  // Opzionale: se hai una lista fissa di valori ammessi, inseriscili qui
  // per ignorare eventuali valori inventati nell'URL (lascia vuoto per accettare qualsiasi stringa)
  private readonly allowedSubjects: string[] = [];
  private readonly allowedSchools: string[] = [];

  private searchTrigger$ = new Subject<SearchParams>();
  private destroy$ = new Subject<void>();

  constructor(
    private cnoulegAPIService: CnouLegAPIService,
    private el: ElementRef,
    public translator: TranslatorService,
    private spinner: NgxSpinnerService,
    public dialog: MatDialog,
    private route: ActivatedRoute,
    private router: Router
  ) { }

  ngOnInit(): void {
    // 1. Pipeline di ricerca HTTP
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

    // 2. Ascolta l'URL (caricamento iniziale, chiusura dialog filtri, tasti Avanti/Indietro)
    this.route.queryParamMap
      .pipe(
        map((paramMap) => this.parseParamsFromUrl(paramMap)),
        distinctUntilChanged((prev, curr) => JSON.stringify(prev) === JSON.stringify(curr)),
        takeUntil(this.destroy$)
      )
      .subscribe((params) => {
        this.searchBarValue = params.text;
        this.filters = {
          rating: params.rating,
          tags: params.tags,
          subject: params.subject,
          school: params.school
        };

        // Sincronizza l'input HTML se la view è già inizializzata (es. navigazione Indietro/Avanti)
        if (this.searchBar?.nativeElement) {
          this.searchBar.nativeElement.value = this.searchBarValue;
        }

        this.noteInfo = [];
        this.loadNotes(
          params.text,
          params.rating,
          params.tags,
          params.subject,
          params.school
        );
      });
  }

  ngAfterViewInit(): void {
    // Imposta nell'input HTML l'eventuale testo arrivato dall'URL al primo caricamento
    this.searchBar.nativeElement.value = this.searchBarValue;

    this.searchBar.nativeElement.onkeydown = (e) => {
      if (e.key === 'Enter') {
        this.setSearchValue();
        this.searchBar.nativeElement.blur();
      }
    };
  }

  private parseParamsFromUrl(paramMap: ParamMap): SearchParams {
    // --- TESTO RICERCA (?q=...) ---
    const text = (paramMap.get('q') ?? '').trim();

    // --- RATING (ignora se assente, non numerico o fuori dal range 1-5) ---
    let rating = 0;
    if (paramMap.has('rating')) {
      const parsedRating = Number(paramMap.get('rating'));
      if (!Number.isNaN(parsedRating) && parsedRating >= 1 && parsedRating <= 5) {
        rating = Math.floor(parsedRating);
      }
    }

    // --- TAGS (supporta ?tags=a,b e ?tags=a&tags=b, max 5 elementi) ---
    let tags: string[] = [];
    if (paramMap.has('tags')) {
      const rawTags = paramMap
        .getAll('tags')
        .flatMap((entry) => entry.split(','))
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);

      tags = Array.from(new Set(rawTags)).slice(0, 5);
    }

    // --- SUBJECT ---
    let subject = 'all';
    const urlSubject = paramMap.get('subject')?.trim();
    if (urlSubject) {
      const isValidSubject =
        this.allowedSubjects.length === 0 || this.allowedSubjects.includes(urlSubject);
      if (isValidSubject) {
        subject = urlSubject;
      }
    }

    // --- SCHOOL ---
    let school = 'all';
    const urlSchool = paramMap.get('school')?.trim();
    if (urlSchool) {
      const isValidSchool =
        this.allowedSchools.length === 0 || this.allowedSchools.includes(urlSchool);
      if (isValidSchool) {
        school = urlSchool;
      }
    }

    return { text, rating, tags, subject, school };
  }

  saveElementID(id: string): void {
    StaticVariables.elementID = id;
  }

  openFilterDialog(): void {
    // Clona l'array tags per evitare modifiche accidentali se l'utente preme Annulla
    this.dialog.open(FilterDialogComponent, {
      data: {
        rating: this.filters.rating,
        tags: [...this.filters.tags],
        subject: this.filters.subject,
        school: this.filters.school
      }
    });
  }

  setSearchValue(): void {
    const text = this.searchBar.nativeElement.value.trim();

    // Aggiorna solo il parametro 'q' nell'URL; queryParamMap attiverà poi la ricerca
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: text || null
      },
      queryParamsHandling: 'merge'
    });
  }

  loadNotes(text: string, rating: number, tags: string[], subject: string, school: string): void {
    this.searchTrigger$.next({ text, rating, tags, subject, school });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}