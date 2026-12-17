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
import { CnouLegAPIService, DEFAULT_NOTE_SORT, avatarBackground, Note, NoteSort, User, Users, parseNoteSort } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { StaticVariables } from '../static-variables';
import { NgxSpinnerService } from 'ngx-spinner';
import { MatDialog } from '@angular/material/dialog';
import { FilterDialogComponent, FilterDialogData } from '../filter-dialog/filter-dialog.component';
import { NoteCardChipFilter } from '../note-card/note-card.component';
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
  /** Ordine scelto (?sort=): non è un filtro, cambia solo l'ordine dei risultati */
  sort: NoteSort;
}

/** Un filtro attivo mostrato come chip sotto la barra di ricerca */
export interface ActiveFilterChip {
  key: string;
  kind: 'rating' | 'subject' | 'school' | 'tag';
  value: string;
  label: string;
  icon?: string;
}

interface SearchRequest extends SearchParams {
  // true se la ricerca è partita dalla digitazione: niente spinner né scroll
  silent: boolean;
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
  public sort: NoteSort = DEFAULT_NOTE_SORT;

  /** Numero di filtri attivi: valutazione, materia, scuola + un filtro per ogni tag */
  get activeFiltersCount(): number {
    const { rating, tags, subject, school } = this.filters;
    return (
      (rating > 0 ? 1 : 0) +
      (subject && subject !== 'all' ? 1 : 0) +
      (school && school !== 'all' ? 1 : 0) +
      (tags?.length ?? 0)
    );
  }

  /** Filtri attivi come chip (voto, materia, livello, poi i tag), ognuno con la sua x */
  get activeFilterChips(): ActiveFilterChip[] {
    const { rating, tags, subject, school } = this.filters;
    const chips: ActiveFilterChip[] = [];
    if (rating > 0) {
      chips.push({ key: 'rating', kind: 'rating', value: String(rating), icon: 'star',
        label: this.translator.t(rating === 1 ? 'ratingAtLeastOne' : 'ratingAtLeast').replace('{n}', String(rating)) });
    }
    if (subject && subject !== 'all') {
      chips.push({ key: 'subject', kind: 'subject', value: subject,
        icon: this.translator.getSubjectIcon(subject) ?? 'description', label: this.translator.translateSubject(subject) });
    }
    if (school && school !== 'all') {
      chips.push({ key: 'school', kind: 'school', value: school, icon: 'school', label: this.translator.translateClass(school) });
    }
    for (const tag of tags ?? []) {
      chips.push({ key: 'tag:' + tag, kind: 'tag', value: tag, icon: 'sell', label: tag });
    }
    return chips;
  }

  // Opzionale: se hai una lista fissa di valori ammessi, inseriscili qui
  // per ignorare eventuali valori inventati nell'URL (lascia vuoto per accettare qualsiasi stringa)
  private readonly allowedSubjects: string[] = [];
  private readonly allowedSchools: string[] = [];

  private searchTrigger$ = new Subject<SearchRequest>();
  private typing$ = new Subject<string>();
  private destroy$ = new Subject<void>();
  // Impostato dalla digitazione e consumato al successivo cambio di URL
  private typingSearch = false;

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
            if (!params.silent) {
              this.spinner.show();
            }
            return this.cnoulegAPIService.getArticles(
              params.text,
              params.rating,
              params.tags,
              params.subject,
              params.school,
              params.sort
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
                  const author = usersResponse.users.find((v2) => v2._id === v.author_id);
                  v.author_name = author?.username;
                  v.author_staff_role = author?.staff_role;
                });

                usersResponse.users.forEach((v: User) => {
                  const elements = (<HTMLElement>this.el.nativeElement).querySelectorAll(
                    '._' + v._id
                  );
                  elements.forEach((e) => {
                    if (v.profile_pic_url && v.profile_pic_url.trim().length > 0) {
                      e.setAttribute(
                        'style',
                        `background-image: ${avatarBackground(this.cnoulegAPIService.profilePicUrl(v.profile_pic_url))}`
                      );
                    }
                  });
                });
              }

              const searchRoot = this.el.nativeElement.querySelector('.search-root');
              if (searchRoot) {
                searchRoot.style.display = 'block';
              }

              if (!params.silent && StaticVariables.elementID !== '') {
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

    // Ricerca durante la digitazione: aggiorna ?q= dopo una breve pausa
    this.typing$
      .pipe(
        map((value) => value.trim()),
        debounceTime(300),
        distinctUntilChanged(),
        takeUntil(this.destroy$)
      )
      .subscribe((text) => {
        if (text === this.searchBarValue) return;
        this.typingSearch = true;
        this.updateQueryParam(text, true);
      });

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
        this.sort = params.sort;

        // Sincronizza l'input HTML se la view è già inizializzata (es. navigazione Indietro/Avanti).
        // Non lo sovrascrive se corrisponde già, per non perdere gli spazi mentre si scrive.
        const input = this.searchBar?.nativeElement;
        if (input && input.value.trim() !== this.searchBarValue) {
          input.value = this.searchBarValue;
        }

        const silent = this.typingSearch;
        this.typingSearch = false;
        this.loadNotes(
          params.text,
          params.rating,
          params.tags,
          params.subject,
          params.school,
          params.sort,
          silent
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

    // --- SORT (se manca o non è valido, l'ordine predefinito) ---
    const sort = parseNoteSort(paramMap.get('sort'));

    return { text, rating, tags, subject, school, sort };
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

  /**
   * Click su materia/scuola/tag di una card: diventa l'unico filtro attivo
   * (sostituisce gli altri, il testo cercato resta) e si torna in cima.
   */
  filterByChip(filter: NoteCardChipFilter): void {
    // Dopo la nuova ricerca non va ripristinato lo scroll sull'ultima nota aperta
    StaticVariables.elementID = '';
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        rating: null,
        tags: filter.type === 'tag' ? filter.value : null,
        subject: filter.type === 'subject' ? filter.value : null,
        school: filter.type === 'school' ? filter.value : null,
      },
      queryParamsHandling: 'merge',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /**
   * Nuovo ordine: solo nell'URL (il predefinito non si scrive), poi queryParamMap
   * rilancia la ricerca. Filtri e testo restano; si torna in cima.
   */
  setSort(sort: NoteSort): void {
    StaticVariables.elementID = '';
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sort: sort === DEFAULT_NOTE_SORT ? null : sort },
      queryParamsHandling: 'merge',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** x su un chip: toglie solo quel filtro dall'URL (testo e ordine restano) */
  removeFilter(chip: ActiveFilterChip): void {
    const queryParams: Record<string, string | null> = {};
    if (chip.kind === 'tag') {
      const tags = this.filters.tags.filter((tag) => tag !== chip.value);
      queryParams['tags'] = tags.length > 0 ? tags.join(',') : null;
    } else {
      queryParams[chip.kind] = null;
    }
    this.navigateFilters(queryParams);
  }

  /** Toglie tutti i filtri insieme */
  clearFilters(): void {
    this.navigateFilters({ rating: null, tags: null, subject: null, school: null });
  }

  private navigateFilters(queryParams: Record<string, string | null>): void {
    StaticVariables.elementID = '';
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }

  onSearchInput(value: string): void {
    this.typing$.next(value);
  }

  setSearchValue(): void {
    this.updateQueryParam(this.searchBar.nativeElement.value.trim(), false);
  }

  // Aggiorna solo il parametro 'q' nell'URL; queryParamMap attiverà poi la ricerca.
  // Durante la digitazione sostituisce la voce della cronologia invece di aggiungerne una per tasto.
  private updateQueryParam(text: string, replaceUrl: boolean): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: text || null
      },
      queryParamsHandling: 'merge',
      replaceUrl
    });
  }

  loadNotes(
    text: string,
    rating: number,
    tags: string[],
    subject: string,
    school: string,
    sort: NoteSort = DEFAULT_NOTE_SORT,
    silent = false
  ): void {
    this.searchTrigger$.next({ text, rating, tags, subject, school, sort, silent });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}