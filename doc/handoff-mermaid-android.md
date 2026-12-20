# Handoff: diagrammi Mermaid (dal client web all'app Android)

Questo documento spiega come il client web di CnouLeg mostra i diagrammi Mermaid delle note e come portare lo stesso risultato nell'app Android. L'obiettivo è che un diagramma si veda uguale sulle due piattaforme: stesso tema, stesse correzioni, stesso zoom.

Il server non è coinvolto. Una nota contiene solo il testo markdown con i blocchi ```` ```mermaid ````, e tutto quello che segue avviene nel client.

---

## 1. In breve

- Il web usa **Mermaid 12.4.1**, caricato come script globale. Sopra Mermaid ci sono quattro strati:
  1. una configurazione in stile Obsidian, con tema chiaro e scuro;
  2. alcuni ritocchi al sorgente prima del disegno;
  3. circa 1200 righe di correzioni agli SVG dopo il disegno;
  4. lo zoom con trascinamento, più circa 1200 righe di CSS.
- Su Android non esiste un renderer Mermaid nativo. Riscrivere questi strati in Kotlin vorrebbe dire avere due versioni che divergono. La strada consigliata è **mostrare la nota in una WebView e riusare il codice del web compilato in un asset**: una sola fonte, e quando il web cambia basta rigenerare gli asset.
- Gli asset si generano dal repository web con uno script (sezione 3 e appendici). Lo script è già stato provato: ho disegnato tutti i 33 modelli dell'editor a 390 px di larghezza, in tema scuro e chiaro.
- L'app deve fare quattro cose:
  1. produrre `<div class="mermaid">` con il sorgente **come testo**;
  2. caricare gli asset;
  3. chiamare `CnouLegMermaid.render(root, { theme, lang })`;
  4. mostrare la nota solo quando la promessa si risolve.

---

## 2. Perché una WebView

| Cosa fa il web | Dove | Riscrivibile in nativo? |
|---|---|---|
| Disegno dei diagrammi (33 tipi nel menu dell'editor) | Mermaid, JavaScript + DOM + misura del testo | No: non esiste un port |
| Palette Obsidian, opzioni per tipo di diagramma | `src/app/mermaid-obsidian-config.ts` | Sì, ma serve comunque Mermaid |
| Correzioni dopo il disegno (torta, radar, timeline, C4…) | `src/app/mermaid-pie-layout.ts` (1191 righe) | No: lavorano sul DOM SVG |
| Zoom e trascinamento | `src/app/mermaid-zoom.ts` | Solo dentro la WebView |
| Stile | `src/app/_markdown-obsidian.scss`, variabili `--mm-*` in `src/styles.scss` | Solo come CSS |

Il bundle **non copia** questi file: li importa e li compila. Se un file del web cambia, si rilancia lo script e gli asset si aggiornano.

---

## 3. Gli asset

### 3.1 Come si generano

1. Nel repository web si aggiungono i due file delle appendici:
   - `scripts/android-mermaid/mermaid-android.ts` (appendice A);
   - `scripts/android-mermaid/build.mjs` (appendice B).

   Usano `esbuild` e `sass`, che il progetto Angular ha già in `node_modules`.
2. Si lancia:

   ```
   npm ci
   node scripts/android-mermaid/build.mjs
   ```

3. Si copia il contenuto di `dist/android-mermaid/` in `app/src/main/assets/cnouleg/` del progetto Android. `dist/` è già in `.gitignore`.

| File | Dimensione | Contenuto |
|---|---|---|
| `mermaid.min.js` | 5,6 MB | Mermaid, la stessa versione di `package.json` del web |
| `cnouleg-mermaid.js` | 201 KB | Configurazione, ritocchi, correzioni, zoom e patch dei C4 del web. Contiene anche il pacchetto di icone dei treeView (~160 KB) |
| `cnouleg-markdown.css` | 76 KB | Variabili dei due temi (`body.light-theme`, `body.dark-theme`) e stile Obsidian del markdown sotto `.cnouleg-markdown` |
| `mermaid-templates.json` | 13 KB | I 33 modelli del menu dell'editor, con etichette italiane e inglesi (sezione 7) |

### 3.2 Quando rigenerarli

- Quando cambia la versione di `mermaid` in `package.json`.
- Quando cambia uno di questi file:
  - `mermaid-obsidian-config.ts`, `mermaid-pie-layout.ts`, `mermaid-zoom.ts`;
  - `markdown-rendering.ts` (funzione `prepareMermaidBlocks`);
  - `treeview-icons/*`;
  - `_markdown-obsidian.scss`, oppure le variabili `--obs-*` e `--mm-*` di `styles.scss`;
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

**Non serve** applicare `prepareMermaidBlocks` lato Kotlin: il bundle lo fa da solo su ogni blocco (sezione 6.1).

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

- lo zoom dei diagrammi decide da solo quando un dito sposta il diagramma e quando scorre la pagina (sezione 6.6);
- dentro un `NestedScrollView` o una `LazyColumn` quel gesto sarebbe conteso con il contenitore nativo.

`mermaid.min.js` pesa 5,6 MB. Conviene tenere viva la WebView, o prepararne una in anticipo, invece di crearne una nuova per ogni nota.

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
            <script src="$ASSETS/cnouleg-mermaid.js"></script>
            </head><body class="$theme-theme">
            <div class="cnouleg-markdown" id="root">$noteHtml</div>
            <script>
              CnouLegMermaid.render(document.getElementById('root'), { theme: '$theme', lang: '$lang' })
                .then(() => CnouLegAndroid.onRendered());
            </script>
            </body></html>
        """.trimIndent()
        webView.loadDataWithBaseURL("https://appassets.androidplatform.net/", page, "text/html", "utf-8", null)
    }

    /** Cambio di tema: ridisegna i diagrammi con la nuova palette, senza ricaricare la pagina. */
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

Le correzioni dopo il disegno misurano gli SVG. Se il contenitore è largo 0 (WebView `GONE`, scheda dell'anteprima nascosta), si fermano e aspettano la prossima modifica del DOM, che però non arriva.

- Si chiama `render` **quando la WebView ha già una larghezza**. `INVISIBLE` va bene, `GONE` no.
- Se la vista era nascosta, si richiama `render` quando torna visibile. Sul web l'editor fa lo stesso: ridisegna l'anteprima quando si passa da "scrivi" ad "anteprima".

---

## 6. Cosa fa il bundle (comportamenti da riconoscere)

Questa parte serve per capire cosa si vede e per verificarlo. Non va riscritto niente: lo fa già il codice del web dentro `cnouleg-mermaid.js`.

### 6.1 Ritocchi al sorgente

Sul web: `prepareMermaidBlocks` in `markdown-rendering.ts`. Nel bundle si applica a ogni blocco prima del disegno. Risultati verificati con Node:

| Diagramma | Sorgente dell'autore | Cosa riceve Mermaid |
|---|---|---|
| Mindmap senza layout | `mindmap` | `%%{init: {"layout": "cose-bilkent"}}%%` prima di `mindmap`. La configurazione globale impone `dagre`, che la disegnerebbe come albero dall'alto |
| Mindmap con layout proprio | frontmatter `layout: tidy-tree` | invariato |
| C4 (`C4Context`, `C4Container`, `C4Component`, `C4Dynamic`, `C4Deployment`) | senza `UpdateLayoutConfig` | dopo l'intestazione: `UpdateLayoutConfig($c4ShapeInRow="2", $c4BoundaryInRow="2")`. Di serie Mermaid ne affianca 4, troppo largo per una nota |
| C4 con `UpdateLayoutConfig` | `UpdateLayoutConfig($c4ShapeInRow="3")` | invariato |
| treeView, icona di un altro pacchetto | `App.tsx icon(logos:react)` | `App.tsx icon(cnouleg:react)` |
| treeView, icona sconosciuta | `x.foo icon(mdi:unknown-thing)` | `x.foo` (vale l'icona dell'estensione) |
| treeView, nessuna icona | `y icon()` | invariato |
| treeView, radice `/` esplicita | `/` come prima riga con figli | riga tolta (la radice è implicita) |
| treeView, frontmatter | `defaultIconPack: logos`, `ts: logos:typescript-icon` | `defaultIconPack: cnouleg`, `ts: cnouleg:typescript` |
| Tutti gli altri | — | invariato |

### 6.2 Configurazione di Mermaid

Sul web: `getObsidianMermaidOptions(theme)` in `mermaid-obsidian-config.ts`.

| Opzione | Valore | Note |
|---|---|---|
| `theme` | `dark` / `default` | Più tutte le `themeVariables` della palette (6.3) |
| `layout`, `look` | `dagre`, `classic` | Mermaid 12 userebbe ELK e l'aspetto "neo" |
| `htmlLabels` | `true` | Testo a capo e formattazione nelle etichette |
| `wrap` | `true` | Testo a capo in sequenza e C4. Va messo globale: `c4.wrap` arriva troppo tardi |
| `securityLevel` | `strict` | Niente script dai diagrammi |
| `fontFamily` | `ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif` | Su Android vale Roboto |
| `themeCSS` | peso del testo delle mindmap 500, radice 600 | Deve valere già quando Mermaid misura le etichette |
| `flowchart` | `curve: basis`, `padding: 8`, `minNodeWidth: 0`, `wrappingWidth: 200` | Blocchi larghi quanto il testo, a capo oltre i 200 px |
| `mindmap` | `maxNodeWidth: 200` | |
| `sequence` | `wrap`, `mirrorActors`, `useMaxWidth: false`, `actorMargin: 50`, `messageMargin: 36` | |
| `gantt` | `useWidth: 860`, `barHeight: 24`, `barGap: 6`, `fontSize: 12`, `leftPadding: 90` | |
| `gitGraph` | `rotateCommitLabel: true` | |
| `radar`, `venn` | 380×380, 600×480 | Di serie sono 600 e 800 px |
| `treeView` | `showIcons`, pacchetto `cnouleg`, icone per estensione e per nome di file | Il pacchetto si registra la prima volta che serve |

### 6.3 Temi

| Ruolo | Scuro | Chiaro |
|---|---|---|
| Colori delle serie (blu, arancio, verde, rosso, viola, ciano, giallo, rosa) | `#027aff #e9973f #44cf6e #fb464c #a882ff #53dfdd #e0de71 #fa99cd` | `#086ddd #ec7500 #08b94e #e93147 #7852ee #00bfbc #e0ac00 #d53984` |
| Sfondo / blocchi / bordo | `#1e1e1e` / `#2a2a2a` / `#454545` | `#ffffff` / `#f6f6f6` / `#d0d0d0` |
| Testo / secondario / linee | `#dadada` / `#b3b3b3` / `#a3a3a3` | `#222222` / `#5c5c5c` / `#6e6e6e` |
| Accento (Gantt) | `#8a5cf5` | `#8a5cf5` |
| Torta oltre l'ottava fetta | grigi `#8a8a8a #666666 #bfbfbf #4a4a4a` | grigi `#8a8a8a #a6a6a6 #6e6e6e #b8b8b8` |

- Il tema arriva da `render(root, { theme })`. Il bundle mette anche `light-theme` o `dark-theme` sul `body`, perché le variabili CSS `--mm-*` e `--obs-*` sono legate a quella classe.
- **Al cambio di tema i diagrammi vanno ridisegnati**: i colori sono scritti dentro gli SVG. Si richiama `render` con il nuovo tema (`setTheme` in 5.2). Il bundle conserva il sorgente originale di ogni blocco, quindi funziona anche se il div contiene già l'SVG.

### 6.4 Correzioni dopo il disegno

Sul web: `observeMermaidDiagrams` in `mermaid-pie-layout.ts`. Osserva il contenitore e sistema ogni nuovo SVG in un `requestAnimationFrame`.

| Diagramma | Correzione |
|---|---|
| Torta | Legenda a destra se c'è spazio, altrimenti sotto. Testo lungo a capo. Titolo appena sopra la torta. `viewBox` sul contenuto reale: niente più legenda tagliata sui telefoni |
| Radar | Come la torta (legenda accanto o sotto, `viewBox` sul contenuto) |
| Sankey | Nodi nei colori della palette, nell'ordine di Obsidian. Collegamenti sfumati dal nodo di partenza a quello di arrivo |
| Kanban | Colonne neutre tutte alte uguali, più distanziate, con titolo a sinistra e numero di schede a destra |
| Venn | Titolo subito sopra i cerchi (il CSS di Mermaid lo faceva uscire dal bordo) |
| Grafico XY | Pallini sui vertici delle linee |
| Mappa di Wardley | Disegna il componente "evoluto" in fondo alla freccia di `evolve`, che Mermaid non disegna |
| Timeline | Riquadri arrotondati, spazi vuoti ridotti, asse limitato al contenuto, titolo centrato |
| C4 | Colori del tema al posto di quelli inline. "Testa" piccola sopra la persona. Etichette delle relazioni con sfondo, spostate dove non coprono i blocchi. Titolo centrato |
| gitGraph verticale | Tratto iniziale sotto le etichette dei rami |
| Agent flow | Niente cornice sul flusso più esterno |
| Tutti | **Resa fluida**: larghi al massimo quanto la loro larghezza naturale, si restringono con lo schermo fino a una frazione minima (sotto) |

Frazione minima della resa fluida (`FLUID_MIN_SCALE`): **0,65** per tutti i tipi, tranne flowchart **0,8**, timeline **0,6** e C4 **0,7**. Sotto questa frazione il testo diventerebbe illeggibile. La frazione serve anche a dare al riquadro un'altezza sufficiente per ingrandire (6.6).

### 6.5 C4 uguali su ogni schermo

Mermaid dispone i blocchi dei C4 entro `screen.availWidth`. Su un telefono (circa 400 px) metteva un blocco per riga, con linee sovrapposte.

`patchMermaidC4Layout` avvolge `mermaid.run`: durante il disegno lo schermo risulta largo 1920 px. Così il C4 ha la stessa disposizione del desktop, poi si rimpicciolisce e si ingrandisce come gli altri diagrammi.

La stessa patch conta i disegni in corso, così `whenMermaidIdle()` sa quando hanno finito tutti. Nel bundle è già attiva.

### 6.6 Zoom e trascinamento

Sul web: `mermaid-zoom.ts`, in stile Obsidian. Vale per ogni diagramma dopo la resa fluida, tranne i messaggi d'errore.

- Il diagramma parte intero, adattato alla larghezza della nota. Si ingrandisce con translate + scale dentro il riquadro `.mermaid`, che taglia ciò che esce.
- **Pulsanti** `+`, `−` e ripristino in alto a destra. Su touch sono sempre visibili (`@media (hover: none)`). Etichette: "Ingrandisci", "Riduci", "Ripristina la vista" / "Zoom in", "Zoom out", "Reset view", scelte con `lang`.
- **Due dita**: pizzico, con il punto tra le dita fermo. Se si alza un dito si continua a spostare con l'altro.
- **Un dito**: sposta il diagramma **solo se in quella direzione c'è altro da vedere**, altrimenti la pagina scorre normalmente. Per questo la WebView deve scorrere da sola (5.1).
- Alla fine di uno spostamento il tocco non apre i link del diagramma.
- Il riquadro di un diagramma largo e basso diventa abbastanza alto da poterlo ingrandire: al massimo 400 px e il 60% dello schermo.

| Costante | Valore |
|---|---|
| Zoom massimo | 8×, o il doppio della dimensione piena se è di più |
| Zoom minimo | il diagramma intero |
| Ogni pulsante | ×1,5 / ÷1,5, con animazione di 200 ms |
| Soglia prima che un dito sposti o scorra | 8 px |

### 6.7 Errori

Un sorgente sbagliato mostra il messaggio di Mermaid: l'icona della bomba, "Syntax error in text" e il dettaglio dell'errore. Gli altri diagrammi della nota restano validi. Il messaggio non ha lo zoom.

---

## 7. Editor

### 7.1 Menu dei modelli

Nella barra dell'editor c'è un pulsante "Diagramma Mermaid" / "Mermaid diagram" (icona Material Symbols `schema`, versione rounded). Apre un menu con quattro sottomenu. I sorgenti completi sono in `mermaid-templates.json`:

```json
[{ "icon": "account_tree", "label": { "it": "Flussi e processi", "en": "Flows and processes" },
   "templates": [{ "id": "flowchart", "icon": "account_tree",
                   "label": { "it": "Diagramma di flusso", "en": "Flowchart" },
                   "source": "flowchart TD\n    A[Start] --> B{Condition}\n ..." }, ...] }, ...]
```

| Gruppo (icona) | Modelli (`id`) |
|---|---|
| Flussi e processi (`account_tree`) | `flowchart`, `flowchart_lr`, `sequence`, `state`, `journey`, `swimlane`, `agentflow`, `eventmodeling` |
| Grafici (`bar_chart`) | `pie`, `xychart`, `radar`, `sankey`, `quadrant`, `treemap`, `venn` |
| Strutture e sistemi (`widgets`) | `mindmap`, `class`, `er`, `c4`, `architecture`, `block`, `packet`, `requirement`, `usecase`, `gitgraph`, `treeview`, `railroad` |
| Pianificazione e strategia (`event`) | `gantt`, `timeline`, `kanban`, `ishikawa`, `wardley`, `cynefin` |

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

La colonna "Prototipo" riporta il risultato della prova degli asset in Chrome headless, 390×844 con touch, con tutti i 33 modelli dell'editor, un diagramma sbagliato e un treeView con icone di altri pacchetti. Va ripetuta su un dispositivo vero.

| Caso | Atteso | Prototipo |
|---|---|---|
| Tutti i modelli dell'editor, tema scuro | Disegnati, con resa fluida e pulsanti di zoom | 34 SVG su 34 diagrammi validi, 34 riquadri con zoom, nessuno scorrimento orizzontale della pagina |
| Stessa pagina, poi `render` in tema chiaro | Ridisegnati con la palette chiara, `body.light-theme` | Sì. Blocchi del flowchart da `#2a2a2a` a `#f6f6f6`, etichette dei pulsanti da "Ingrandisci" a "Zoom in" |
| Tempo di disegno (35 blocchi) | — | 1,4 s il primo, 0,65 s il cambio di tema (PC; su telefono sarà di più) |
| Torta con legenda | Legenda sotto la torta su telefono, niente tagliato | Sì |
| C4 su telefono | Stessa disposizione del desktop, rimpicciolita | Sì, su 2 colonne |
| treeView con `icon(logos:react)` | Icona React del pacchetto `cnouleg` | Sì, nessun "?" |
| Mindmap | Layout radiale | Sì |
| Diagramma con errore di sintassi | Messaggio di Mermaid, gli altri intatti | Sì |
| Diagramma delle classi con `<<interface>>` | Stereotipo visibile | Sì (sorgente con l'escape della sezione 4). Da riprovare con l'escape Kotlin |
| Etichetta con `&` | `&` visibile | Sì |
| Pizzico su un diagramma | Zoom attorno al punto tra le dita, la pagina non si ingrandisce | Da provare sul dispositivo |
| Un dito in verticale su un diagramma non ingrandito | Scorre la pagina | Da provare sul dispositivo |
| Un dito su un diagramma ingrandito | Sposta il diagramma, finché c'è altro da vedere | Da provare sul dispositivo |
| Cambio di tema dell'app con una nota aperta | Diagrammi ridisegnati, nessun ricaricamento | Da provare sul dispositivo |
| Nota con un diagramma lentissimo o bloccato | La nota si mostra comunque dopo 10 s | Da provare sul dispositivo |
| Tema scuro di sistema su Android 13+ | Colori uguali al web, nessuna doppia inversione | Da provare sul dispositivo |

---

## 10. Limiti noti (uguali al web)

- Il **Gantt** ha una larghezza minima di 640 px (`_markdown-obsidian.scss`). Su un telefono esce dal riquadro e si vede trascinandolo con un dito. Succede anche sul web.
- I **messaggi d'errore** non hanno lo zoom.
- `mermaid.min.js` pesa 5,6 MB: la prima apertura di una WebView nuova lo deve leggere tutto (vedi 5.1).

---

## 11. Dove guardare nel client web

| Argomento | File |
|---|---|
| Configurazione, palette, patch dei C4, attesa dei disegni | `src/app/mermaid-obsidian-config.ts` |
| Correzioni dopo il disegno, resa fluida | `src/app/mermaid-pie-layout.ts` |
| Zoom e trascinamento | `src/app/mermaid-zoom.ts` |
| Ritocchi al sorgente | `prepareMermaidBlocks` in `src/app/markdown-rendering.ts` |
| Icone dei treeView | `src/app/treeview-icons/`, generate da `scripts/generate-treeview-icons.mjs` |
| Sorgente come testo | `createMarkdownRenderer` in `src/app/markdown-sanitizer.ts` |
| Stile | `src/app/_markdown-obsidian.scss` (sezione `--- Mermaid ---`), variabili in `src/styles.scss` |
| Pagina della nota (tema, attesa, PDF) | `src/app/note/note.component.ts` |
| Editor (menu, inserimento, anteprima) | `src/app/markdown-editor/` |

---

## Appendice A: `scripts/android-mermaid/mermaid-android.ts`

```ts
/**
 * Bundle dei diagrammi Mermaid per la WebView dell'app Android.
 *
 * Riusa i file del client web, senza copiarli: configurazione Obsidian,
 * ritocchi al sorgente, sistemazioni dopo il rendering, zoom, patch dei C4.
 * Va caricato DOPO mermaid.min.js (stessa versione del web).
 *
 * API esposta: window.CnouLegMermaid.render(root, { theme, lang })
 */
import { getObsidianMermaidOptions, MermaidTheme, patchMermaidC4Layout, whenMermaidIdle } from '../../src/app/mermaid-obsidian-config';
import { observeMermaidDiagrams } from '../../src/app/mermaid-pie-layout';
import { prepareMermaidBlocks } from '../../src/app/markdown-rendering';
import { MermaidZoomLabel } from '../../src/app/mermaid-zoom';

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

const FENCE_START = '```mermaid\n';
const FENCE_END = '\n```';

/** Ritocchi del web (mindmap radiali, C4 su 2 colonne, icone dei treeView) su un solo blocco */
function prepareSource(source: string): string {
  const out = prepareMermaidBlocks(`${FENCE_START}${source}${FENCE_END}`);
  return out.slice(FENCE_START.length, -FENCE_END.length);
}

const sources = new WeakMap<Element, string>();
let stopObserver: (() => void) | null = null;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Disegna (o ridisegna, per esempio al cambio di tema) tutti i blocchi
 * <div class="mermaid"> dentro root. Si risolve quando i diagrammi sono
 * disegnati e sistemati: solo allora la nota va mostrata.
 */
async function render(root: HTMLElement, options: { theme: MermaidTheme; lang: Lang }): Promise<void> {
  // Il tema si legge dalla classe del body, come sul web (CSS --mm-* e currentMermaidTheme)
  document.body.classList.toggle('light-theme', options.theme === 'light');
  document.body.classList.toggle('dark-theme', options.theme === 'dark');

  stopObserver?.();
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('.mermaid'));
  for (const node of nodes) {
    // Il sorgente originale si conserva: al cambio di tema il div contiene già l'SVG
    if (!sources.has(node)) sources.set(node, prepareSource(node.textContent ?? ''));
    node.removeAttribute('data-processed');
    node.textContent = sources.get(node)!;
  }

  mermaid.initialize({ ...getObsidianMermaidOptions(options.theme), startOnLoad: false });
  const labels = LABELS[options.lang] ?? LABELS.en;
  stopObserver = observeMermaidDiagrams(root, (key) => labels[key]);
  try {
    await mermaid.run({ nodes });
  } catch (e) {
    // Un diagramma sbagliato mostra il suo messaggio d'errore, gli altri restano validi
    console.warn('Mermaid', e);
  }
  await whenMermaidIdle();
  // Le sistemazioni (observeMermaidDiagrams) avvengono in un requestAnimationFrame
  await nextFrame();
  await nextFrame();
}

// Niente disegno automatico al caricamento: lo comanda render(), che prima conserva il sorgente
mermaid.initialize({ startOnLoad: false });
patchMermaidC4Layout();
(window as unknown as Record<string, unknown>)['CnouLegMermaid'] = { render };
```

Nota sull'ultima parte: senza `startOnLoad: false` Mermaid disegna da solo i `.mermaid` della pagina appena si carica, prima di `render`. Il bundle leggerebbe allora come sorgente il CSS dell'SVG già disegnato, e nessun diagramma verrebbe più mostrato. È successo nella prima prova del prototipo.

## Appendice B: `scripts/android-mermaid/build.mjs`

```js
// Prepara gli asset dei diagrammi per la WebView Android.
//
//   node scripts/android-mermaid/build.mjs [cartella di uscita]
//
// Produce, nella cartella di uscita (di default dist/android-mermaid):
// - mermaid.min.js        Mermaid, la stessa versione del web (package.json)
// - cnouleg-mermaid.js    configurazione, ritocchi e zoom del web (mermaid-android.ts)
// - cnouleg-markdown.css  stile Obsidian del markdown e dei diagrammi, temi chiaro e scuro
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

// 2. Codice del web (il pacchetto di icone dei treeView finisce nello stesso file)
await esbuild.build({
  entryPoints: [path.join(HERE, 'mermaid-android.ts')],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'chrome90',
  outfile: path.join(OUT, 'cnouleg-mermaid.js'),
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
const markdown = sass.compileString('@use "markdown-obsidian" as md;\n.cnouleg-markdown { @include md.obsidian-markdown; }', {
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

for (const f of fs.readdirSync(OUT)) {
  console.log(f.padEnd(24), `${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)} KB`);
}
```
