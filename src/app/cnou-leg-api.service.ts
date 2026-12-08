import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, switchMap, throwError } from 'rxjs';
import { AI_TIMEOUT_MS, HANDLED_ERRORS, REQUEST_TIMEOUT, UPLOAD_TIMEOUT_MS } from './api-error.interceptor';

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
  author_name?: string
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

export interface User {
  _id: string,
  username: string,
  birthdate: string,
  gender: string,
  role: string,
  school: string,
  bio: string,
  subject: string,
  profile_pic_url: string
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

@Injectable({
  providedIn: 'root'
})
export class CnouLegAPIService {
  public apiUrl = 'https://cochome.ddns.net';
  constructor(private http: HttpClient) {}

  public getArticles(text: string, rating: number, tags: string[], subject: string, school: string): Observable<Notes> {
    // Valori codificati: un "&" o un "#" nel testo cercato spezzerebbero la query.
    // I tag vanno sempre come tags[]=, anche se è uno solo (con ?tags= il server dà 500)
    let url = this.apiUrl + '/api/notes?text=' + encodeURIComponent(text) + "&rating=" + rating + "&";
    tags.map((v) => {
      url += "tags[]=" + encodeURIComponent(v) + "&";
    });
    url += "subject=" + encodeURIComponent(subject) + "&";
    url += "school=" + encodeURIComponent(school);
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

  public getArticlesByUserId(id: string) {
    if (!isObjectId(id)) return of({ notes: [] } as unknown as Notes);
    const url = this.apiUrl + '/api/notes?user_id=' + id;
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

  /** Login: 401 (password errata) e 404 (email non registrata) li gestisce il form */
  public getJWT(email: string, password: string) {
    const url = this.apiUrl + "/api/login";
    return this.http.post<JWT>(url, {email, password}, { context: errorContext([401, 404]) });
  }

  public getUserByJwt() {
    const claims = atob(localStorage.getItem('access_token')!.split('.')[1])
    return this.getUsersById([JSON.parse(claims).id]);
  }

  public auth() {
    const url = this.apiUrl + "/api/auth";
    return this.http.get<any>(url);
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

  public updateUser(imageData: Blob | null, username: string, bio: string, birthdate: string, role: string, school: string, subject: string, gender: string, pic_deleted: boolean ) {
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
    return this.http.put(url, formData, { context: errorContext([], UPLOAD_TIMEOUT_MS) });
  }

  public uploadNote(images: File[], videos: File[], documents: File[], title: string, subject: string, school: string, tags: string[], description: string, markdown: string): Observable<{ status: number; id: string }> {
    const url = this.apiUrl + "/api/notes";
    let formData = new FormData();
    for(let i = 0; i < images.length; i++) {
      formData.append('images', images[i]);
    }
    for(let i = 0; i < videos.length; i++) {
      formData.append('videos', videos[i]);
    }
    for(let i = 0; i < documents.length; i++) {
      formData.append('documents', documents[i]);
    }
    for(let i = 0; i < tags.length; i++) {
      formData.append('tags', tags[i]);
    }
    formData.append("title", title);
    formData.append("subject", subject);
    formData.append("school", school);
    formData.append("description", description);
    formData.append("markdown", markdown);
    // 400 (es. HTML non sanificabile nel markdown): messaggio specifico nell'editor
    return this.http.post<{ status: number; id: string }>(url, formData, { context: errorContext([400], UPLOAD_TIMEOUT_MS) });
  }

  updateNote(title: string, subject: string, school: string, tags: string[], description: string, markdown: string, noteId: string) {
    const url = this.apiUrl + "/api/notes";
    let formData = new FormData();
    for(let i = 0; i < tags.length; i++) {
      formData.append('tags', tags[i]);
    }
    formData.append("title", title);
    formData.append("subject", subject);
    formData.append("school", school);
    formData.append("description", description);
    formData.append("markdown", markdown);
    formData.append("note_id", noteId);
    // 400 (es. HTML non sanificabile nel markdown): messaggio specifico nell'editor
    return this.http.put(url, formData, { context: errorContext([400]) });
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
