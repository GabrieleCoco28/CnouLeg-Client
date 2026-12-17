import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CnouLegAPIService, DEFAULT_AVATAR_URL, avatarBackground, parseNoteSort } from './cnou-leg-api.service';

const NOTE_ID = '665f1c2a9b1e8a0012345678';
const USER_ID = '665f1c2a9b1e8a0087654321';

describe('CnouLegAPIService', () => {
  let api: CnouLegAPIService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CnouLegAPIService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('nota per id', () => {
    it('un id non valido è un 404 senza chiamare il server', () => {
      let error: HttpErrorResponse | undefined;
      api.getArticleByID('non-un-id').subscribe({ error: (e) => (error = e) });
      backend.expectNone(() => true);
      expect(error?.status).toBe(404);
    });

    it('il corpo vuoto del server per una nota inesistente diventa un 404', () => {
      let error: HttpErrorResponse | undefined;
      api.getArticleByID(NOTE_ID).subscribe({ error: (e) => (error = e) });
      backend.expectOne(`${api.apiUrl}/api/notes?id=${NOTE_ID}`).flush(null);
      expect(error?.status).toBe(404);
    });
  });

  it('la ricerca codifica il testo e manda i tag come tags[]', () => {
    api.getArticles('a&b #1', 3, ['limiti'], 'math', 'all').subscribe();
    const req = backend.expectOne((r) => r.url.startsWith(`${api.apiUrl}/api/notes?`));
    expect(req.request.url).toContain('text=a%26b%20%231');
    expect(req.request.url).toContain('rating=3');
    expect(req.request.url).toContain('tags[]=limiti');
    req.flush({ notes: [] });
  });

  describe('immagine del profilo', () => {
    it('l\'indirizzo punta al server, o alla sagoma se non c\'è un\'immagine', () => {
      expect(api.profilePicUrl('abc.webp')).toBe(`${api.apiUrl}/profile_pics/abc.webp`);
      expect(api.profilePicUrl('')).toBe(DEFAULT_AVATAR_URL);
      expect(api.profilePicUrl('  ')).toBe(DEFAULT_AVATAR_URL);
      expect(api.profilePicUrl(null)).toBe(DEFAULT_AVATAR_URL);
    });

    it('sotto l\'immagine c\'è la sagoma, che si vede se la prima non si carica', () => {
      expect(avatarBackground('https://x/profile_pics/a.webp')).toBe(`url("https://x/profile_pics/a.webp"), url("${DEFAULT_AVATAR_URL}")`);
      expect(avatarBackground(DEFAULT_AVATAR_URL)).toBe(`url("${DEFAULT_AVATAR_URL}")`);
      expect(avatarBackground(undefined)).toBe(`url("${DEFAULT_AVATAR_URL}")`);
    });

    it('il salvataggio del profilo restituisce il nome della nuova immagine', () => {
      let saved: { status: number; profile_pic_url: string } | undefined;
      api.updateUser(null, 'mario', '', '2000-01-01', 'student', '', '', '', false).subscribe((res) => (saved = res));
      const req = backend.expectOne(`${api.apiUrl}/api/user`);
      expect(req.request.method).toBe('PUT');
      req.flush({ status: 200, profile_pic_url: 'nuova.webp' });
      expect(saved?.profile_pic_url).toBe('nuova.webp');
    });
  });

  describe('ordinamento', () => {
    it('l\'ordine predefinito non va nell\'URL', () => {
      api.getArticles('', 0, [], 'all', 'all').subscribe();
      const req = backend.expectOne((r) => r.url.startsWith(`${api.apiUrl}/api/notes?`));
      expect(req.request.url).not.toContain('sort=');
      req.flush({ notes: [] });
    });

    it('la ricerca manda l\'ordine scelto', () => {
      api.getArticles('', 0, [], 'all', 'all', 'rating').subscribe();
      const req = backend.expectOne((r) => r.url.startsWith(`${api.apiUrl}/api/notes?`));
      expect(req.request.url).toContain('&sort=rating');
      req.flush({ notes: [] });
    });

    it('anche le note di un autore si possono ordinare', () => {
      api.getArticlesByUserId(USER_ID, 'title').subscribe();
      backend.expectOne(`${api.apiUrl}/api/notes?user_id=${USER_ID}&sort=title`).flush({ notes: [] });
      api.getArticlesByUserId(USER_ID).subscribe();
      backend.expectOne(`${api.apiUrl}/api/notes?user_id=${USER_ID}`).flush({ notes: [] });
    });

    it('un ordine mancante o inventato nell\'URL diventa quello predefinito', () => {
      expect(parseNoteSort('popular')).toBe('popular');
      expect(parseNoteSort('worst')).toBe('worst');
      expect(parseNoteSort(null)).toBe('recent');
      expect(parseNoteSort('')).toBe('recent');
      expect(parseNoteSort('RATING')).toBe('recent');
      expect(parseNoteSort('random')).toBe('recent');
    });
  });

  describe('moderazione', () => {
    it('blocco a giorni', () => {
      api.banUser(USER_ID, 'spam', 7).subscribe();
      const req = backend.expectOne(`${api.apiUrl}/api/admin/users/ban`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ user_id: USER_ID, reason: 'spam', days: 7 });
      req.flush({ status: 200 });
    });

    it('blocco definitivo con la password', () => {
      api.banUserPermanently(USER_ID, 'spam', 'segreta').subscribe();
      const req = backend.expectOne(`${api.apiUrl}/api/admin/users/ban`);
      expect(req.request.body).toEqual({ user_id: USER_ID, reason: 'spam', permanent: true, password: 'segreta' });
      req.flush({ status: 200 });
    });

    it('coda delle segnalazioni filtrata per tipo', () => {
      api.getReportQueue(2, 'comment').subscribe();
      backend
        .expectOne(`${api.apiUrl}/api/admin/reports?page=2&target_type=comment`)
        .flush({ status: 200, items: [], total: 0, page: 2, page_size: 20 });
    });

    it('segnalazione di un contenuto', () => {
      api.report('note', NOTE_ID, 'spam', '').subscribe();
      const req = backend.expectOne(`${api.apiUrl}/api/reports`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ target_type: 'note', target_id: NOTE_ID, reason: 'spam', details: '' });
      req.flush({ status: 201 });
    });
  });
});
