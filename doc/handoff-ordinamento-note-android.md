# Handoff: ordinamento delle note (dal client web all'app Android)

Questo documento descrive come il client web di CnouLeg ordina le note nella ricerca e nel profilo di un utente, per portare lo stesso comportamento nell'app Android.

Il server è già pronto e non va toccato: l'ordinamento lo fa **il server**, il client sceglie solo quale ordine chiedere. Le regole del server citate qui vengono da `src/api-docs/openapi.yaml` (`GET /api/notes`).

---

## 1. In breve

- Sei ordini: `recent` (predefinito), `oldest`, `rating`, `worst`, `popular`, `title`.
- Il client li chiede con il parametro `sort` di `GET /api/notes`, sia nella ricerca sia per le note di un utente (`user_id`). Il predefinito **non** si invia.
- Il client **non riordina mai** la lista ricevuta: la mostra così com'è.
- **Nella ricerca** l'ordine si sceglie da un'icona accanto ai filtri. **Nel profilo** si sceglie da un selettore a pillola sopra l'elenco delle note.
- Cambiare ordine ricarica la lista e non tocca testo cercato e filtri.

---

## 2. API

### 2.1 Valori

| `sort` | Ordine (deciso dal server) | Etichetta IT | Etichetta EN |
|---|---|---|---|
| `recent` (default) | ultima modifica, dalla più recente | Più recenti | Most recent |
| `oldest` | ultima modifica, dalla più vecchia (l'inverso di `recent`) | Meno recenti | Oldest |
| `rating` | voto ponderato, dal più alto | Voto migliore | Top rated |
| `worst` | voto ponderato, dal più basso; le note senza voti in fondo | Voto peggiore | Lowest rated |
| `popular` | numero di voti, dal più alto (a parità, media più alta) | Più votate | Most rated |
| `title` | titolo A-Z, senza distinguere maiuscole, minuscole e accenti | Titolo (A-Z) | Title (A-Z) |

Il titolo del selettore è "Ordina per" / "Sort by". L'ordine delle voci nel menu è quello della tabella.

**Voto ponderato** (usato da `rating` e `worst`): è una media bayesiana, `(5 × 3 + media × voti) / (5 + voti)`. Con pochi voti resta vicino a 3, con tanti si avvicina alla media vera. Per esempio una nota con un solo 5 (3,33) non supera una con 50 voti e media 4,8 (4,64). A parità di valore l'ordine è sempre lo stesso.

### 2.2 Richieste

```
GET /api/notes?text=<t>&rating=<r>&tags[]=<a>&tags[]=<b>&subject=<s>&school=<c>&sort=rating
GET /api/notes?user_id=<id>&sort=title
```

- Con `recent` il parametro si **omette** (`sortParam` nel web).
- `sort` è ignorato con `?id=` (lettura di una sola nota).
- Un valore non valido dà `400` con `"Invalid sort: use recent, oldest, rating, worst, popular, title."`. Il client non deve mai mandarne uno: ogni valore letto da fuori (link, stato salvato) passa da `parseNoteSort`, che ripiega su `recent`.
- La ricerca restituisce al massimo 100 note.

Altri dettagli della ricerca, già usati dal web e da tenere uguali:
- i valori vanno codificati: un `&` o un `#` nel testo cercato spezzerebbe la query;
- i tag vanno **sempre** come `tags[]=`, anche se è uno solo: con `?tags=` il server risponde `500`.

### 2.3 Codice Kotlin

```kotlin
enum class NoteSort(val apiValue: String) {
    RECENT("recent"), OLDEST("oldest"), RATING("rating"),
    WORST("worst"), POPULAR("popular"), TITLE("title");

    companion object {
        val DEFAULT = RECENT

        /** Valore da un link o da uno stato salvato: sconosciuto o assente → predefinito */
        fun parse(value: String?): NoteSort = entries.firstOrNull { it.apiValue == value } ?: DEFAULT
    }
}

/** Parametro da aggiungere alla query: vuoto per l'ordine predefinito */
fun sortParam(sort: NoteSort): String =
    if (sort == NoteSort.DEFAULT) "" else "&sort=${sort.apiValue}"
```

Le etichette conviene metterle nelle risorse stringa (`values/strings.xml` e `values-it/strings.xml`) con i testi della tabella 2.1.

---

## 3. Ricerca

### 3.1 Dove si sceglie

Sul web c'è un'**icona** (`swap_vert`) dentro la barra di ricerca, subito dopo il pulsante dei filtri. Toccandola si apre un menu:

- in alto il titolo "Ordina per" (piccolo, maiuscolo, attenuato);
- le sei voci, con un segno di spunta su quella scelta (testo in grassetto);
- il menu si apre allineato a destra dell'icona.

Quando l'ordine **non** è quello predefinito, l'icona prende il colore primario del tema: così si capisce a colpo d'occhio che la lista non è nell'ordine normale. Il tooltip e l'etichetta per l'accessibilità dicono l'ordine attuale, per esempio "Ordina per: Titolo (A-Z)".

Su Android l'equivalente naturale è un `IconButton` con un `DropdownMenu` (Compose) o un `PopupMenu`. Ogni voce va esposta all'accessibilità come scelta singola (sul web `role="menuitemradio"` con `aria-checked`).

### 3.2 Comportamento

- **L'ordine non è un filtro:**
  - non conta nel numero dei filtri attivi (il badge sul pulsante dei filtri);
  - non compare tra le chip dei filtri;
  - "Togli tutti" i filtri lo lascia com'è.
- **Cambiare ordine:**
  - rilancia la ricerca con gli stessi testo e filtri;
  - riporta la lista in cima.
- **Cambiare testo o filtri** mantiene l'ordine scelto.
- **Stato nell'URL:** sul web l'ordine vive nell'URL (`?sort=rating`), quindi sopravvive al ricaricamento ed è condivisibile. Con l'ordine predefinito il parametro sparisce. Su Android l'equivalente è salvarlo nello stato della schermata (`SavedStateHandle` / `rememberSaveable`), così sopravvive alla rotazione e alla morte del processo.
- **Scegliere l'ordine già attivo** non fa nulla, nessuna nuova richiesta.

---

## 4. Profilo di un utente

### 4.1 Dove si sceglie

Sopra l'elenco delle note del profilo, sulla stessa riga del titolo "Note" e del conteggio, allineato a destra, c'è un **selettore a pillola**: icona `sort`, la scritta "Ordina per" e il valore scelto (per esempio "Ordina per **Più recenti**"). Toccandolo si apre l'elenco delle sei voci, allineato sotto la pillola e abbastanza alto da mostrarle tutte senza scorrere. Sotto i 520 px di larghezza la scritta "Ordina per" sparisce e restano icona e valore.

### 4.2 Comportamento

- **Una richiesta per volta:** cambiare ordine ricarica le note con `user_id` e `sort` e **annulla la richiesta precedente** ancora in corso, così una risposta lenta non sovrascrive quella dell'ordine scelto dopo.
- **Ordine al caricamento:** sul web l'ordine si legge dall'URL (`/user/<id>?sort=title`) **prima** di caricare le note, così la prima richiesta è già quella giusta, senza una seconda richiesta.
- **Cronologia:** sul web il cambio d'ordine **sostituisce** la voce della cronologia (`replaceUrl`), così la freccia indietro esce dal profilo invece di ripercorrere gli ordini scelti. Su Android: il cambio d'ordine è stato della schermata, non una nuova destinazione nel back stack.

---

## 5. Card delle note: voto e numero di voti

Con gli ordini per voto non basta mostrare la media: una nota con 4,6 può stare sopra una con 5,0 perché ha molti più voti. Per questo la card mostra accanto alla stella anche il **numero di voti**.

| Situazione | Accanto alla stella | Etichetta per l'accessibilità (e tooltip) |
|---|---|---|
| Con voti | `4,6 (40)` | "4,6 su 5 · 40 voti" / "4.6 out of 5 · 40 ratings" |
| Un solo voto | `5,0 (1)` | "5,0 su 5 · 1 voto" / "5.0 out of 5 · 1 rating" |
| Senza voti | `–` (stella attenuata) | "Nessun voto" / "No ratings" |

- **Numero di voti e media:** `no_of_ratings` e `avg_rating` della nota.
- **Senza voti:** quando `no_of_ratings` è 0 e anche `avg_rating` è 0.
- **Formato della media:** sempre **un decimale**, con il separatore della lingua: `4,6` in italiano, `4.6` in inglese; `5` diventa `5,0`. Sul web lo fa `TranslatorService.formatRating`. Su Android:

```kotlin
fun formatRating(value: Double?, locale: Locale): String =
    NumberFormat.getNumberInstance(locale).apply {
        minimumFractionDigits = 1
        maximumFractionDigits = 1
    }.format(value ?: 0.0)
```

---

## 6. Link dall'esterno

Il sito dichiara l'app Android per i link (`src/.well-known/assetlinks.json`, pacchetto `com.test.cnouleg`). Se l'app apre i link del sito, deve accettare anche `sort` nella query:

- `https://<sito>/?q=analisi&sort=rating` → ricerca con quell'ordine;
- `https://<sito>/user/<id>?sort=title` → profilo con quell'ordine.

Il valore passa sempre da `NoteSort.parse`: un valore sconosciuto o assente vale `recent`, mai un errore.

---

## 7. Casi da verificare

| Azione | Atteso |
|---|---|
| Ricerca senza scelta | richiesta **senza** `sort`; icona del colore normale |
| Scelta "Voto migliore" | richiesta con `&sort=rating`; icona colorata; lista in cima |
| Ritorno a "Più recenti" | richiesta senza `sort`; icona di nuovo normale |
| Scelta dell'ordine già attivo | nessuna richiesta |
| Con ordine `title`, aggiunta o rimozione di un filtro | l'ordine resta `title` |
| Con ordine `title`, "Togli tutti" i filtri | restano testo cercato e ordine |
| Badge dei filtri con ordine non predefinito | non cambia |
| Rotazione dello schermo o ritorno all'app | stesso ordine e stessa lista |
| Profilo: cambi d'ordine rapidi (`rating`, poi subito `title`) | si vede la lista di `title`, mai quella di `rating` arrivata dopo |
| Profilo: indietro dopo aver cambiato ordine più volte | si esce dal profilo |
| Link con `sort=pippo` | ordine `recent`, nessun errore |
| Card con `avg_rating` 4.6 e `no_of_ratings` 40, in italiano | `4,6 (40)` |
| Card con un solo voto da 5 | `5,0 (1)`, etichetta "1 voto" |
| Card senza voti | `–`, etichetta "Nessun voto" |

---

## 8. Dove guardare nel client web

| File | Contenuto |
|---|---|
| `src/app/cnou-leg-api.service.ts` | `NoteSort`, `NOTE_SORTS`, `DEFAULT_NOTE_SORT`, `parseNoteSort`, `sortParam`, `getArticles`, `getArticlesByUserId` |
| `src/app/note-sort/` | selettore: icona con menu (`compact`, ricerca) e pillola (profilo) |
| `src/app/search/search.component.ts` | `sort` letto dall'URL, `setSort`, separato dai filtri |
| `src/app/user/user.component.ts` | ordine letto prima del caricamento, `loadNotes` che annulla la richiesta precedente, `setSort` con `replaceUrl` |
| `src/app/note-card/note-card.component.ts` | `ratingValue`, `ratingCount`, `ratingLabel` |
| `src/app/translator.service.ts` | etichette `sortBy`, `sort_*`, `ratingOutOfFive`, `ratingsCount`, `ratingsCountOne`, `noRatings`; `formatRating` |
| `src/styles.scss` | stili globali del pannello e del menu (`note-sort-panel`, `note-sort-menu`) |
| `src/api-docs/openapi.yaml` | `GET /api/notes`: parametro `sort`, voto ponderato, errore 400 |
