import { HttpClient, HttpContext, HttpErrorResponse, HttpEventType, HttpRequest, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject, filter, map, of, switchMap, tap, throwError } from 'rxjs';
import { AI_TIMEOUT_MS, HANDLED_ERRORS, REQUEST_TIMEOUT, UPLOAD_TIMEOUT_MS } from './api-error.interceptor';

/** Sagoma mostrata quando l'utente non ha un'immagine del profilo */
export const DEFAULT_AVATAR_URL = 'assets/default.svg';

/**
 * Valore di background-image per un avatar: sotto l'immagine c'è quella
 * predefinita, che si vede se la prima non si carica (es. 404 su una foto
 * cambiata dopo che la pagina era già aperta).
 */
export function avatarBackground(url: string | null | undefined): string {
  return url && url !== DEFAULT_AVATAR_URL
    ? `url("${url}"), url("${DEFAULT_AVATAR_URL}")`
    : `url("${DEFAULT_AVATAR_URL}")`;
}

export interface Note {
  _id: string,
  title: string, 
  author_id: string,
  subject: string,
  class: string,
  tags: Array<string>,
  description: string,
  data_upload: string,
  data_last_modified: string,
  avg_rating: number,
  no_of_ratings: number,
  markdown: string,
  contents: Array<Content>,
  author_name?: string,
  /** Ruolo da staff dell'autore, preso dal suo profilo (vedi User.staff_role) */
  author_staff_role?: StaffRole
}

/** Ordine delle note in GET /api/notes; senza parametro il server usa 'recent' */
export type NoteSort = 'recent' | 'oldest' | 'rating' | 'worst' | 'popular' | 'title';
export const NOTE_SORTS: NoteSort[] = ['recent', 'oldest', 'rating', 'worst', 'popular', 'title'];
export const DEFAULT_NOTE_SORT: NoteSort = 'recent';

/** Valore di ?sort= dall'URL: se manca o non è valido, l'ordine predefinito */
export function parseNoteSort(value: string | null | undefined): NoteSort {
  return NOTE_SORTS.includes(value as NoteSort) ? (value as NoteSort) : DEFAULT_NOTE_SORT;
}

/** "&sort=..." da aggiungere alla query; niente per l'ordine predefinito */
function sortParam(sort: NoteSort): string {
  return sort === DEFAULT_NOTE_SORT ? '' : '&sort=' + sort;
}

export interface Notes {
  notes: Array<Note>
}

export interface Comment {
  _id: string,
  text: string,
  user_id: string,
  post_id: string | null,
  parent_id: string | null,
  likes: number,
  date: string,
  has_children: boolean,
  user_like?: number
  author_name?: string,
}

export interface Comments {
  comments: Array<Comment>
}

export interface Content {
  type: string,
  path: string
}

/** Risposta della modifica di una nota: la lista completa e aggiornata degli allegati */
export interface AttachmentsResponse {
  status: number;
  contents: Content[];
}

/** Allegati cambiati nella modifica di una nota: file nuovi e path da eliminare */
export interface AttachmentChanges {
  images: File[];
  videos: File[];
  documents: File[];
  removed: string[];
}

/** Avanzamento dell'invio di un form, da 0 a 1 */
export type UploadProgress = (fraction: number) => void;

export interface User {
  _id: string,
  username: string,
  birthdate: string,
  gender: string,
  role: string,
  school: string,
  bio: string,
  subject: string,
  profile_pic_url: string,
  /** Ruolo da staff, per l'etichetta accanto al nome (assente se il server non lo indica) */
  staff_role?: StaffRole
}

export interface Users {
  users: Array<User>
}

export interface RegistrationData {
  username: string,
  birthdate: string,
  gender: string,
  email: string,
  password: string,
  role: string,
  school: string,
  bio: string,
  subject: string
}

export interface Rating {
  _id: string,
  note_id: string,
  user_id: string,
  rating: number
}

export interface JWT {
  token: string
}

export const MY_FORMATS = {
  parse: {
    dateInput: 'LL',
  },
  display: {
    dateInput: 'YYYY-MM-DD',
    monthYearLabel: 'YYYY',
    dateA11yLabel: 'LL',
    monthYearA11yLabel: 'YYYY',
  },
};

export interface geminiResponse {
  status: number,
  response: string
}

type RefersTo = 'note' | 'comment';

// -----------------------------------------------------------------------------
// Segnalazioni e moderazione
// -----------------------------------------------------------------------------

/** Ruolo nello staff (il ruolo "scolastico" dell'utente è User.role) */
export type StaffRole = 'user' | 'moderator' | 'admin';
export type ReportTarget = 'note' | 'comment' | 'user';
export type ReportReason = 'spam' | 'offensive' | 'inappropriate' | 'copyright' | 'misinformation' | 'other';
export const REPORT_REASONS: ReportReason[] = ['spam', 'offensive', 'inappropriate', 'copyright', 'misinformation', 'other'];

/** Blocco in corso: until è null se il blocco è definitivo */
export interface Ban { until: string | null; permanent: boolean; reason: string; }

/** Pagina di una lista del pannello: 20 elementi, page parte da 1 */
export interface Page<T> { status: number; items: T[]; total: number; page: number; page_size: number; }

/** Sessione: id dell'utente e ruolo nello staff */
export interface Session { id: string; role: StaffRole; }

/** Segnalazioni aperte su uno stesso contenuto */
export interface ReportGroup {
  target_type: ReportTarget; target_id: string;
  target_author_id: string; target_author_username: string | null;
  target_author_role: StaffRole; target_author_ban: Ban | null;
  /** Attiva "Ignora": l'amministratore può ignorare qualsiasi segnalazione */
  can_dismiss: boolean;
  /** Attiva "Elimina": gerarchia e, per un account, ruolo di amministratore */
  can_delete: boolean;
  /** Copia del contenuto al momento della segnalazione */
  snapshot: Record<string, any>;
  count: number; reasons: Record<ReportReason, number>;
  first_reported_at: string; last_reported_at: string;
  reports: { reason: ReportReason; details: string; created_at: string }[];
}

export interface AdminUser {
  id: string; username: string; profile_pic_url: string; school: string; subject: string;
  staff_role: StaffRole; ban: Ban | null; notes: number; comments: number;
  open_reports: number; can_moderate: boolean;
}

export interface AdminStats {
  users: number; notes: number; comments: number;
  open_reports: number; reported_contents: number;
  moderators: number; admins: number; banned: number;
}

export type ModerationAction =
  | 'note_deleted' | 'comment_deleted' | 'user_deleted'
  | 'reports_dismissed' | 'user_banned' | 'user_unbanned' | 'role_changed';

/** Azione del registro della moderazione */
export interface ModerationLogEntry {
  _id: string;
  actor_id: string; actor_role: StaffRole; actor_username: string | null;
  action: ModerationAction;
  target_type: ReportTarget; target_id: string;
  target_author_id: string; target_author_username?: string | null;
  reason: string;
  details: Record<string, any> | null;
  snapshot: Record<string, any> | null;
  created_at: string;
}

/** Scheda di un utente nel pannello */
export interface AdminUserDetail {
  user: {
    id: string; username: string; bio: string; school: string; subject: string; profile_pic_url: string;
    role: string; staff_role: StaffRole; ban: Ban | null; account_exists: boolean; can_moderate: boolean;
  };
  notes: { id: string; title: string; data_upload: string; data_last_modified: string; avg_rating: number; no_of_ratings: number }[];
  comments: { id: string; text: string; date: string; likes: number; parent_id: string | null; note_id: string | null }[];
  open_reports: Partial<Record<ReportTarget, number>>;
  history: ModerationLogEntry[];
}

/** Massimo di giorni di un blocco temporaneo, come sul server */
export const MAX_BAN_DAYS = 3650;

/**
 * Errori che il pannello e il dialog di segnalazione gestiscono da sé, mostrando
 * il messaggio del server (tradotto se noto) nel dialog o in uno snackbar
 */
const PANEL_ERRORS = [400, 403, 404, 409, 429];

@Injectable({
  providedIn: 'root'
})
export class CnouLegAPIService {
  public apiUrl = 'https://cochome.ddns.net';
  constructor(private http: HttpClient) {}

  /**
   * Ricerca. L'ordine lo decide il server (al massimo 100 note): il client non
   * deve riordinare la lista ricevuta
   */
  public getArticles(text: string, rating: number, tags: string[], subject: string, school: string, sort: NoteSort = 'recent'): Observable<Notes> {
    // Valori codificati: un "&" o un "#" nel testo cercato spezzerebbero la query.
    // I tag vanno sempre come tags[]=, anche se è uno solo (con ?tags= il server dà 500)
    let url = this.apiUrl + '/api/notes?text=' + encodeURIComponent(text) + "&rating=" + rating + "&";
    tags.map((v) => {
      url += "tags[]=" + encodeURIComponent(v) + "&";
    });
    url += "subject=" + encodeURIComponent(subject) + "&";
    url += "school=" + encodeURIComponent(school);
    url += sortParam(sort);
    return this.http.get<Notes>(url);
  }

  /**
   * Nota per id. Un id non valido non viene neanche inviato (il server
   * risponderebbe 500): diventa un 404, come una nota inesistente. Anche il
   * corpo vuoto che il server invia per una nota inesistente diventa un 404.
   * Chi chiama gestisce 400/404/500 da sé (pagina "nota non trovata").
   */
  public getArticleByID(id: string): Observable<Note> {
    if (!isObjectId(id)) return notFound(this.apiUrl + '/api/notes');
    const url = this.apiUrl + '/api/notes?id=' + id;
    return this.http
      .get<Note | null>(url, { context: errorContext([400, 404, 500]) })
      .pipe(switchMap((note) => (note ? of(note) : notFound(url))));
  }

  public getArticlesByUserId(id: string, sort: NoteSort = 'recent') {
    if (!isObjectId(id)) return of({ notes: [] } as unknown as Notes);
    const url = this.apiUrl + '/api/notes?user_id=' + id + sortParam(sort);
    return this.http.get<Notes>(url);
  }

  public getUsers(): Observable<Users> {
    const url = this.apiUrl + "/api/users";
    return this.http.get<Users>(url);
  }

  public getUsersById(ids: string[]): Observable<Users> {
    const validIds = Array.from(new Set(ids.filter(Boolean)));
    // Senza id il server restituirebbe tutti gli utenti: risposta vuota senza chiamata
    if (validIds.length === 0) {
      return of({ users: [] });
    }
    const query = validIds.map((id) => "include_id[]=" + encodeURIComponent(id)).join("&");
    return this.http.get<Users>(this.apiUrl + "/api/users?" + query);
  }

  /** Commenti di una nota o risposte a un commento. Un id non valido (500) dà una lista vuota */
  public getComments(id: string, refersTo: RefersTo): Observable<Comments> {
    if (!isObjectId(id)) return of({ comments: [] } as unknown as Comments);
    const url = this.apiUrl + "/api/comments?" + (refersTo === 'comment' ? "parent_id=" : "post_id=") + id;
    return this.http.get<Comments>(url, { context: errorContext([400, 404, 500]) });
  }

  public addComment(text: string, post_id: string | null, parent_id: string | null): Observable<any> {
    return this.http.post(this.apiUrl + "/api/comments", {text, post_id, parent_id});
  }

  /**
   * Elimina un commento (con tutte le sue risposte) o una risposta. Può farlo chi
   * l'ha scritto o l'autore della nota. 404 = già eliminato: lo gestisce il chiamante
   */
  public deleteComment(comment_id: string): Observable<{ status: number; deleted: number }> {
    return this.http.delete<{ status: number; deleted: number }>(this.apiUrl + "/api/comments", {
      body: { comment_id },
      context: errorContext([404]),
    });
  }

  /** Registrazione: il 409 (email già registrata) lo gestisce il form */
  public sendRegistrationData(data: RegistrationData): Observable<any> {
    return this.http.post(this.apiUrl + "/api/user", data, { context: errorContext([409]) });
  }

  /** Il 400 (email non valida) lo gestisce il form */
  public validateEmail(email: string): Observable<any> {
    const url = this.apiUrl + "/api/validate_email?email=" + encodeURIComponent(email);
    return this.http.get<{ exists: boolean }>(url, { context: errorContext([400]) });
  }

  /**
   * Login: 401 (password errata), 403 (account bloccato, con until, permanent e
   * reason nel corpo) e 404 (email non registrata) li gestisce il form
   */
  public getJWT(email: string, password: string) {
    const url = this.apiUrl + "/api/login";
    return this.http.post<JWT>(url, {email, password}, { context: errorContext([401, 403, 404]) });
  }

  public getUserByJwt() {
    const claims = atob(localStorage.getItem('access_token')!.split('.')[1])
    return this.getUsersById([JSON.parse(claims).id]);
  }

  /** Sessione valida: id e ruolo nello staff, letto ogni volta dal server */
  public auth(): Observable<Session> {
    const url = this.apiUrl + "/api/auth";
    return this.http.get<Session>(url);
  }

  public logout(router: Router) {
    localStorage.removeItem('access_token');
    router.navigateByUrl('/login', { replaceUrl: true });
  }

  public getUserIdFromJWT() {
    if(localStorage.getItem('access_token')) {
      const claims = atob(localStorage.getItem('access_token')?.split('.')[1] as string);
      return JSON.parse(claims).id;
    }
  }

  /**
   * Cambia la password. Il server invalida tutte le sessioni e restituisce un token
   * nuovo per questa. 403 (password attuale errata) lo gestisce il dialog
   */
  public changePassword(current_password: string, new_password: string): Observable<{ status: number; token: string }> {
    return this.http.put<{ status: number; token: string }>(this.apiUrl + "/api/user/password",
      { current_password, new_password }, { context: errorContext([403]) });
  }

  /** Cambia l'email di accesso. 403 (password errata) e 409 (email già usata) li gestisce il dialog */
  public changeEmail(email: string, password: string): Observable<{ status: number; email: string }> {
    return this.http.put<{ status: number; email: string }>(this.apiUrl + "/api/user/email",
      { email, password }, { context: errorContext([403, 409]) });
  }

  /**
   * Elimina l'account della sessione (quello del token) con note, commenti, like,
   * valutazioni e immagine. Timeout lungo: con tante note il server ci mette un po'
   */
  public deleteAccount(): Observable<{ status: number; deleted: Record<string, number> }> {
    return this.http.delete<{ status: number; deleted: Record<string, number> }>(this.apiUrl + "/api/user", {
      context: errorContext([], UPLOAD_TIMEOUT_MS),
    });
  }

  /** Indirizzo dell'immagine del profilo, o la sagoma predefinita se non ce l'ha */
  public profilePicUrl(profilePic: string | null | undefined): string {
    return profilePic?.trim() ? `${this.apiUrl}/profile_pics/${profilePic}` : DEFAULT_AVATAR_URL;
  }

  /**
   * Nuova immagine del profilo salvata (indirizzo, o la sagoma se è stata tolta).
   * Le barre in pagina aggiornano l'avatar senza aspettare la navigazione
   * successiva: il salvataggio può finire quando si è già cambiato pagina.
   */
  public readonly avatarChanged$ = new Subject<string>();

  /** Il server risponde col nome della nuova immagine ('' se non c'è) */
  public updateUser(imageData: Blob | null, username: string, bio: string, birthdate: string, role: string, school: string, subject: string, gender: string, pic_deleted: boolean ): Observable<{ status: number; profile_pic_url: string }> {
    const url = this.apiUrl + "/api/user";
    let formData = new FormData();
    if(imageData !== null) {
      formData.append('avatar', imageData);
    }
    formData.append('username', username);
    formData.append('bio', bio);
    formData.append('birthdate', birthdate);
    formData.append('role', role);
    formData.append('school', school);
    formData.append('subject', subject);
    if(gender)
      formData.append('gender', gender);
    if(pic_deleted)
      formData.append('pic_deleted', "true");
    return this.http.put<{ status: number; profile_pic_url: string }>(url, formData, { context: errorContext([], UPLOAD_TIMEOUT_MS) });
  }

  public uploadNote(images: File[], videos: File[], documents: File[], title: string, subject: string, school: string, tags: string[], description: string, markdown: string, onProgress?: UploadProgress): Observable<{ status: number; id: string }> {
    const formData = noteForm(title, subject, school, tags, description, markdown);
    appendFiles(formData, { images, videos, documents });
    // 400 (es. HTML non sanificabile nel markdown): messaggio specifico nell'editor
    return this.sendForm<{ status: number; id: string }>('POST', this.apiUrl + "/api/notes", formData,
      errorContext([400], UPLOAD_TIMEOUT_MS), onProgress);
  }

  /** Indirizzo di un allegato già sul server (il nome può contenere # o ?) */
  public contentUrl(noteId: string, path: string): string {
    return `${this.apiUrl}/content/${encodeURIComponent(noteId)}/${encodeURIComponent(path)}`;
  }

  /**
   * Salva la modifica di una propria nota insieme agli allegati: i file nuovi e
   * quelli da eliminare (path di contents) vanno in un'unica richiesta, applicata
   * tutta o per niente. Il server può rinominare i file nuovi (doppioni,
   * compressione in WebP) e in quel caso aggiorna i riferimenti nel markdown.
   * 400 (HTML non sanificabile, limiti, file troppo grandi) e 409 (nota
   * modificata nel frattempo) li gestisce l'editor
   */
  updateNote(title: string, subject: string, school: string, tags: string[], description: string, markdown: string, noteId: string, attachments: AttachmentChanges, onProgress?: UploadProgress): Observable<AttachmentsResponse> {
    const formData = noteForm(title, subject, school, tags, description, markdown);
    formData.append("note_id", noteId);
    appendFiles(formData, attachments);
    attachments.removed.forEach((path) => formData.append('removed', path));
    return this.sendForm<AttachmentsResponse>('PUT', this.apiUrl + "/api/notes", formData,
      errorContext([400, 409], UPLOAD_TIMEOUT_MS), onProgress);
  }

  /** Invia un form; con onProgress riceve l'avanzamento dell'invio (file grandi) */
  private sendForm<T>(method: 'POST' | 'PUT', url: string, formData: FormData, context: HttpContext, onProgress?: UploadProgress): Observable<T> {
    const request = new HttpRequest<FormData>(method, url, formData, { context, reportProgress: !!onProgress });
    return this.http.request<T>(request).pipe(
      tap((event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) onProgress?.(event.loaded / event.total);
      }),
      filter((event): event is HttpResponse<T> => event.type === HttpEventType.Response),
      map((response) => response.body as T),
    );
  }

  deleteNote(id: string) {
    const url = this.apiUrl + "/api/notes";
    return this.http.delete(url, {body: {note_id: id}});
  }

  /** Voto dell'utente: il 404 vuol dire "non ancora votato", non è un errore */
  getRating(note_id: string) {
    const url = this.apiUrl + "/api/rate?note_id=" + note_id;
    return this.http.get<Rating>(url, { context: errorContext(true) });
  }

  setRating(note_id: string, rating: number) {
    const url = this.apiUrl + "/api/rate";
    return this.http.post<any>(url, {note_id, rating});
  }

  setLike(comment_id: string, value: number) {
    const url = this.apiUrl + "/api/like";
    return this.http.post<any>(url, {comment_id, value});
  }

  /** Converte in Markdown fino a 4 immagini (campo "images" ripetuto, nell'ordine dato) */
  gemini(images: File[]) {
    const url = this.apiUrl + "/api/gemini";
    const formData = new FormData();
    images.forEach((image) => formData.append('images', image, image.name));
    // Messaggi d'errore specifici nell'editor; Gemini può metterci decine di secondi
    return this.http.post<geminiResponse>(url, formData, { context: errorContext(true, AI_TIMEOUT_MS) });
  }

  /** Converte in Markdown un documento (campo "document"): .pdf con Gemini, .csv e .tsv sul server, .docx, .odt, .rtf, .epub, .xlsx, .pptx, .ipynb, .tex e .typ con pandoc */
  convertDocument(document: File) {
    const url = this.apiUrl + "/api/convert";
    const formData = new FormData();
    formData.append('document', document, document.name);
    return this.http.post<ConvertResponse>(url, formData, { context: errorContext(true, AI_TIMEOUT_MS) });
  }

  // ---------------------------------------------------------------------------
  // Segnalazioni
  // ---------------------------------------------------------------------------

  /**
   * Segnala una nota, un commento o un utente. Ripetere una segnalazione ancora
   * aperta risponde come la prima. 400 (dati non validi, contenuto proprio), 404
   * (contenuto eliminato) e 429 (troppe segnalazioni in 24 ore) li gestisce il dialog
   */
  report(target_type: ReportTarget, target_id: string, reason: ReportReason, details: string): Observable<{ status: number }> {
    return this.http.post<{ status: number }>(this.apiUrl + "/api/reports",
      { target_type, target_id, reason, details }, { context: errorContext(PANEL_ERRORS) });
  }

  // ---------------------------------------------------------------------------
  // Pannello di moderazione (moderatori e amministratore). Il server controlla
  // ruolo e gerarchia a ogni richiesta: il client nasconde solo ciò che non serve.
  // 400, 403, 404, 409 e 429 li gestisce il pannello (AdminPanelService)
  // ---------------------------------------------------------------------------

  getAdminStats(): Observable<AdminStats> {
    return this.http.get<AdminStats>(this.apiUrl + "/api/admin/stats", { context: errorContext(PANEL_ERRORS) });
  }

  /** Segnalazioni aperte raggruppate per contenuto, quelle con più segnalazioni prima */
  getReportQueue(page: number, type?: ReportTarget): Observable<Page<ReportGroup>> {
    let url = this.apiUrl + "/api/admin/reports?page=" + page;
    if (type) url += "&target_type=" + type;
    return this.http.get<Page<ReportGroup>>(url, { context: errorContext(PANEL_ERRORS) });
  }

  /**
   * Chiude le segnalazioni aperte su un contenuto: "dismiss" le ignora (motivo
   * facoltativo), "delete" elimina il contenuto (motivo obbligatorio; per un
   * account servono il ruolo di amministratore e la password)
   */
  closeReports(target_type: ReportTarget, target_id: string, action: 'dismiss' | 'delete', reason: string, password?: string): Observable<{ status: number; reports_closed: number }> {
    return this.http.put<{ status: number; reports_closed: number }>(this.apiUrl + "/api/admin/reports",
      { target_type, target_id, action, reason, password }, { context: errorContext(PANEL_ERRORS) });
  }

  adminDeleteNote(note_id: string, reason: string): Observable<{ status: number; reports_closed: number }> {
    return this.http.delete<{ status: number; reports_closed: number }>(this.apiUrl + "/api/admin/notes", {
      body: { note_id, reason }, context: errorContext(PANEL_ERRORS),
    });
  }

  /** Un commento principale viene eliminato con le sue risposte */
  adminDeleteComment(comment_id: string, reason: string): Observable<{ status: number; reports_closed: number }> {
    return this.http.delete<{ status: number; reports_closed: number }>(this.apiUrl + "/api/admin/comments", {
      body: { comment_id, reason }, context: errorContext(PANEL_ERRORS),
    });
  }

  /** Solo amministratore: l'account con tutti i suoi dati. Timeout lungo, come per l'eliminazione del proprio */
  adminDeleteUser(user_id: string, reason: string, password: string): Observable<{ status: number; reports_closed: number }> {
    return this.http.delete<{ status: number; reports_closed: number }>(this.apiUrl + "/api/admin/users", {
      body: { user_id, reason, password }, context: errorContext(PANEL_ERRORS, UPLOAD_TIMEOUT_MS),
    });
  }

  /** Utenti per parte dello username (o id), eventualmente solo staff o bloccati */
  searchUsers(q: string, filter: 'all' | 'staff' | 'banned', page: number): Observable<Page<AdminUser>> {
    let url = this.apiUrl + "/api/admin/users?page=" + page + "&q=" + encodeURIComponent(q);
    if (filter !== 'all') url += "&filter=" + filter;
    return this.http.get<Page<AdminUser>>(url, { context: errorContext(PANEL_ERRORS) });
  }

  /** Scheda di un utente; 400 (id non valido) e 404 li gestisce la pagina */
  getAdminUser(id: string): Observable<AdminUserDetail> {
    return this.http.get<AdminUserDetail>(this.apiUrl + "/api/admin/user?id=" + encodeURIComponent(id), {
      context: errorContext(PANEL_ERRORS),
    });
  }

  /** Blocca per un numero di giorni (1-3650): chiude le sue sessioni e, se era moderatore, gli toglie il ruolo */
  banUser(user_id: string, reason: string, days: number): Observable<{ status: number; ban: Ban }> {
    return this.http.put<{ status: number; ban: Ban }>(this.apiUrl + "/api/admin/users/ban",
      { user_id, reason, days }, { context: errorContext(PANEL_ERRORS) });
  }

  /** Blocco definitivo, confermato con la password di chi lo dà */
  banUserPermanently(user_id: string, reason: string, password: string): Observable<{ status: number; ban: Ban }> {
    return this.http.put<{ status: number; ban: Ban }>(this.apiUrl + "/api/admin/users/ban",
      { user_id, reason, permanent: true, password }, { context: errorContext(PANEL_ERRORS) });
  }

  /** 409 se l'utente non è bloccato */
  unbanUser(user_id: string, reason = ''): Observable<{ status: number }> {
    return this.http.put<{ status: number }>(this.apiUrl + "/api/admin/users/unban",
      { user_id, reason }, { context: errorContext(PANEL_ERRORS) });
  }

  /** Solo amministratore: nomina o revoca un moderatore. 409 se l'utente è bloccato */
  setStaffRole(user_id: string, role: 'user' | 'moderator', password: string, reason = ''): Observable<{ status: number; staff_role: StaffRole }> {
    return this.http.put<{ status: number; staff_role: StaffRole }>(this.apiUrl + "/api/admin/users/role",
      { user_id, role, password, reason }, { context: errorContext(PANEL_ERRORS) });
  }

  /** Solo amministratore: azioni di moderazione dalla più recente, filtrabili per contenuto/utente o per chi le ha fatte */
  getModerationLog(page: number, target_id?: string, actor_id?: string): Observable<Page<ModerationLogEntry>> {
    let url = this.apiUrl + "/api/admin/log?page=" + page;
    if (target_id) url += "&target_id=" + encodeURIComponent(target_id);
    if (actor_id) url += "&actor_id=" + encodeURIComponent(actor_id);
    return this.http.get<Page<ModerationLogEntry>>(url, { context: errorContext(PANEL_ERRORS) });
  }
}

/** Contesto di una richiesta: errori gestiti dal chiamante ed eventuale timeout */
function errorContext(handled: number[] | true, timeoutMs?: number): HttpContext {
  const context = new HttpContext().set(HANDLED_ERRORS, handled);
  return timeoutMs ? context.set(REQUEST_TIMEOUT, timeoutMs) : context;
}

/** Gli id del database sono ObjectId di MongoDB: 24 cifre esadecimali */
function isObjectId(id: string | null | undefined): boolean {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

/** Errore 404 senza chiamare il server, come per una risorsa inesistente */
function notFound(url: string): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found', url }));
}

export interface ConvertResponse {
  status: number;
  response?: string;
  error?: string;
}

/** Campi di testo comuni a pubblicazione e modifica di una nota */
function noteForm(title: string, subject: string, school: string, tags: string[], description: string, markdown: string): FormData {
  const formData = new FormData();
  tags.forEach((tag) => formData.append('tags', tag));
  formData.append("title", title);
  formData.append("subject", subject);
  formData.append("school", school);
  formData.append("description", description);
  formData.append("markdown", markdown);
  return formData;
}

/** Allegati nei campi images, videos e documents: il campo decide il tipo */
function appendFiles(formData: FormData, files: Pick<AttachmentChanges, 'images' | 'videos' | 'documents'>): void {
  files.images.forEach((file) => formData.append('images', file));
  files.videos.forEach((file) => formData.append('videos', file));
  files.documents.forEach((file) => formData.append('documents', file));
}
