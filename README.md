# CnouLeg

CnouLeg è una piattaforma per condividere appunti universitari. Gli studenti pubblicano note in
Markdown, con formule, diagrammi e allegati, e le cercano per materia, corso e tag. Le note si
possono valutare e commentare.

Questo repository contiene il client web, scritto in Angular. Il server (API REST, MongoDB, SQL
Server e conversione dei documenti) è in
[CnouLeg-Docker](https://github.com/GabrieleCoco28/CnouLeg-Docker).

- **Sito:** <https://cnouleg.web.app>
- **Documentazione delle API:** <https://cnouleg.web.app/api>

## Funzionalità

- **Ricerca** delle note per testo, materia, corso, tag e valutazione minima.
- **Note in Markdown**, con:
  - formule LaTeX (KaTeX);
  - diagrammi Mermaid, con zoom e spostamento;
  - codice con evidenziazione della sintassi (Prism) e pulsante per copiarlo;
  - foto, video e documenti allegati, aperti in un visualizzatore.
- **Editor** con anteprima, barra degli strumenti e modelli di diagrammi. Mantiene
  l'indentazione come un editor di codice.
- **Conversione in Markdown:**
  - foto di appunti scritti a mano, trascritte da Gemini;
  - documenti PDF, Word, OpenDocument, EPUB, Excel, PowerPoint, notebook Jupyter, LaTeX,
    Typst e CSV.
- **Commenti e risposte**, con like e dislike. Un commento può essere eliminato da chi l'ha
  scritto o dall'autore della nota.
- **Valutazioni** delle note da 1 a 5 stelle.
- **Profili** con immagine, bio, scuola e materia.
- **Gestione dell'account:**
  - cambio di email e password; dopo un cambio password gli altri dispositivi vengono
    disconnessi;
  - eliminazione dell'account con tutti i suoi dati.
- **Interfaccia** in italiano e in inglese, con tema chiaro e scuro.
- **Immagini compresse nel browser** prima del caricamento.

## Tecnologie

- **Angular 22** con Angular Material.
- **Markdown:** ngx-markdown e marked, con KaTeX, Mermaid e Prism.
- **Hosting:** Firebase Hosting.
- **Documentazione delle API:** Swagger UI.

## Sviluppo

Serve Node.js con npm.

```bash
npm install --legacy-peer-deps
npm start
```

`--legacy-peer-deps` serve per un conflitto tra le dipendenze di `@coreui/angular` e
Angular Material.

L'app si apre su <http://localhost:4200>. Per provarla da un telefono nella stessa rete, usa
`npx ng serve --host 0.0.0.0 --ssl`.

L'indirizzo del server è in `apiUrl`, in
[`src/app/cnou-leg-api.service.ts`](src/app/cnou-leg-api.service.ts), e di default punta al
server di produzione. Per lavorare con un server locale avviato con Docker Compose, cambialo in
`https://localhost`.

### Comandi

| Comando | Cosa fa |
|---|---|
| `npm start` | Server di sviluppo con ricaricamento automatico |
| `npm run build` | Build di produzione in `dist/cnou-leg-client/browser` |
| `npm test` | Test unitari |
| `node scripts/generate-treeview-icons.mjs` | Rigenera le icone dei file per i diagrammi Mermaid `treeView` |

## Pubblicazione

```bash
npm run build
firebase deploy --only hosting
```

La configurazione è in [`firebase.json`](firebase.json). Tutti i percorsi vengono serviti
dall'app Angular, tranne i file statici, come la documentazione delle API in `/api/` e
`/.well-known/assetlinks.json`.

## Documentazione delle API

La pagina `/api/` mostra con Swagger UI il file [`src/api-docs/openapi.yaml`](src/api-docs/openapi.yaml).
Questo file è una copia di `docs/openapi.yaml` del repository del server: quando le API cambiano,
va ricopiato qui prima della pubblicazione.

Swagger UI è incluso nella build, quindi la pagina non carica niente da servizi esterni. Segue il
tema chiaro o scuro scelto nell'app.

## Struttura

```
src/
├── app/                 componenti, servizi e stili dell'app
│   ├── cnou-leg-api.service.ts   chiamate al server
│   ├── api-error.interceptor.ts  gestione degli errori e delle sessioni scadute
│   ├── translator.service.ts     testi in italiano e in inglese
│   ├── markdown-editor/          editor delle note
│   ├── note/                     pagina di una nota
│   ├── search/                   ricerca
│   └── user/                     profilo e impostazioni dell'account
├── api-docs/            pagina della documentazione delle API (servita in /api/)
├── assets/              loghi, icone e temi
└── .well-known/         assetlinks.json per l'app Android
```
