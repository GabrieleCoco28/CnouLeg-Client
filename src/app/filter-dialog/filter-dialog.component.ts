import { Component, Inject, inject, ChangeDetectionStrategy, Optional } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SearchComponent } from '../search/search.component';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslatorService } from '../translator.service';
import { MatChipEditedEvent, MatChipInputEvent } from '@angular/material/chips';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ENTER, COMMA, TAB } from '@angular/cdk/keycodes';

export interface FilterDialogData {
  rating: number;
  tags: string[];
  subject: string;
  school: string;
}

@Component({
  selector: 'app-filter-dialog',
  templateUrl: './filter-dialog.component.html',
  styleUrl: './filter-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class FilterDialogComponent {
  public tags: string[] = [];
  public announcer = inject(LiveAnnouncer);
  readonly separatorKeysCodes = [ENTER, COMMA, TAB] as const;
  public addOnBlur = true;
  public schoolValue = 'all';
  public subjectValue = 'all';

  private router = inject(Router);
  private route = inject(ActivatedRoute);

  // Opzionale: se hai una lista fissa di valori ammessi, inseriscili qui
  // per ignorare eventuali valori inventati nell'URL (lascia vuoto per accettare qualsiasi stringa)
  private readonly allowedSubjects: string[] = [];
  private readonly allowedSchools: string[] = [];

  constructor(
    public dialogRef: MatDialogRef<SearchComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: FilterDialogData,
    public translator: TranslatorService
  ) {
    // 1. Inizializza partendo dall'URL (con fallback sicuro ai default)
    this.data = this.initFiltersFromUrl(data);

    this.tags = this.data.tags;
    this.subjectValue = this.data.subject;
    this.schoolValue = this.data.school;

    // 2. Aggiorna l'URL solo quando il dialog viene confermato (non su Annulla/ESC)
    this.dialogRef.beforeClosed().subscribe((result: FilterDialogData | undefined) => {
      if (result) {
        this.syncFiltersToUrl(result);
      }
    });
  }

  private initFiltersFromUrl(fallbackData?: Partial<FilterDialogData>): FilterDialogData {
    const params = this.route.snapshot.queryParamMap;

    // Valori di partenza (default o eventuali dati passati al dialog)
    const filters: FilterDialogData = {
      rating: fallbackData?.rating ?? 0,
      tags: [...(fallbackData?.tags ?? [])],
      subject: fallbackData?.subject || 'all',
      school: fallbackData?.school || 'all'
    };

    // --- RATING (ignora se assente, non numerico o fuori dal range 1-5) ---
    if (params.has('rating')) {
      const parsedRating = Number(params.get('rating'));
      if (!Number.isNaN(parsedRating) && parsedRating >= 1 && parsedRating <= 5) {
        filters.rating = Math.floor(parsedRating);
      }
    }

    // --- TAGS (supporta ?tags=a,b e ?tags=a&tags=b, max 5 elementi) ---
    if (params.has('tags')) {
      const rawTags = params
        .getAll('tags')
        .flatMap(entry => entry.split(','))
        .map(tag => tag.trim())
        .filter(tag => tag.length > 0);

      // Rimuove duplicati e rispetta il limite massimo di 5 tag
      filters.tags = Array.from(new Set(rawTags)).slice(0, 5);
    }

    // --- SUBJECT (ignora se vuoto o non presente tra i valori ammessi) ---
    const urlSubject = params.get('subject')?.trim();
    if (urlSubject) {
      const isValidSubject =
        this.allowedSubjects.length === 0 || this.allowedSubjects.includes(urlSubject);
      if (isValidSubject) {
        filters.subject = urlSubject;
      }
    }

    // --- SCHOOL (ignora se vuoto o non presente tra i valori ammessi) ---
    const urlSchool = params.get('school')?.trim();
    if (urlSchool) {
      const isValidSchool =
        this.allowedSchools.length === 0 || this.allowedSchools.includes(urlSchool);
      if (isValidSchool) {
        filters.school = urlSchool;
      }
    }

    return filters;
  }

  private syncFiltersToUrl(filters: FilterDialogData): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        // Impostare null rimuove i parametri di default mantenendo l'URL pulito
        rating: filters.rating > 0 ? filters.rating : null,
        tags: filters.tags.length > 0 ? filters.tags.join(',') : null,
        subject: filters.subject && filters.subject !== 'all' ? filters.subject : null,
        school: filters.school && filters.school !== 'all' ? filters.school : null
      },
      queryParamsHandling: 'merge' // Preserva altri query params (es. ?q=testo o paginazione)
    });
  }

  onNoClick(): void {
    this.dialogRef.close();
  }

  public add(event: MatChipInputEvent): void {
    if (this.tags.length >= 5) return;
    const value = (event.value || '').trim();
    if (value && !this.tags.includes(value)) {
      this.tags.push(value);
    }
    event.chipInput!.clear();
    this.data.tags = this.tags;
  }

  public remove(tag: string): void {
    const index = this.tags.indexOf(tag);

    if (index >= 0) {
      this.tags.splice(index, 1);
      this.announcer.announce(`${this.translator.t('tagRemoved')}: ${tag}`);
    }
    this.data.tags = this.tags;
  }

  public edit(tag: string, event: MatChipEditedEvent): void {
    const value = event.value.trim();
    if (!value) {
      this.remove(tag);
      return;
    }
    const index = this.tags.indexOf(tag);
    if (index >= 0) {
      this.tags[index] = value;
    }
    this.data.tags = this.tags;
  }

  public setRatingFilter(value: number): void {
    if (this.data.rating === value) {
      this.data.rating = 0;
    } else {
      this.data.rating = value;
    }
  }

  public resetFilters(): void {
    this.setRatingFilter(0);
    this.tags = [];
    this.data.tags = [];
    this.setSubject('all');
    this.setSchool('all');
  }

  public keys(object: Object): string[] {
    return Object.keys(object);
  }

  setSchool(school: string): void {
    this.schoolValue = school;
    this.data.school = school;
  }

  setSubject(subject: string): void {
    this.subjectValue = subject;
    this.data.subject = subject;
  }
}