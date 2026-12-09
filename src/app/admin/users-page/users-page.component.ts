import { Component, ChangeDetectionStrategy, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { AdminUser, CnouLegAPIService } from '../../cnou-leg-api.service';
import { TranslatorService } from '../../translator.service';
import { AdminPanelService } from '../admin-panel.service';

type UserFilter = 'all' | 'staff' | 'banned';
const FILTERS: UserFilter[] = ['all', 'staff', 'banned'];

/** Ricerca degli utenti. Testo, filtro e pagina stanno nell'indirizzo (?q=&filter=&page=) */
@Component({
  selector: 'app-users-page',
  templateUrl: './users-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class UsersPageComponent implements OnInit {
  private readonly api = inject(CnouLegAPIService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly translator = inject(TranslatorService);
  readonly panel = inject(AdminPanelService);

  readonly filters = FILTERS;
  q = '';
  filter: UserFilter = 'all';
  page = 1;
  pageSize = 20;
  total = 0;
  users: AdminUser[] = [];
  loading = true;

  private readonly typed = new Subject<string>();
  private request?: Subscription;

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.q = params.get('q') ?? '';
      const filter = params.get('filter') as UserFilter | null;
      this.filter = filter && FILTERS.includes(filter) ? filter : 'all';
      this.page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
      this.load();
    });
    // Ricerca mentre si scrive, senza una richiesta per tasto
    this.typed.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => this.navigate({ q: q.trim() || undefined, page: undefined }));
  }

  load(): void {
    this.loading = true;
    // Solo l'ultima ricerca conta
    this.request?.unsubscribe();
    this.request = this.api.searchUsers(this.q.trim(), this.filter, this.page).subscribe({
      next: (result) => {
        this.loading = false;
        this.users = result.items;
        this.total = result.total;
        this.pageSize = result.page_size;
      },
      error: (err) => {
        this.loading = false;
        this.panel.readError(err);
      },
    });
  }

  onSearch(value: string): void {
    this.typed.next(value);
  }

  setFilter(filter: UserFilter): void {
    this.navigate({ filter: filter === 'all' ? undefined : filter, page: undefined });
  }

  goTo(page: number): void {
    this.navigate({ page: page > 1 ? page : undefined });
  }

  open(user: AdminUser): void {
    this.router.navigate(['/admin/users', user.id]);
  }

  private navigate(queryParams: Record<string, string | number | undefined>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }
}
