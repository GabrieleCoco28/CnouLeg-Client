# Handoff: diagrammi Mermaid (dal client web all'app Android)

Questo documento spiega come il client web di CnouLeg mostra i diagrammi Mermaid delle note e come portare lo stesso risultato nell'app Android. L'obiettivo è che un diagramma si veda uguale sulle due piattaforme.

Il server non è coinvolto. Una nota contiene solo il testo markdown con i blocchi ```` ```mermaid ````, e tutto quello che segue avviene nel client.

---

## 1. In breve

- Il web usa **Mermaid 13 così com'è**: nessuno stile o tema personalizzato, nessuna correzione agli SVG. Si usano i temi di Mermaid: `default` con il tema chiaro dell'app, `dark` con quello scuro.
- Sopra Mermaid il web aggiunge solo queste cose, che non cambiano il disegno:
  1. la scelta del tema e il nuovo disegno quando l'utente cambia tema;
  2. l'attesa della fine del disegno prima di mostrare la nota;
  3. lo **zoom con trascinamento**, che Mermaid non ha;
  4. le **icone** con la sintassi standard di Mermaid (`fa:fa-car`, `icon: "logos:aws"`, `::icon(mdi:fire)`, icone dei `treeView`), grazie al plugin ufficiale `@mermaid-js/plugin-icons` e a cinque pacchetti di icone.
- Su Android non esiste un renderer Mermaid nativo. La strada consigliata è **mostrare la nota in una WebView** con lo stesso `mermaid.min.js` del web, più un piccolo modulo (34 KB) compilato dal codice web per queste aggiunte. I pacchetti di icone sono file a parte che la WebView carica solo quando un diagramma li usa.
- Gli asset si generano dal repository web con uno script (sezione 3 e appendici). Ho provato lo script con tutti i 37 modelli dell'editor a 390 px di larghezza, in tema scuro e chiaro.
- L'app deve fare quattro cose:
  1. produrre `<div class="mermaid">` con il sorgente **come testo**;
  2. caricare gli asset;
  3. chiamare `CnouLegMermaid.render(root, { theme, lang })`;
  4. mostrare la nota solo quando la promessa si risolve.

---

## 2. Perché una WebView

Mermaid è JavaScript: analizza il sorgente, misura il testo e produce un SVG. Non ne esiste un port nativo, e riscriverlo non ha senso. In una WebView con lo stesso `mermaid.min.js` i diagrammi escono identici a quelli del web.

Il bundle **non copia** i file del web: li importa e li compila (`src/app/mermaid-config.ts`, `src/app/mermaid-zoom.ts`). Se cambiano, si rilancia lo script.

---

## 3. Gli asset

### 3.1 Come si generano

1. Nel repository web si aggiungono i due file delle appendici:
   - `scripts/android-mermaid/mermaid-android.ts` (appendice A);
   - `scripts/android-mermaid/build.mjs` (appendice B).

   Usano `esbuild` e `sass`, che il progetto Angular ha già in `node_modules`.
2. Si lancia:

   ```
   npm ci --legacy-peer-deps
   node scripts/android-mermaid/build.mjs
   ```

   `--legacy-peer-deps` serve perché il progetto ha già un conflitto di peer dependency che non riguarda Mermaid: `ngx-markdown` 22 chiede `marked` 17 o 18, il progetto usa la 16.
3. Si copia il contenuto di `dist/android-mermaid/`, **compresa la cartella `chunks/`**, in `app/src/main/assets/cnouleg/` del progetto Android. `dist/` è già in `.gitignore`.

| File | Dimensione | Contenuto |
|---|---|---|
| `mermaid.min.js` | 2,6 MB | Mermaid 13, la stessa versione di `package.json` del web |
| `cnouleg-mermaid.js` | 34 KB | Modulo ES con tema, attesa del disegno, zoom e plugin delle icone del web |
| `chunks/` | 13,7 MB in tutto | Pacchetti di icone (sezione 6.5), più alcuni pezzi piccoli del plugin. I nomi contengono un hash che cambia a ogni build: si copia la cartella intera, sostituendo la vecchia |
| `cnouleg-markdown.css` | 16 KB | Variabili dei due temi (`body.light-theme`, `body.dark-theme`) e stile del markdown sotto `.cnouleg-markdown`, compreso il riquadro dei diagrammi e i pulsanti dello zoom |
| `mermaid-templates.json` | 14 KB | I 37 modelli del menu dell'editor, con etichette italiane e inglesi (sezione 7) |

### 3.2 Quando rigenerarli

- Quando cambia la versione di `mermaid`, di `@mermaid-js/plugin-icons` o di un pacchetto `@iconify-json/*` in `package.json`.
- Quando cambia uno di questi file:
  - `mermaid-config.ts`, `mermaid-zoom.ts`;
  - `_markdown-content.scss`, oppure le variabili `--md-*` di `styles.scss`;
  - `markdown-editor/mermaid-templates.ts`.

---

## 4. L'HTML che l'app deve produrre

Ogni blocco recintato con info `mermaid` (```` ``` ```` oppure `~~~`, anche dentro una citazione o un callout `>`) diventa:

```html
<div class="mermaid">SORGENTE CON ESCAPE HTML</div>
```

Tutto il markdown sta dentro un contenitore `<div class="cnouleg-markdown" id="root">`.

**Il sorgente va inserito come testo, con l'escape**:

| Carattere | Diventa |
|---|---|
| `&` | `&amp;` |
| `<` | `&lt;` |
| `>` | `&gt;` |
| `"` | `&quot;` |
| `'` | `&#39;` |

Se il sorgente entrasse come HTML, il browser lo interpreterebbe. Per esempio `<<interface>>` di un diagramma delle classi o `<<choice>>` di un diagramma di stato sparirebbero.

Dentro le etichette Mermaid interpreta comunque l'HTML: `A["a<b"]` mostra solo `a`, sul web come su Android. Per scrivere un `<` nell'etichetta si usa `#lt;`, come prevede la sintassi di Mermaid. Mermaid legge il contenuto del div e decodifica le entità, quindi riceve il sorgente originale. Sul web lo fa `createMarkdownRenderer` in `src/app/markdown-sanitizer.ts`.

Il riconoscimento usa solo la prima parola dell'info string, come marked: ```` ```mermaid title ```` è ancora un diagramma.

Se nella stessa pagina si usa KaTeX auto-render, deve ignorare i blocchi Mermaid con `ignoredClasses: ['mermaid']`. Altrimenti il `$` di `UpdateLayoutConfig($c4ShapeInRow=...)` diventa una formula e il C4 non è più valido.

### 4.1 Con commonmark-java (o Markwon)

Se il markdown viene convertito in HTML con commonmark-java, si registra un renderer per i `FencedCodeBlock`:

```kotlin
class MermaidAwareCodeRenderer(context: HtmlNodeRendererContext) : NodeRenderer {
    private val html = context.writer

    override fun getNodeTypes(): Set<Class<out Node>> = setOf(FencedCodeBlock::class.java)

    override fun render(node: Node) {
        val block = node as FencedCodeBlock
        val lang = block.info.trim().substringBefore(' ')
        if (lang == "mermaid") {
            html.raw("<div class=\"mermaid\">${escapeHtml(block.literal)}</div>\n")
        } else {
            // Stesso HTML del renderer predefinito
            val cls = if (lang.isNotEmpty()) " class=\"language-${escapeHtml(lang)}\"" else ""
            html.raw("<pre><code$cls>${escapeHtml(block.literal)}</code></pre>\n")
        }
    }
}

fun escapeHtml(text: String): String = buildString(text.length) {
    for (c in text) when (c) {
        '&' -> append("&amp;"); '<' -> append("&lt;"); '>' -> append("&gt;")
        '"' -> append("&quot;"); '\'' -> append("&#39;"); else -> append(c)
    }
}

val renderer = HtmlRenderer.builder()
    .nodeRendererFactory { MermaidAwareCodeRenderer(it) }
    .build()
```

Se invece la nota è già disegnata in una WebView con marked, come sul web, basta usare lo stesso renderer di `markdown-sanitizer.ts`.

---

## 5. La WebView

### 5.1 Impostazioni

| Impostazione | Valore | Perché |
|---|---|---|
| `javaScriptEnabled` | `true` | Mermaid |
| `setSupportZoom` / `builtInZoomControls` | `false` | Il pizzico deve arrivare ai diagrammi, non ingrandire la pagina |
| Caricamento degli asset | `WebViewAssetLoader` (`androidx.webkit`) | Origine `https://` sicura, senza `allowFileAccess` |
| `setAlgorithmicDarkeningAllowed` | `false` (Android 13+) | Il tema scuro lo gestisce il CSS. Lo scurimento automatico lo invertirebbe una seconda volta |
| Link nei diagrammi | `shouldOverrideUrlLoading` → browser esterno | Con `securityLevel: 'strict'` i `click` di Mermaid aprono solo URL, nessuno script |

Conviene **una sola WebView per tutta la nota**, che scorre da sola:

- lo zoom dei diagrammi decide da solo quando un dito sposta il diagramma e quando scorre la pagina (sezione 6.3);
- dentro un `NestedScrollView` o una `LazyColumn` quel gesto sarebbe conteso con il contenitore nativo.

`mermaid.min.js` pesa 2,6 MB. Conviene tenere viva la WebView, o prepararne una in anticipo, invece di crearne una nuova per ogni nota.

`cnouleg-mermaid.js` è un **modulo ES** (`<script type="module">`). Per questo serve l'origine `https://` del `WebViewAssetLoader`: da `file://` i moduli non si caricano. Il loader deve servire i `.js` con il tipo `text/javascript`, altrimenti la WebView rifiuta il modulo e i pacchetti di icone (da verificare sul dispositivo, sezione 9).

### 5.2 Codice

```kotlin
private const val ASSETS = "https://appassets.androidplatform.net/assets/cnouleg"
private const val RENDER_TIMEOUT_MS = 10_000L   // come il web (note.component.ts)

class NoteWebView(private val webView: WebView, context: Context) {
    private val assetLoader = WebViewAssetLoader.Builder()
        .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
        .build()
    private var onShown: (() -> Unit)? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    init {
        webView.settings.apply {
            javaScriptEnabled = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            allowFileAccess = false
            allowContentAccess = false
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView.settings, false)
        }
        webView.addJavascriptInterface(Bridge(), "CnouLegAndroid")
        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                view.context.startActivity(Intent(Intent.ACTION_VIEW, request.url))
                return true
            }
        }
    }

    /** Mostra la nota: la WebView resta invisibile finché i diagrammi non sono pronti. */
    fun show(noteHtml: String, theme: String /* "light" | "dark" */, lang: String /* "it" | "en" */, shown: () -> Unit) {
        webView.visibility = View.INVISIBLE
        onShown = shown
        // Come sul web: oltre il limite la nota si mostra comunque
        mainHandler.postDelayed(::reveal, RENDER_TIMEOUT_MS)
        val page = """
            <!DOCTYPE html><html><head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <link rel="stylesheet" href="$ASSETS/cnouleg-markdown.css">
            <script src="$ASSETS/mermaid.min.js"></script>
            <script type="module" src="$ASSETS/cnouleg-mermaid.js"></script>
            </head><body class="$theme-theme">
            <div class="cnouleg-markdown" id="root">$noteHtml</div>
            <!-- type="module": parte dopo cnouleg-mermaid.js, che è un modulo -->
            <script type="module">
              CnouLegMermaid.render(document.getElementById('root'), { theme: '$theme', lang: '$lang' })
                .then(() => CnouLegAndroid.onRendered());
            </script>
            </body></html>
        """.trimIndent()
        webView.loadDataWithBaseURL("https://appassets.androidplatform.net/", page, "text/html", "utf-8", null)
    }

    /** Cambio di tema: ridisegna i diagrammi con l'altro tema di Mermaid, senza ricaricare la pagina. */
    fun setTheme(theme: String, lang: String) {
        webView.evaluateJavascript(
            "CnouLegMermaid.render(document.getElementById('root'), { theme: '$theme', lang: '$lang' })", null
        )
    }

    private fun reveal() {
        mainHandler.removeCallbacksAndMessages(null)
        if (webView.visibility == View.VISIBLE) return
        webView.visibility = View.VISIBLE
        onShown?.invoke()
    }

    private inner class Bridge {
        // Chiamato su un thread della WebView, non su quello principale
        @JavascriptInterface
        fun onRendered() = mainHandler.post(::reveal)
    }
}
```

`noteHtml` deve già essere passato dalla sanitizzazione dell'HTML delle note. Lo stesso vale sul web, dove ci pensa DOMPurify (vedi l'handoff degli allegati).

### 5.3 Attenzione: diagrammi in una vista nascosta

Lo zoom misura il riquadro di ogni diagramma. Se il contenitore è largo 0 (WebView `GONE`, scheda dell'anteprima nascosta), lo zoom non si aggiunge e aspetta il prossimo disegno.

- Si chiama `render` **quando la WebView ha già una larghezza**. `INVISIBLE` va bene, `GONE` no.
- Se la vista era nascosta, si richiama `render` quando torna visibile. Sul web l'editor fa lo stesso: ridisegna l'anteprima quando si passa da "scrivi" ad "anteprima".

---

## 6. Cosa fa il bundle

Questa parte serve per capire cosa si vede e per verificarlo. Non va riscritto niente: lo fa già il codice del web dentro `cnouleg-mermaid.js`.

### 6.1 Configurazione di Mermaid

Sul web: `getMermaidOptions(theme)` in `mermaid-config.ts`. Sono le uniche opzioni passate a Mermaid; tutto il resto è il comportamento predefinito di Mermaid 13.

| Opzione | Valore | Perché |
|---|---|---|
| `theme` | `default` nel tema chiaro dell'app, `dark` in quello scuro | I due temi di Mermaid 13 |
| `startOnLoad` | `false` | Il bundle globale di Mermaid 13 disegnerebbe da solo i `.mermaid` della pagina appena si carica, prima che `render` ne conservi il sorgente |
| `securityLevel` | `strict` | Niente script dai diagrammi |

`setupMermaid` (in `mermaid-config.ts`) avvolge anche `mermaid.run`:
- conta i disegni in corso, così `whenMermaidIdle()` sa quando hanno finito tutti;
- passa `suppressErrors: true`, così un diagramma sbagliato mostra il suo errore senza far fallire tutta la chiamata.

### 6.2 Temi

- Il tema arriva da `render(root, { theme })`. Il bundle mette anche `light-theme` o `dark-theme` sul `body`, perché le variabili CSS `--md-*` (colori dei pulsanti dello zoom) sono legate a quella classe.
- **Al cambio di tema i diagrammi vanno ridisegnati**: i colori sono scritti dentro gli SVG. Si richiama `render` con il nuovo tema (`setTheme` in 5.2). Il bundle conserva il sorgente originale di ogni blocco, quindi funziona anche se il div contiene già l'SVG.

### 6.3 Zoom e trascinamento

Sul web: `mermaid-zoom.ts`. Vale per ogni diagramma, tranne i messaggi d'errore.

- Il diagramma parte intero, adattato alla larghezza della nota. Si ingrandisce con translate + scale dentro il riquadro `div.mermaid`, che taglia ciò che esce.
- **Pulsanti** `+`, `−` e ripristino in alto a destra. Su touch sono sempre visibili (`@media (hover: none)`). Etichette: "Ingrandisci", "Riduci", "Ripristina la vista" / "Zoom in", "Zoom out", "Reset view", scelte con `lang`.
- **Due dita**: pizzico, con il punto tra le dita fermo. Se si alza un dito si continua a spostare con l'altro.
- **Un dito**: sposta il diagramma **solo se in quella direzione c'è altro da vedere**, altrimenti la pagina scorre normalmente. Per questo la WebView deve scorrere da sola (5.1).
- Alla fine di uno spostamento il tocco non apre i link del diagramma.
- Il riquadro di un diagramma largo e basso diventa abbastanza alto da poterlo ingrandire: alto come il diagramma al 65% della sua larghezza piena, al massimo 400 px e il 60% dello schermo. Su un telefono un Gantt alto 44 px riceve un riquadro di 120 px.

| Costante | Valore |
|---|---|
| Zoom massimo | 8×, o il doppio della dimensione piena se è di più |
| Zoom minimo | il diagramma intero |
| Ogni pulsante | ×1,5 / ÷1,5, con animazione di 200 ms |
| Soglia prima che un dito sposti o scorra | 8 px |

Attenzione: anche l'SVG disegnato da Mermaid 13 ha la classe `mermaid`. Il bundle e il CSS cercano quindi sempre `div.mermaid`, il blocco, e non `.mermaid`.

### 6.4 Errori

Un sorgente sbagliato mostra il messaggio di Mermaid ("Syntax error in text", con riga, colonna e cosa si aspettava). Gli altri diagrammi della nota restano validi. Il messaggio non ha lo zoom.

### 6.5 Icone

Il bundle globale di Mermaid 13 non disegna icone: servono il plugin ufficiale `@mermaid-js/plugin-icons` e i pacchetti di icone (formato Iconify). Sul web `setupMermaid` registra il plugin e cinque pacchetti, con i nomi usati nella documentazione di Mermaid. Gli autori delle note scrivono quindi la sintassi standard:

```
flowchart LR
  A[fa:fa-car Auto] --> B@{ icon: "logos:aws", form: "rounded", label: "Deploy" }
```

| Nome nel diagramma | Pacchetto npm | Peso nel bundle Android |
|---|---|---|
| `material-icon-theme` (icone di file e cartelle dei `treeView`) | `@iconify-json/material-icon-theme` | 836 KB |
| `logos` (loghi di aziende e tecnologie) | `@iconify-json/logos` | 8,4 MB |
| `fa` (Font Awesome 6, solid) | `@iconify-json/fa6-solid` | 832 KB |
| `fab` (Font Awesome 6, marchi) | `@iconify-json/fa6-brands` | 484 KB |
| `mdi` (Material Design Icons) | `@iconify-json/mdi` | 3,1 MB |

- Un pacchetto si carica **solo la prima volta che un diagramma lo usa**: una nota senza icone non ne legge nessuno. Per questo nel bundle Android ogni pacchetto è un file a parte in `chunks/`.
- `render` aspetta anche il caricamento dei pacchetti: quando la promessa si risolve, le icone sono già disegnate.
- Esempio di `treeView` con le icone dei file (`.txt: none` toglie l'icona):

  ```
  ---
  config:
    treeView:
      showIcons: true
      defaultIconPack: material-icon-theme
      filenameIcons:
        Dockerfile: docker
      extensionIcons:
        .ts: typescript
        .tsx: react-ts
        .txt: none
  ---
  treeView-beta
      my-project/
          src/
              App.tsx
              utils.ts
          Dockerfile
          notes.txt
          README.md
  ```

- Un'icona che non esiste nel pacchetto non blocca il diagramma: Mermaid scrive un avviso nella console e mette la sua icona di ripiego.

---

## 7. Editor

### 7.1 Menu dei modelli

Nella barra dell'editor c'è un pulsante "Diagramma Mermaid" / "Mermaid diagram" (icona Material Symbols `schema`, versione rounded). Apre un menu con cinque sottomenu. I sorgenti completi sono in `mermaid-templates.json`:

```json
[{ "icon": "account_tree", "label": { "it": "Flussi e processi", "en": "Flows and processes" },
   "templates": [{ "id": "flowchart", "icon": "account_tree",
                   "label": { "it": "Diagramma di flusso", "en": "Flowchart" },
                   "source": "flowchart TD\n    A[Start] --> B{Condition}\n ..." }, ...] }, ...]
```

| Gruppo (icona) | Modelli (`id`) |
|---|---|
| Flussi e processi (`account_tree`) | `flowchart`, `flowchart_lr`, `sequence`, `zenuml`, `state`, `journey`, `swimlane`, `agentflow`, `eventmodeling` |
| Grafici (`bar_chart`) | `pie`, `xychart`, `radar`, `sankey`, `quadrant`, `treemap`, `venn` |
| Strutture e sistemi (`widgets`) | `mindmap`, `class`, `er`, `c4`, `c4beta`, `architecture`, `block`, `packet`, `requirement`, `usecase`, `gitgraph`, `treeview`, `railroad` |
| Pianificazione e strategia (`event`) | `gantt`, `timeline`, `kanban`, `ishikawa`, `wardley`, `cynefin` |
| Dati (`data_object`) | `json`, `yaml` |

### 7.2 Inserimento

Sul web: `insertMermaid` in `markdown-editor.component.ts`.

```kotlin
fun insertMermaid(text: String, selStart: Int, selEnd: Int, templateSource: String): Triple<String, Int, Int> {
    val before = text.substring(0, selStart)
    val after = text.substring(selEnd)
    val prefix = when {
        before.isEmpty() || before.endsWith("\n\n") -> ""
        before.endsWith("\n") -> "\n"
        else -> "\n\n"
    }
    val suffix = when {
        after.startsWith("\n\n") -> ""
        after.startsWith("\n") -> "\n"
        else -> "\n\n"
    }
    // Testo selezionato = corpo del diagramma, altrimenti il modello
    val diagram = text.substring(selStart, selEnd).trim().ifEmpty { templateSource }
    val block = "$prefix```mermaid\n$diagram\n```$suffix"
    val bodyStart = before.length + prefix.length + "```mermaid\n".length
    // Nuovo testo e corpo del diagramma selezionato, pronto da riscrivere
    return Triple(before + block + after, bodyStart, bodyStart + diagram.length)
}
```

- Il blocco è sempre separato dal testo intorno da una riga vuota.
- Dopo l'inserimento il **corpo del diagramma resta selezionato**.
- Dentro un blocco ```` ``` ```` l'invio non continua elenchi o citazioni: mantiene solo il rientro della riga.

### 7.3 Anteprima

L'anteprima usa la stessa WebView e lo stesso `render` della nota. A ogni modifica (con un debounce) si sostituisce il contenuto di `#root` e si richiama `render`: i nuovi blocchi vengono letti da capo. Se l'anteprima era nascosta, vale la sezione 5.3.

---

## 8. Esportazione in PDF

Sul web la nota si stampa con "Salva come PDF" del browser. Diagrammi, formule e codice restano come in pagina, nel tema in uso, e i pulsanti dello zoom spariscono (`@media print`, già nel CSS degli asset).

Su Android l'equivalente è:

```kotlin
val printManager = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
printManager.print(title, webView.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
```

La stampa va lanciata dopo `onRendered`.

---

## 9. Casi da verificare

La colonna "Prototipo" riporta il risultato della prova degli asset in Chrome headless, 390×844 con touch: tutti i 37 modelli dell'editor, un diagramma sbagliato, un diagramma delle classi con `<<interface>>` e un'etichetta con `&`. Va ripetuta su un dispositivo vero.

| Caso | Atteso | Prototipo |
|---|---|---|
| Tutti i modelli dell'editor, tema scuro | Disegnati con il tema `dark` di Mermaid, con i pulsanti di zoom | Sì: 37 modelli su 37 disegnati con lo zoom, nessuno scorrimento orizzontale della pagina |
| Stessa pagina, poi `render` in tema chiaro | Ridisegnati con il tema `default`, `body.light-theme` | Sì. Sfondo dei blocchi da `#23254a` a `#f0f1fe`, etichette dei pulsanti da "Ingrandisci" a "Zoom in" |
| Diagramma con errore di sintassi | Messaggio di Mermaid, gli altri intatti | Sì |
| Diagramma delle classi con `<<interface>>` | Stereotipo visibile | Sì (sorgente con l'escape della sezione 4). Da riprovare con l'escape Kotlin |
| Etichetta con `&` | `&` visibile | Sì |
| Icone: il `treeView` della sezione 6.5, `fa:fa-car`, `logos:aws`, `::icon(mdi:fire)`, `::icon(fa fa-book)` | Icone disegnate; si scaricano solo `material-icon-theme`, `fa6-solid`, `logos` e `mdi` | Sì, con gli asset serviti in http da un server locale |
| Icone sul dispositivo, dal `WebViewAssetLoader` | Come sopra, nessun errore "Failed to fetch dynamically imported module" nella console | Da provare sul dispositivo |
| Pizzico su un diagramma | Zoom attorno al punto tra le dita, la pagina non si ingrandisce | Da provare sul dispositivo |
| Un dito in verticale su un diagramma non ingrandito | Scorre la pagina | Da provare sul dispositivo |
| Un dito su un diagramma ingrandito | Sposta il diagramma, finché c'è altro da vedere | Da provare sul dispositivo |
| Cambio di tema dell'app con una nota aperta | Diagrammi ridisegnati, nessun ricaricamento | Da provare sul dispositivo |
| Nota con un diagramma lentissimo o bloccato | La nota si mostra comunque dopo 10 s | Da provare sul dispositivo |
| Tema scuro di sistema su Android 13+ | Colori uguali al web, nessuna doppia inversione | Da provare sul dispositivo |

---

## 10. Limiti noti (uguali al web)

- I **messaggi d'errore** non hanno lo zoom.
- Le **icone** funzionano solo con i cinque pacchetti della sezione 6.5. Un pacchetto diverso (per esempio `@iconify-json/simple-icons`) va aggiunto in `ICON_PACKS` di `mermaid-config.ts`, e poi negli asset rigenerando.
- `mermaid.min.js` pesa 2,6 MB: la prima apertura di una WebView nuova lo deve leggere tutto (vedi 5.1).
- I pacchetti di icone aggiungono circa 13,7 MB agli asset dell'APK. Se è troppo, l'unico che pesa davvero è `logos` (8,4 MB): toglierlo vuol dire che i diagrammi con `logos:` mostrano l'icona di ripiego su Android ma non sul web.

---

## 11. Dove guardare nel client web

| Argomento | File |
|---|---|
| Opzioni di Mermaid, tema, attesa dei disegni, plugin e pacchetti di icone (`ICON_PACKS`) | `src/app/mermaid-config.ts` |
| Zoom e trascinamento | `src/app/mermaid-zoom.ts` |
| Sorgente come testo | `createMarkdownRenderer` in `src/app/markdown-sanitizer.ts` |
| Stile del riquadro e dei pulsanti | `src/app/_markdown-content.scss` (sezione `--- Mermaid ---`) |
| Pagina della nota (tema, attesa, PDF) | `src/app/note/note.component.ts` |
| Editor (menu, inserimento, anteprima) | `src/app/markdown-editor/` |

---

## Appendice A: `scripts/android-mermaid/mermaid-android.ts`

```ts
/**
 * Bundle dei diagrammi Mermaid per la WebView dell'app Android.
 *
 * Riusa i file del client web, senza copiarli: tema di Mermaid scelto in base al
 * tema dell'app, attesa della fine del disegno, zoom e trascinamento.
 * Va caricato DOPO mermaid.min.js (stessa versione del web), come modulo:
 * <script type="module">. I pacchetti di icone sono file a parte (chunks/).
 *
 * API esposta: window.CnouLegMermaid.render(root, { theme, lang })
 */
import { getMermaidOptions, MermaidTheme, setupMermaid, whenMermaidIdle } from '../../src/app/mermaid-config';
import { MermaidZoomLabel, observeMermaidZoom } from '../../src/app/mermaid-zoom';

declare const mermaid: {
  initialize: (config: object) => void;
  run: (options: { nodes: Element[] }) => Promise<void>;
};

type Lang = 'it' | 'en';

/** Stesse etichette di diagramZoomIn/Out/Reset nel TranslatorService del web */
const LABELS: Record<Lang, Record<MermaidZoomLabel, string>> = {
  it: { diagramZoomIn: 'Ingrandisci', diagramZoomOut: 'Riduci', diagramZoomReset: 'Ripristina la vista' },
  en: { diagramZoomIn: 'Zoom in', diagramZoomOut: 'Zoom out', diagramZoomReset: 'Reset view' },
};

const sources = new WeakMap<Element, string>();
let stopZoom: (() => void) | null = null;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Disegna (o ridisegna, per esempio al cambio di tema) tutti i blocchi
 * <div class="mermaid"> dentro root. Si risolve quando i diagrammi sono
 * disegnati e hanno lo zoom: solo allora la nota va mostrata.
 */
async function render(root: HTMLElement, options: { theme: MermaidTheme; lang: Lang }): Promise<void> {
  // Il tema si legge dalla classe del body, come sul web (variabili --md-* dei pulsanti dello zoom)
  document.body.classList.toggle('light-theme', options.theme === 'light');
  document.body.classList.toggle('dark-theme', options.theme === 'dark');

  stopZoom?.();
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('div.mermaid'));
  for (const node of nodes) {
    // Il sorgente originale si conserva: al cambio di tema il div contiene già l'SVG
    if (!sources.has(node)) sources.set(node, node.textContent ?? '');
    node.removeAttribute('data-processed');
    node.textContent = sources.get(node)!;
  }

  mermaid.initialize(getMermaidOptions(options.theme));
  const labels = LABELS[options.lang] ?? LABELS.en;
  stopZoom = observeMermaidZoom(root, (key) => labels[key]);
  // Un diagramma sbagliato mostra il suo errore, gli altri restano validi (setupMermaid)
  await mermaid.run({ nodes });
  await whenMermaidIdle();
  // Lo zoom si aggiunge in un requestAnimationFrame
  await nextFrame();
  await nextFrame();
}

// Niente disegno automatico al caricamento e conteggio dei disegni in corso, come sul web
setupMermaid();
(window as unknown as Record<string, unknown>)['CnouLegMermaid'] = { render };
```

Nota sull'ultima parte: `setupMermaid` disattiva `startOnLoad`. Senza, Mermaid disegnerebbe da solo i `.mermaid` della pagina appena si carica, prima di `render`. Il bundle leggerebbe allora come sorgente il contenuto dell'SVG già disegnato, e nessun diagramma verrebbe più mostrato. È successo nella prima prova del prototipo.

## Appendice B: `scripts/android-mermaid/build.mjs`

```js
// Prepara gli asset dei diagrammi per la WebView Android.
//
//   node scripts/android-mermaid/build.mjs [cartella di uscita]
//
// Produce, nella cartella di uscita (di default dist/android-mermaid):
// - mermaid.min.js        Mermaid, la stessa versione del web (package.json)
// - cnouleg-mermaid.js    modulo ES: tema, attesa del disegno, zoom e icone del web (mermaid-android.ts)
// - chunks/               pacchetti di icone e pezzi del plugin, caricati solo quando servono
// - cnouleg-markdown.css  stile del markdown e del riquadro dei diagrammi, temi chiaro e scuro
// - mermaid-templates.json  modelli di diagrammi del menu dell'editor

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import * as sass from 'sass';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.CNOULEG_ROOT ?? path.resolve(HERE, '../..');
const OUT = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist/android-mermaid'));
fs.mkdirSync(OUT, { recursive: true });

// 1. Mermaid
fs.copyFileSync(path.join(ROOT, 'node_modules/mermaid/dist/mermaid.min.js'), path.join(OUT, 'mermaid.min.js'));

// 2. Codice del web, come modulo ES: i pacchetti di icone restano file a parte
//    (chunks/) che la WebView scarica solo quando un diagramma li usa
fs.rmSync(path.join(OUT, 'chunks'), { recursive: true, force: true });
await esbuild.build({
  entryPoints: { 'cnouleg-mermaid': path.join(HERE, 'mermaid-android.ts') },
  bundle: true,
  format: 'esm',
  splitting: true,
  minify: true,
  target: 'chrome90',
  outdir: OUT,
  chunkNames: 'chunks/[name]-[hash]',
  logLevel: 'warning',
});

// 3. CSS: variabili dei due temi (da styles.scss) + mixin del markdown sotto .cnouleg-markdown
const styles = fs.readFileSync(path.join(ROOT, 'src/styles.scss'), 'utf8');
const themeVars = (selector) => {
  const start = styles.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`${selector} non trovato in styles.scss`);
  const lines = [];
  let depth = 0;
  for (const line of styles.slice(start).split('\n')) {
    // Solo le variabili del blocco principale, non quelle delle regole annidate
    if (depth === 1 && /^\s*--[\w-]+\s*:/.test(line)) lines.push(line.trim());
    depth += (line.match(/{/g) ?? []).length - (line.match(/}/g) ?? []).length;
    if (depth === 0 && lines.length) break;
  }
  return `${selector} {\n  ${lines.join('\n  ')}\n}\n`;
};
const markdown = sass.compileString('@use "markdown-content" as md;\n.cnouleg-markdown { @include md.markdown-content; }', {
  loadPaths: [path.join(ROOT, 'src/app')],
  style: 'compressed',
}).css;
fs.writeFileSync(
  path.join(OUT, 'cnouleg-markdown.css'),
  themeVars('body.light-theme') + themeVars('body.dark-theme') + markdown
);

// 4. Modelli di diagrammi dell'editor, con le etichette italiane e inglesi del TranslatorService
const bundled = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/app/markdown-editor/mermaid-templates.ts')],
  bundle: true,
  format: 'esm',
  write: false,
});
const { MERMAID_TEMPLATE_GROUPS } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);
const translator = fs.readFileSync(path.join(ROOT, 'src/app/translator.service.ts'), 'utf8');
const label = (key) => {
  const m = new RegExp(`\\b${key}: \\{\\s*it: ('[^']*'|"[^"]*"),\\s*en: ('[^']*'|"[^"]*")`).exec(translator);
  if (!m) throw new Error(`Etichetta ${key} non trovata in translator.service.ts`);
  return { it: m[1].slice(1, -1), en: m[2].slice(1, -1) };
};
const templates = MERMAID_TEMPLATE_GROUPS.map((group) => ({
  icon: group.icon,
  label: label(group.label),
  templates: group.templates.map((t) => ({ id: t.id, icon: t.icon, label: label(t.label), source: t.source })),
}));
fs.writeFileSync(path.join(OUT, 'mermaid-templates.json'), JSON.stringify(templates, null, 2));

const kb = (f) => `${Math.round(fs.statSync(f).size / 1024)} KB`;
for (const f of fs.readdirSync(OUT, { recursive: true })) {
  const full = path.join(OUT, f);
  if (fs.statSync(full).isFile()) console.log(f.padEnd(48), kb(full));
}
```
