# CnouLeg – I test unitari del client

## Introduzione

Il client ha 97 test unitari in 13 file, e oggi passano tutti. Verificano la logica che, se si rompe, fa danni senza che nessuno se ne accorga subito: pulizia del markdown, gestione degli errori e del token, permessi dello staff, flussi di moderazione.

Non testano l'aspetto grafico. Quello è stato verificato a mano nel browser.

Gli strumenti sono tre:

- **Vitest**: il motore che trova i file `*.spec.ts`, li esegue e riporta cosa passa e cosa fallisce. Angular lo avvia tramite il builder `@angular/build:unit-test` (in `angular.json`, `runner: vitest`).
- **jsdom**: un finto browser in memoria. Fornisce `document`, `window` e il DOM senza aprire Chrome, così i test girano in pochi secondi.
- **TestBed**: lo strumento di Angular che costruisce un modulo di prova. Crea servizi e componenti come farebbe l'app vera, ma permette di sostituire le dipendenze con dei finti oggetti.

| File | Test | Sezione |
| --- | ---: | --- |
| `src/app/markdown-sanitizer.spec.ts` | 10 | Sicurezza e markdown |
| `src/app/markdown-attachments.spec.ts` | 9 | Sicurezza e markdown |
| `src/app/markdown-rendering.spec.ts` | 11 | Sicurezza e markdown |
| `src/app/api-error.interceptor.spec.ts` | 10 | Errori, rete e API |
| `src/app/server-messages.spec.ts` | 4 | Errori, rete e API |
| `src/app/jwt-interceptor.service.spec.ts` | 2 | Errori, rete e API |
| `src/app/cnou-leg-api.service.spec.ts` | 11 | Errori, rete e API |
| `src/app/session.service.spec.ts` | 6 | Sessione, permessi e moderazione |
| `src/app/admin/staff.guard.spec.ts` | 5 | Sessione, permessi e moderazione |
| `src/app/admin/admin-panel.service.spec.ts` | 11 | Sessione, permessi e moderazione |
| `src/app/admin/moderation-dialog/moderation-dialog.component.spec.ts` | 9 | Sessione, permessi e moderazione |
| `src/app/staff-badge/staff-badge.component.spec.ts` | 3 | Sessione, permessi e moderazione |
| `src/app/translator.service.spec.ts` | 6 | Sessione, permessi e moderazione |

## Come si lanciano

I test si lanciano dalla cartella del progetto con `npm test`, che esegue `ng test`.

| Comando | Cosa fa |
| --- | --- |
| `npm test` | Esegue tutti i test e resta in ascolto: a ogni salvataggio di un file rilancia i test interessati. Si esce con `q` o Ctrl+C. |
| `npm test -- --watch=false` | Esegue tutti i test una volta sola ed esce. È il comando da usare prima di consegnare o di fare un commit. |

Il risultato finale ha questa forma:

```
 Test Files  13 passed (13)
      Tests  97 passed (97)
```

- **Test Files** conta i file `*.spec.ts`; **Tests** conta i singoli casi `it(...)`.
- Se un test fallisce, Vitest stampa il nome del file e del test, il valore atteso e quello ottenuto, e la riga del controllo che non è passato.
- Il codice di uscita è 0 se tutto passa e diverso da 0 se qualcosa fallisce, quindi il comando può essere usato anche in uno script.

La prima esecuzione richiede qualche secondo in più perché Angular compila l'app in modalità test (configurazione `testing` in `angular.json`).

## Come funzionano

Ogni test prepara una situazione, esegue il codice vero e controlla il risultato con `expect`. Tutto ciò che sta fuori dal pezzo testato (server, dialog di Material, altri servizi) viene sostituito da un finto oggetto, così il test non dipende dalla rete né dalla grafica.

### La struttura di un file

- `describe('Nome', () => { ... })` raggruppa i test di uno stesso pezzo di codice. I gruppi si possono annidare (per esempio "durata del blocco" e "conferma" nel dialog di moderazione).
- `it('cosa deve succedere', () => { ... })` è un singolo test. Il nome è una frase in italiano che descrive il comportamento atteso, e appare nel report se fallisce.
- `expect(valore).toBe(atteso)` è il controllo. Altri usati spesso: `toEqual` (confronta oggetti campo per campo), `toContain`, `toHaveBeenCalledWith`, `not.toHaveBeenCalled`.
- `beforeEach` gira prima di ogni test e prepara un ambiente pulito; `afterEach` gira dopo e fa le verifiche finali o pulisce (per esempio `localStorage.clear()`).

Vitest rende `describe`, `it`, `expect` e `vi` disponibili senza import (tipi `vitest/globals` in `tsconfig.spec.json`).

### Le dipendenze finte con TestBed

`TestBed.configureTestingModule` costruisce un mini modulo Angular. Con `{ provide: X, useValue: finto }` si dice ad Angular: quando qualcuno chiede `X`, dagli questo oggetto. Il dialog di moderazione, per esempio, riceve un finto `MatDialogRef` che ha solo il metodo `close`:

```typescript
close = vi.fn();
TestBed.configureTestingModule({
  declarations: [ModerationDialogComponent],
  providers: [
    { provide: MAT_DIALOG_DATA, useValue: { title: 'Blocca', reason: 'required', run: () => of({ status: 200 }) } },
    { provide: MatDialogRef, useValue: { close } },
  ],
}).overrideTemplate(ModerationDialogComponent, '');
```

- `vi.fn()` crea una funzione spia: registra ogni chiamata e i suoi argomenti. Dopo si può controllare `expect(close).toHaveBeenCalledWith({ done: true, ... })`. Con `mockReturnValue` le si fa restituire un valore scelto.
- `overrideTemplate(..., '')` toglie l'HTML del componente. Il test riguarda la logica TypeScript, quindi non serve caricare Material.

### Le chiamate HTTP finte

`provideHttpClientTesting()` sostituisce la rete con `HttpTestingController`. Nessuna richiesta esce davvero: il test la intercetta, ne controlla URL, metodo, header e corpo, e decide la risposta.

```typescript
it('aggiunge il token alle richieste quando c\'è una sessione', () => {
  localStorage.setItem('access_token', 'abc.def.ghi');
  http.get('/api/auth').subscribe();
  const req = backend.expectOne('/api/auth');
  expect(req.request.headers.get('Authorization')).toBe('Bearer abc.def.ghi');
  req.flush({});
});
```

- `expectOne(url)` fallisce se non c'è esattamente una richiesta a quell'URL; `expectNone` fallisce se ce n'è almeno una.
- `req.flush(corpo)` risponde con successo; `req.flush(corpo, { status: 403, statusText: 'Forbidden' })` risponde con un errore.
- `backend.verify()` in `afterEach` fallisce se è rimasta una richiesta non gestita, cioè una chiamata che il codice ha fatto e il test non si aspettava.

## Sicurezza e markdown

Questi 30 test sono i più importanti: le note sono scritte dagli utenti e vengono mostrate come HTML, quindi un errore qui permetterebbe a una nota di eseguire codice nel browser di chi la legge. Sono funzioni pure, testate senza TestBed: si passa un testo e si controlla il risultato.

### markdown-sanitizer.spec.ts (10 test)

Verifica `sanitizeMarkdownHtml`, che pulisce con DOMPurify l'HTML prodotto dal markdown prima di mostrarlo.

| Caso | Risultato atteso |
| --- | --- |
| `<script>` nel testo | Lo script sparisce, il testo resta |
| `<img onerror=… onload=…>` | L'immagine resta con il suo `src`, i gestori di eventi spariscono |
| Link `javascript:` e `data:` | Il link resta ma senza `href` |
| Link `https://` normale | Resta invariato |
| `iframe`, `form`, `button`, `style`, `object`, `embed` | Rimossi |
| `style="position: fixed; z-index: 9999; color: red"` | Restano solo i colori: niente che possa coprire la pagina |
| `position: relative` | Ammesso |
| Stile che resta vuoto dopo la pulizia | L'attributo `style` viene tolto |
| Titoli, grassetto, evidenziato, tabelle, `details` | Restano, con l'`id` dei titoli (serve ai link interni) |
| Qualsiasi `<input>` | Diventa una casella di spunta disabilitata, senza `name` e `value` |

### markdown-attachments.spec.ts (9 test)

Verifica come la nota trova i file allegati scritti nel markdown, per esempio `![](foto%20(1).png)`.

- `attachmentName` riconosce un nome di file semplice, anche codificato (`foto%20%281%29.webp` → `foto (1).webp`).
- Ignora tutto ciò che non è un allegato: URL esterni, `data:`, `javascript:`, percorsi, `#ancore`, query.
- Blocca i tentativi di uscire dalla cartella della nota, anche codificati: `..`, `%2E%2E`, `a%2Fb.png`.
- Rifiuta valori vuoti e codifiche non valide senza lanciare errori.
- `attachmentReference` codifica spazi e parentesi, che altrimenti chiuderebbero il link del markdown, ed è l'inverso esatto di `attachmentName`.
- `isAttachmentReferenced` trova il file sia scritto codificato sia con le parentesi in chiaro.
- `resolveAttachmentHref` usa il resolver registrato dalla pagina aperta; quando la pagina lo toglie smette di risolvere, e togliere il resolver di una pagina vecchia non cancella quello della pagina nuova.

### markdown-rendering.spec.ts (11 test)

Verifica `formatObsidianMarkdown`, che traduce la sintassi di Obsidian in markdown standard prima del rendering.

- Un testo vuoto restituisce una stringa vuota.
- I callout `> [!note] Titolo` diventano un'intestazione con icona; senza titolo usano il nome tradotto del tipo; un tipo sconosciuto prende l'icona info e il nome del tipo come titolo. Una citazione normale resta una citazione.
- `==testo==` diventa evidenziato, ma non dentro il codice.
- Il contenuto dei blocchi di codice non viene mai toccato.
- I link interni `[[#Derivate]]` e `[[#Limiti notevoli|limiti]]` diventano link alle ancore.
- Le formule `$$…$$` vengono isolate su righe proprie, come richiede KaTeX.
- Gli a capo di Windows (`\r\n`) funzionano come quelli normali.
- `createMarkdownFormatter` rielabora il testo solo quando cambia: con lo stesso testo restituisce il risultato già calcolato.

## Errori, rete e API

Questi 27 test controllano tutto ciò che passa tra il client e il server: quale token parte, come si leggono gli errori e quale messaggio vede l'utente. Usano tutti `HttpTestingController`, quindi nessuna richiesta raggiunge il server vero.

### api-error.interceptor.spec.ts (10 test)

L'intercettore degli errori vede ogni risposta del server. Decide se è un errore, se la sessione è finita e quale messaggio mostrare nella snackbar. La snackbar è sostituita da una spia (`vi.fn`), così il test legge il testo che sarebbe apparso.

| Situazione | Comportamento verificato |
| --- | --- |
| Risposta 200 con `{ status: 502 }` nel corpo | Diventa un errore 502 con il messaggio "servizio non disponibile" (il server a volte risponde così) |
| 401 | Cancella il token e mostra "sessione scaduta" |
| 403 con `{ error }` | È un permesso negato: il token resta |
| 403 senza corpo | È un token non valido: il token viene cancellato |
| 401 sulla chiamata di login | È una password sbagliata, non una sessione scaduta: il token resta |
| 400 con un messaggio che il client conosce | Mostra la traduzione italiana (es. data di nascita nel futuro) |
| Status indicato in `HANDLED_ERRORS` | Nessuna snackbar: la pagina gestisce l'errore da sola |
| Server che non risponde entro `REQUEST_TIMEOUT` | La richiesta viene annullata e diventa un errore con status 0 |

Due test controllano le funzioni di classificazione senza HTTP:

- `errorMessageKey` sceglie il messaggio giusto per ogni status: 0 (timeout o rete assente), 400, 403, 409, 429, 503, 500.
- `isAuthError` e `isPermissionDenied` distinguono "la sessione non vale più" da "sei loggato ma non puoi farlo".

### server-messages.spec.ts (4 test)

Verifica come il client legge il campo `error` delle risposte del server.

- `serverError` estrae il messaggio solo se è una stringa non vuota dentro un oggetto.
- Un messaggio conosciuto (es. `Invalid birthdate: it cannot be in the future.`) viene tradotto.
- Un messaggio sconosciuto viene mostrato così com'è, per non perdere informazioni.
- Senza messaggio si usa il testo generico dello status (409 conflitto, 429 troppe richieste, altrimenti errore del server).

### jwt-interceptor.service.spec.ts (2 test)

- Con un token salvato, ogni richiesta parte con l'header `Authorization: Bearer <token>`.
- Senza token la richiesta parte senza quell'header.

### cnou-leg-api.service.spec.ts (11 test)

Controlla che il servizio API costruisca le richieste come le vuole il server: URL, metodo e corpo.

- Un id di nota non valido dà subito un 404, senza chiamare il server.
- Il corpo vuoto che il server restituisce per una nota inesistente diventa un 404.
- La ricerca codifica il testo (`a&b #1` → `a%26b%20%231`) e manda i tag come `tags[]`.
- L'ordine predefinito (`recent`) non va nell'URL; un ordine scelto si aggiunge come `&sort=…`, sia nella ricerca sia nelle note di un autore.
- `parseNoteSort` trasforma un `?sort=` mancante o inventato (anche `RATING` in maiuscolo) nell'ordine predefinito.
- Il blocco a giorni manda `PUT /api/admin/users/ban` con `{ user_id, reason, days }`.
- Il blocco definitivo manda `permanent: true` e la password.
- La coda delle segnalazioni passa pagina e tipo nella query.
- La segnalazione di un contenuto manda `POST /api/reports` con tipo, id, motivo e dettagli.

## Sessione, permessi e moderazione

Questi 40 test controllano chi può entrare nel pannello di amministrazione, su chi può agire e cosa succede quando un'azione fallisce. Le regole vere le applica il server; il client deve mostrare le cose giuste e non lasciare l'utente bloccato in una pagina che non può più usare.

### session.service.spec.ts (6 test)

`SessionService` chiede al server il ruolo dell'utente loggato. Il servizio API è sostituito da un oggetto con due spie, `auth` e `logout`.

- Senza token non chiama il server e non c'è nessun ruolo.
- Con un token legge il ruolo restituito (`moderator`, `admin`) e `isStaff$` diventa vero.
- Un utente normale (`user`) non vede il pannello.
- Una risposta senza ruolo vale come utente normale.
- Un token non valido (il server risponde con errore) lascia il ruolo vuoto.
- Il logout toglie il ruolo e chiama il logout dell'API.

### admin/staff.guard.spec.ts (5 test)

Le guardie decidono se una pagina del pannello si può aprire. Il router è finto: `createUrlTree` restituisce il percorso come testo, così il test confronta direttamente `'/login'` o `'/'`.

| Chi | Pagina | Esito |
| --- | --- | --- |
| Nessuna sessione | Pannello | Va al login |
| Utente normale | Pannello | Torna alla home, senza messaggi |
| Utente a cui è stato tolto il ruolo mentre era nel pannello | Pannello | Torna alla home con un messaggio che lo spiega |
| Moderatore o amministratore | Pannello | Entra |
| Moderatore | Registro delle azioni | Va alle segnalazioni (il registro è solo per l'amministratore) |
| Amministratore | Registro delle azioni | Entra |

### admin/admin-panel.service.spec.ts (11 test)

`outranks` dice se l'utente loggato può agire su un altro utente:

- un moderatore può agire solo sugli utenti normali;
- l'amministratore su utenti e moderatori, ma non su un altro amministratore;
- senza ruolo su nessuno.

`avatarUrl` punta alla foto sul server, o a `assets/default.svg` se l'utente non ne ha una.

`actionError` decide cosa fare quando un'azione di moderazione fallisce:

| Errore | Esito |
| --- | --- |
| 404 | `gone`: il contenuto non esiste più |
| 403 "Wrong password." | Messaggio nel dialog, segnato come password sbagliata |
| 403 di gerarchia ("solo utenti con ruolo inferiore") | Messaggio nel dialog, senza richiedere di nuovo il ruolo al server |
| 403 "nessun permesso", e il server conferma che ora è `user` | Esce dal pannello e torna alla home |
| 403 "nessun permesso", ma è ancora moderatore | Resta e mostra il messaggio |
| 401 | Va al login |
| 500 o rete assente | `other`: ci pensa l'intercettore |

### admin/moderation-dialog/moderation-dialog.component.spec.ts (9 test)

Il dialog che chiede motivo, giorni di blocco ed eventuale password. Il template è tolto con `overrideTemplate`, quindi si testa solo la logica.

- I pulsanti −/+ restano tra 1 e il massimo (`MAX_BAN_DAYS`, 3650); un campo vuoto riparte da 1.
- Sono validi solo giorni interi tra 1 e il massimo: 0, −3, 2,5 e 3651 sono rifiutati.
- Il blocco definitivo chiede la password e ignora i giorni.
- Senza motivo obbligatorio la richiesta non parte.
- Con i dati giusti esegue l'azione (il motivo arriva senza spazi ai lati) e chiude il dialog.
- Con la password sbagliata resta aperto, mostra l'errore e svuota il campo password.
- Se il contenuto non esiste più si chiude e lo comunica alla pagina.
- Mentre la richiesta è in corso non si può né chiudere né inviare di nuovo.

### staff-badge/staff-badge.component.spec.ts (3 test)

Qui il template c'è: il test imposta il ruolo con `componentRef.setInput`, aggiorna la vista con `detectChanges` e cerca `.staff-badge` nell'HTML.

- Moderatore: classe `is-moderator` e testo "Moderatore".
- Amministratore: classe `is-admin` e tooltip "Amministratore".
- Utente normale, `null` o `undefined`: nessun badge.

### translator.service.spec.ts (6 test)

- Ogni etichetta ha il testo sia in italiano sia in inglese: se se ne aggiunge una e si dimentica una lingua, il test elenca la chiave mancante.
- Lo stesso vale per materie, livelli e callout; ogni materia ha anche un'icona.
- Una chiave sconosciuta restituisce la chiave stessa, invece di un testo vuoto.
- La traduzione usa la lingua del browser (italiano o inglese).
- Il titolo dei callout non dipende da maiuscole e minuscole.

## Cosa non è coperto

I test coprono servizi, funzioni e logica dei dialog, non le pagine. Queste parti restano fuori:

| Parte | Perché non è testata | Come è stata verificata |
| --- | --- | --- |
| Pagine (ricerca, nota, profilo, registrazione, editor, commenti) | Sono soprattutto layout e componenti Material: un test unitario controllerebbe poco e si romperebbe a ogni modifica grafica | A mano nel browser, con il server di sviluppo e risposte dell'API simulate |
| Compressione delle immagini (`image-compression.core.ts`) | Usa `canvas` e `createImageBitmap`, che jsdom non ha | A mano, caricando immagini vere |
| Flussi completi (login → nota → commento) | Richiedono un browser vero e un server: sono test end-to-end, non unitari | Non ci sono test end-to-end |
| Regole di sicurezza del server | Sono nel progetto del server, non nel client | Il client testa solo come reagisce alle risposte |

Nel `package.json` sono rimaste le dipendenze di Karma e Jasmine, il vecchio sistema di test di Angular. Non sono più usate e si possono togliere.

### La prova di rottura

Un test che passa sempre non serve. Per controllare che i test sappiano fallire, è stato modificato apposta il codice e rilanciata la suite:

- In `outranks` il confronto `>` è stato cambiato in `>=`. Con questo errore un moderatore potrebbe agire su un altro moderatore. **3 test sono falliti**, come previsto.
- In `markdown-sanitizer.ts` è stato tolto `iframe` dalla lista dei tag vietati. **Nessun test è fallito**, perché DOMPurify blocca già gli `iframe` di suo. Il test resta utile: fallirebbe se un giorno qualcuno li permettesse esplicitamente.

Dopo la prova entrambi i file sono stati riportati esattamente all'originale.

La prova si può ripetere a piacere: si cambia una riga di logica, si lancia `npm test -- --watch=false` e si guarda quale test se ne accorge.

## Come aggiungere un nuovo test

Un nuovo test si aggiunge in un file `*.spec.ts` accanto al codice che verifica; Vitest lo trova da solo. Per esempio, `deleteComment` del servizio API oggi non ha un test.

1. Si apre il file di test esistente, `cnou-leg-api.service.spec.ts`. Se il codice non ne ha uno, si crea `nome-del-file.spec.ts` nella stessa cartella.
2. Si sceglie la frase che descrive il comportamento atteso: "l'eliminazione di un commento manda DELETE con l'id nel corpo".
3. Si scrive il test con lo schema prepara, esegui, controlla. `api` e `backend` sono già pronti grazie al `beforeEach` del file.
4. Si lancia `npm test -- --watch=false` e si controlla che il totale sia salito a 98.
5. Si rompe apposta il codice (per esempio si cambia `comment_id` in `id` nel servizio) e si verifica che il nuovo test fallisca. Poi si rimette com'era.

```typescript
it('l\'eliminazione di un commento manda DELETE con l\'id nel corpo', () => {
  api.deleteComment('c1').subscribe();
  const req = backend.expectOne(`${api.apiUrl}/api/comments`);
  expect(req.request.method).toBe('DELETE');
  expect(req.request.body).toEqual({ comment_id: 'c1' });
  req.flush({ status: 200, deleted: 1 });
});
```

Qualche regola che i test esistenti seguono:

- Si testa il comportamento visibile (cosa arriva al server, cosa vede l'utente), non i dettagli interni.
- Ogni dipendenza esterna si sostituisce con `useValue` e `vi.fn()`; nessun test deve chiamare il server vero.
- Se un componente ha un template con Material e interessa solo la logica, si usa `overrideTemplate(Componente, '')`.
- I nomi dei test sono frasi in italiano: quando uno fallisce, il report dice subito quale regola si è rotta.
