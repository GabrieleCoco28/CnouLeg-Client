# Handoff: allegati nel markdown delle note (dal client web all'app Android)

Questo documento descrive come il client web di CnouLeg gestisce gli allegati richiamati nel testo markdown di una nota: come si scrivono, come si mostrano, come si caricano e si rimuovono. Serve per portare lo stesso comportamento nell'app Android, in modo che una nota scritta su una piattaforma si veda e si modifichi allo stesso modo sull'altra.

Il server è già pronto e non va toccato: tutto quello che segue è lato client. Le regole del server citate qui vengono da `src/api-docs/openapi.yaml` (`/api/notes`, `/content/{noteId}/{file}`).

---

## 1. In breve

- Un allegato vive in `/content/<idNota>/<nome>` sul server. La nota ne ha l'elenco in `contents`, con tipo (`image`, `video`, `document`) e `path` (il nome del file).
- Il markdown richiama un allegato **solo con il nome del file**, codificato: `![schema](schema%201.webp)`, `[slide](lezione%203.pdf)`. Mai con l'URL completo.
- Quando la nota viene mostrata, ogni destinazione di immagine o link che è **un nome semplice presente in `contents`** diventa l'URL `/content/...`. Tutto il resto (URL web, ancore, percorsi) resta com'è.
- Nell'editor le immagini inserite nel testo diventano allegati della nota. Al cursore compare un segnaposto finché l'immagine non è compressa e ha il suo nome definitivo, poi il segnaposto viene sostituito con `![alt](nome)`.
- Pubblicazione e modifica sono **una sola richiesta multipart**: testo, file nuovi e (in modifica) allegati da eliminare. Il server applica tutto o niente.

---

## 2. Modello dati

```kotlin
data class Content(
    val type: String,   // "image" | "video" | "document"
    val path: String,   // nome del file in /content/{noteId}/
)
```

- `GET /api/notes?id=<id>` restituisce la nota intera con `markdown` e `contents`. Nelle liste (ricerca, note di un utente) `markdown` e `contents` **non ci sono**.
- URL di un allegato (il nome può contenere `#`, `?`, spazi, accenti):

```kotlin
fun contentUrl(apiUrl: String, noteId: String, path: String): String =
    "$apiUrl/content/${encodeUriComponent(noteId)}/${encodeUriComponent(path)}"
```

**Limiti per nota** (uguali a quelli del server, che li ricontrolla):

| Tipo | Massimo | Campo multipart |
|---|---|---|
| Foto | 10 | `images` (solo `image/*`, max 200 megapixel) |
| Video | 5 | `videos` (solo `video/*`) |
| Documenti | 5 | `documents` (qualsiasi tipo) |

In modifica il conteggio è: allegati attuali, **meno** quelli segnati da rimuovere, **più** quelli nuovi.

---

## 3. Come il markdown richiama un allegato

### 3.1 Scrittura del riferimento

Il nome si codifica come `encodeURIComponent` di JavaScript, **più** `(` → `%28` e `)` → `%29`, così una parentesi nel nome non chiude la destinazione markdown.

| Nome del file | Nel markdown |
|---|---|
| `schema.webp` | `![schema](schema.webp)` |
| `foto 1.webp` | `![foto 1](foto%201.webp)` |
| `foto (1).webp` | `![foto (1)](foto%20%281%29.webp)` |
| `foto #1.png` | `![foto #1](foto%20%231.png)` |

Il testo alternativo predefinito è il nome senza estensione, ripulito da `[`, `]`, `\` e a capo (`altText`, sezione 9).

Attenzione: in Kotlin `URLEncoder.encode` **non** va bene, perché codifica lo spazio come `+` e lascia caratteri diversi da JavaScript. Va usata una codifica scritta a mano (sezione 9) che riproduca esattamente `encodeURIComponent`: il server riscrive i riferimenti cercando proprio quella forma.

### 3.2 Riconoscere un riferimento a un allegato (lettura)

Una destinazione (`href` di link o `src` di immagine) è un allegato solo se è un **nome semplice**. La regola del web (`attachmentName` in `src/app/markdown-attachments.ts`):

1. si toglie lo spazio ai lati e un eventuale `./` iniziale;
2. **non** è un allegato se è vuota, se contiene `/`, `\`, `?` o `#` **non codificati**, o se inizia con uno schema (`https:`, `data:`, `javascript:`…);
3. si decodifica come `decodeURIComponent`; se la decodifica fallisce, non è un allegato;
4. **non** è un allegato se il nome decodificato è vuoto, `.`, `..`, o contiene `/`, `\` o caratteri di controllo (`\u0000`–`\u001f`);
5. altrimenti il nome decodificato è il candidato.

Il candidato diventa un URL **solo se la nota ha un allegato con quel `path`**. Se no, la destinazione resta com'è (immagine rotta o link relativo, come nel web).

Perché così:
- un testo non può puntare agli allegati di **un'altra** nota (niente percorsi);
- `?` e `#` scritti in chiaro restano ancore e query, mentre `%3F` e `%23` fanno parte del nome.

### 3.3 Dove si applica la risoluzione

Il web sostituisce la destinazione nei nodi **immagine** e **link** del markdown, poi l'HTML passa dalla sanitizzazione.

- Le definizioni di riferimento (`[r]: nome.pdf`) sul web passano dallo stesso renderer dei link, quindi vengono risolte anche loro.
- L'HTML grezzo nel markdown (`<img src="foto.webp">`) **non** viene risolto né dal client né dal server: solo la sintassi markdown.

Su Android, se il markdown si disegna con una libreria basata su commonmark-java (per esempio Markwon), il punto giusto è dopo il parsing e prima del rendering. Si visitano i nodi `Image` e `Link` dell'albero e si sostituisce `destination` con l'URL dell'allegato. In Markwon si può fare in un plugin con `beforeRender(node)`. Se invece l'app mostra le note in una WebView con lo stesso stack JavaScript del web, basta registrare lo stesso resolver.

```kotlin
// Schizzo: resolver per la pagina di una nota pubblicata
fun resolveForNote(note: Note, apiUrl: String): (String?) -> String? = { href ->
    attachmentName(href)
        ?.takeIf { name -> note.contents.any { it.path == name } }
        ?.let { name -> contentUrl(apiUrl, note.id, name) }
}
```

---

## 4. Pagina di una nota (sola lettura)

- **Testo:** immagini e link risolti come sopra.
- **Elenco degli allegati sotto il testo**, diviso per tipo:
  - **Foto e video:** aprono un visualizzatore a tutto schermo (`MediaViewerComponent` sul web) che parte da quello toccato e scorre tra quelli dello stesso tipo.
  - **Documenti:** si aprono o si scaricano dall'URL `/content/...`.
- **Cosa offre `/content` per il caching e lo streaming:**
  - `ETag` e `Last-Modified`, con `304` se il file non è cambiato: conviene usare la cache HTTP (OkHttp/Coil/Glide la gestiscono);
  - `Range`, per i video (ExoPlayer lo usa da solo).
- **Tipi particolari:**
  - **SVG:** serviti come `image/svg+xml`, con una CSP che non fa eseguire script.
  - **HTML e XML:** sempre scaricati come `application/octet-stream`, mai mostrati.

---

## 5. Editor: aggiungere allegati

L'editor tiene tre gruppi di file locali (`loadedImages`, `loadedVideos`, `loadedDocuments`). In modifica tiene anche gli allegati già sul server (`noteContents`) e quelli segnati da rimuovere (`removedContents`).

**In modifica** non si possono inserire immagini nel testo finché la nota non è caricata (`canInsertImageFiles`): nomi e limiti dipendono dai suoi allegati.

### 5.1 Immagini inserite nel testo

Le immagini scelte, incollate o trascinate nel testo seguono `insertImageFiles` in `markdown-editor.component.ts`:

1. **Filtro:** solo immagini, SVG escluso. Gli altri file vengono scartati con l'avviso "Nel testo si possono inserire solo immagini (SVG escluso): gli altri file vanno tra gli allegati."
2. **Limite:** si prendono solo quelle che stanno nel limite di 10 foto. Per le altre compare un avviso.
3. **Segnaposto:** per ciascuna, al cursore, si inserisce un **blocco a sé** (separato da righe vuote) con un segnaposto:

   ```markdown
   ![Caricamento di IMG_1234.jpg…](#uploading-7)
   ```

   - Il numero dopo `#uploading-` è un contatore unico per la sessione dell'editor.
   - L'anteprima mostra il segnaposto come **testo**, non come immagine rotta.
4. **Preparazione:** ogni immagine entra in una coda di compressione (sezione 7), fuori dal thread principale.
5. **Immagine pronta:**
   - riceve il **nome definitivo e unico** (sezione 6);
   - il segnaposto viene sostituito con `![<alt>](<attachmentReference(nome)>)`, dove `alt` è il testo passato o il nome del file senza estensione.
   - La sostituzione cerca il testo esatto del segnaposto: se l'utente l'ha cancellato o modificato, non succede niente.
6. **Immagine non valida:** il segnaposto viene tolto (con la riga vuota che lo precede) e alla fine compare l'avviso "Alcuni file non sono immagini valide e non sono stati aggiunti."

Altri punti da tenere:
- **Incolla:** se negli appunti c'è anche del testo, vince il testo e le immagini vengono ignorate.
- **Allegati già presenti:** dall'elenco (sul server e non rimossi, oppure nuovi già pronti) si possono inserire nel testo. Si inserisce lo stesso blocco `![alt](nome)`, sul web trascinandoli nel testo o da un dialog.

### 5.2 Allegati aggiunti dall'elenco

- **Foto:** stessa compressione e stesso nome unico; non vengono scritte nel testo.
- **Video e documenti:** nessuna compressione. Ricevono subito il nome unico.
- **Oltre il limite del tipo:** i file in più vengono scartati con un avviso.

### 5.3 Anteprima nell'editor

Il resolver dell'editor cerca il nome in quest'ordine:

1. tra le immagini **nuove già pronte**: indirizzo locale (sul web un `blob:`; su Android un `Uri` locale o un file in cache);
2. tra gli allegati **sul server non segnati da rimuovere**: URL `/content/...`;
3. altrimenti nessuna risoluzione.

Quando un allegato viene segnato da rimuovere o ripristinato, l'anteprima si ridisegna: un'immagine rimossa smette di vedersi nel testo.

---

## 6. Nomi dei file

Il server salva gli allegati di una nota nella **stessa cartella** e il testo li richiama per nome. Per questo il client sceglie un nome unico **prima** di scriverlo nel testo, così il nome nel testo è quello che verrà inviato.

**Regola (`uniqueName`):** se il nome è già usato (confronto **senza distinguere maiuscole e minuscole**), si aggiunge `-2`, `-3`… prima dell'estensione: `image.jpg`, `image-2.jpg`, `image-3.jpg`. È lo stesso schema del server.

**Nomi considerati già usati:**
- tutti gli allegati della nota sul server, **compresi quelli segnati da rimuovere**: il server non riusa i loro nomi nella stessa richiesta;
- le immagini nuove già pronte (esclusa quella che sta ricevendo il nome);
- i video e i documenti nuovi.

Le immagini ancora in compressione **non** contano: il nome definitivo lo controllano loro quando sono pronte, perché la compressione può cambiare l'estensione (`foto.png` → `foto.webp`).

**Al momento dell'invio** il web ripassa tutti i file nuovi con la stessa regola (`uniqueFileNames`), come sicurezza.

**Se il server rinomina comunque un file** (doppione, conversione in WebP), aggiorna da sé i riferimenti nel markdown salvato, ma solo se il nome ricevuto non è ambiguo. Per questo, dopo il salvataggio, va riletta la nota dal server (sezione 8): il markdown salvato potrebbe non essere identico a quello inviato.

---

## 7. Compressione delle foto

Sul web la fa `ImageCompressionService` in un web worker, una foto alla volta: decodificare più foto da 12 MP insieme occuperebbe centinaia di MB su un telefono. Parametri (`ATTACHMENT_COMPRESSION` in `src/app/image-compression/image-compression.core.ts`):

| Parametro | Valore | Note |
|---|---|---|
| Pixel massimi | 5.000.000 | ~2560×1920 per una foto 4:3; il limite è sull'area, così gli screenshot lunghi restano leggibili |
| Lato massimo | 8192 px | per immagini molto allungate |
| Qualità WebP foto | 0,82 | |
| Qualità WebP grafica | 0,90 | PNG, BMP, ICO: il testo mostra prima gli artefatti |
| Qualità JPEG di riserva | 0,86 | solo se il dispositivo non sa produrre WebP |
| Si tiene l'originale sotto | 200 KB | se è anche già entro i limiti |
| Risparmio minimo | 10 % | senza ridimensionamento, se si risparmia meno si tiene l'originale |

**Decisioni, in ordine:**

1. Si decodifica applicando l'**orientamento EXIF**. Su Android `BitmapFactory` lo ignora: va letto con `ExifInterface` e applicato a mano, altrimenti le foto verticali escono ruotate (`ImageDecoder`, da API 28, lo applica da sé).
2. **GIF:** sempre l'originale (le animazioni si perderebbero).
3. **Entro i limiti e sotto 200 KB, oppure già WebP/AVIF:** originale.
4. **Altrimenti:** si ridimensiona (se serve) e si ricodifica in WebP. Su Android: `CompressFormat.WEBP_LOSSY` da API 30, `CompressFormat.WEBP` prima. Per evitare l'aliasing il web riduce per dimezzamenti successivi: su Android si ottiene un effetto simile con `inSampleSize` e poi una scalatura filtrata.
5. **Senza ridimensionamento e con risparmio sotto il 10 %:** originale.
6. **File ricodificato:** prende l'estensione del nuovo formato (`foto.HEIC` → `foto.webp`). Il server ricava il tipo dall'estensione.

**HEIC/HEIF:**
- Sul web Chrome non le apre, quindi negli allegati vengono scartate come immagini non valide.
- Su Android (da API 28) si possono decodificare: conviene convertirle in WebP come le altre foto, invece di inviarle così come sono.

**Tempi:** il web mostra le immagini nell'elenco subito, con uno spinner finché non sono pronte. Al salvataggio aspetta che siano tutte pronte, con il messaggio "attachmentsPreparing".

---

## 8. Salvataggio

### 8.1 Prima di inviare

1. Si aspetta la fine della compressione di tutte le foto; quelle non valide sono già state tolte.
2. Si tolgono dal markdown i **segnaposto rimasti** (immagini ancora in caricamento o fallite), ciascuno con la riga vuota che lo precede:

   ```kotlin
   val PLACEHOLDER_BLOCK = Regex("""(?:\n\n)?!\[[^\]\n]*\]\(#uploading-\d+\)""")
   fun withoutUploadPlaceholders(markdown: String) = markdown.replace(PLACEHOLDER_BLOCK, "")
   ```

3. Lo stesso vale per le **bozze** salvate in locale: il web salva solo il testo (senza segnaposto), mai i file.

### 8.2 Richiesta

Multipart `POST /api/notes` (pubblicazione) o `PUT /api/notes` (modifica), con token Bearer:

| Campo | Valore |
|---|---|
| `title`, `subject`, `school`, `description` | testo |
| `markdown` | testo senza segnaposto, `trim()` |
| `tags` | ripetuto, uno per tag |
| `images`, `videos`, `documents` | ripetuti, un file ciascuno, **nell'ordine dell'elenco**, con il nome definitivo come filename |
| `note_id` | solo in modifica |
| `removed` | solo in modifica, ripetuto: il `path` di ogni allegato da eliminare |

È il **campo** a decidere il tipo dell'allegato, non l'estensione. Il web mostra l'avanzamento dell'invio ("Invio… 42%"), poi "Salvataggio…" mentre il server comprime e salva. Con OkHttp si ottiene con un `RequestBody` che conta i byte scritti.

### 8.3 Risposta

- **`POST`:** HTTP 200 con `{ status: 201, id, contents }`. Lo status HTTP è 200 anche se nel corpo è 201.
- **`PUT`:** `{ status: 200, contents }`, con gli allegati finali: quelli rimasti, poi quelli nuovi.
- **In entrambi i casi** controllare anche `status` nel corpo: il web tratta come errore ogni risposta con `status >= 400` nel JSON.
- **Dopo il salvataggio** il web apre la pagina della nota, che rilegge `GET /api/notes?id=`: così testo e allegati sono quelli salvati, con gli eventuali nomi cambiati dal server.

### 8.4 Errori

Con qualunque errore il server non applica niente: la nota resta nell'editor con tutti i suoi allegati, pronta per riprovare.

| Codice | Caso | Cosa fa il web |
|---|---|---|
| 400 | titolo o descrizione mancanti, markdown sotto 100 caratteri, file del tipo sbagliato, troppi allegati, foto oltre 200 MP, HTML non sanificabile | messaggio specifico dal campo `error` |
| 401 / 403 senza JSON | sessione scaduta o token non valido | chiede di accedere di nuovo |
| 403 con JSON | nota di un altro utente | messaggio |
| 409 (solo `PUT`) | allegati cambiati nel frattempo (per esempio da un'altra scheda) | "La nota è stata modificata nel frattempo": va ricaricata |

---

## 9. Rimuovere allegati (modifica)

- **Segnare, non cancellare:** un allegato del server non si cancella subito. Si **segna da rimuovere** e resta nell'elenco attenuato, con la possibilità di ripristinarlo. La cancellazione avviene solo salvando, tramite `removed`.
- **Conferma se il testo lo cita:** se il testo lo richiama, prima si chiede conferma: "Il testo della nota richiama «nome»: dopo il salvataggio quel collegamento non funzionerà più. Rimuoverlo comunque?" Il controllo (`isAttachmentReferenced`) cerca nel markdown una qualunque di queste forme del nome:
  - il nome in chiaro;
  - `encodeURIComponent(nome)`;
  - `attachmentReference(nome)`;
  - `encodeURI(nome)`.
- **Ripristino:** si può ripristinare solo se c'è ancora posto nel limite del tipo, perché nel frattempo se ne possono essere aggiunti altri.
- **Nuovi non ancora salvati:** i file aggiunti e non salvati si tolgono semplicemente dalla lista. Sul web si annulla anche la loro compressione, se è ancora in coda.

---

## 10. Codice Kotlin delle funzioni pure

Queste funzioni non dipendono dall'interfaccia e conviene portarle per prime, con test che confrontino i risultati con il web (sezione 11).

```kotlin
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction

/** Caratteri che encodeURIComponent di JavaScript lascia invariati, meno ( e ) */
private const val COMPONENT_SAFE =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'"

/** Caratteri che encodeURI di JavaScript lascia invariati */
private const val URI_SAFE = COMPONENT_SAFE + "()" + ";,/?:@&=+$#"

private fun percentEncode(value: String, safe: String): String {
    val out = StringBuilder()
    for (byte in value.toByteArray(Charsets.UTF_8)) {
        val b = byte.toInt() and 0xFF
        if (b < 0x80 && safe.indexOf(b.toChar()) >= 0) out.append(b.toChar())
        else out.append('%').append("%02X".format(b))
    }
    return out.toString()
}

/** encodeURIComponent di JavaScript */
fun encodeUriComponent(value: String): String =
    percentEncode(value, COMPONENT_SAFE + "()")

/** encodeURI di JavaScript */
fun encodeUri(value: String): String = percentEncode(value, URI_SAFE)

/** Riferimento da scrivere nel markdown: encodeURIComponent più ( → %28 e ) → %29 */
fun attachmentReference(name: String): String = percentEncode(name, COMPONENT_SAFE)

/** decodeURIComponent di JavaScript; null dove JavaScript lancerebbe un errore */
fun decodeUriComponent(value: String): String? {
    val bytes = ByteArrayOutputStream()
    var i = 0
    while (i < value.length) {
        if (value[i] == '%') {
            if (i + 2 >= value.length) return null
            val byte = value.substring(i + 1, i + 3).toIntOrNull(16) ?: return null
            bytes.write(byte)
            i += 3
        } else {
            val next = value.indexOf('%', i).let { if (it < 0) value.length else it }
            bytes.write(value.substring(i, next).toByteArray(Charsets.UTF_8))
            i = next
        }
    }
    return try {
        Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
            .decode(ByteBuffer.wrap(bytes.toByteArray()))
            .toString()
    } catch (e: CharacterCodingException) {
        null
    }
}

private val SCHEME = Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE)
private val NOT_A_NAME = Regex("""[/\\?#]""")
private val BAD_NAME_CHARS = Regex("""[/\\\u0000-\u001f]""")

/** Nome dell'allegato richiamato da una destinazione del markdown, o null (sezione 3.2) */
fun attachmentName(href: String?): String? {
    var raw = href?.trim() ?: return null
    if (raw.startsWith("./")) raw = raw.substring(2)
    if (raw.isEmpty() || NOT_A_NAME.containsMatchIn(raw) || SCHEME.containsMatchIn(raw)) return null
    val name = decodeUriComponent(raw) ?: return null
    if (name.isEmpty() || name == "." || name == ".." || BAD_NAME_CHARS.containsMatchIn(name)) return null
    return name
}

/** Il testo richiama l'allegato in una delle forme con cui si può scrivere */
fun isAttachmentReferenced(markdown: String, name: String): Boolean =
    listOf(name, encodeUriComponent(name), attachmentReference(name), encodeUri(name))
        .any { markdown.contains(it) }

/** name, o name-2, name-3… prima dell'estensione; `used` contiene nomi in minuscolo */
fun uniqueName(name: String, used: Set<String>): String {
    val dot = name.lastIndexOf('.')
    val base = if (dot > 0) name.substring(0, dot) else name
    val extension = if (dot > 0) name.substring(dot) else ""
    var candidate = name
    var n = 2
    while (candidate.lowercase() in used) candidate = "$base-${n++}$extension"
    return candidate
}

/** Testo alternativo che non chiude le parentesi quadre né va a capo */
fun altText(text: String): String =
    text.replace(Regex("""[\[\]\\\r\n]+"""), " ").replace(Regex("""\s+"""), " ").trim()

/** Nome senza estensione: testo alternativo predefinito */
fun fileBaseName(name: String): String =
    name.lastIndexOf('.').let { dot -> if (dot > 0) name.substring(0, dot) else name }
```

---

## 11. Casi da verificare

Le funzioni pure dovrebbero dare gli stessi risultati del web:

| Input | Atteso |
|---|---|
| `attachmentReference("foto (1).webp")` | `foto%20%281%29.webp` |
| `attachmentReference("città è.png")` | `citt%C3%A0%20%C3%A8.png` |
| `attachmentName("foto%20%231.png")` | `foto #1.png` |
| `attachmentName("./schema.webp")` | `schema.webp` |
| `attachmentName("https://x.it/a.png")`, `"#titolo"`, `"a/b.png"`, `"a?x=1"`, `".."`, `"%2E%2E"` | `null` |
| `attachmentName("%E0%A4%A")` (codifica rotta) | `null` |
| `uniqueName("IMG.jpg", setOf("img.jpg", "img-2.jpg"))` | `IMG-3.jpg` |
| `uniqueName("README", setOf("readme"))` | `README-2` |

Comportamenti dell'editor e della pagina:

- **Nota creata sul web con `![](foto%20%281%29.webp)`:** su Android l'immagine si vede, e viceversa.
- **Due foto chiamate `image.jpg` dalla galleria:** diventano `image.webp` e `image-2.webp`, e ciascun riferimento nel testo punta alla sua.
- **Immagine non valida inserita nel testo:** il segnaposto sparisce e compare l'avviso.
- **Salvataggio con un'immagine ancora in compressione:** il salvataggio aspetta. Se nel frattempo il segnaposto è stato cancellato a mano, la foto resta comunque tra gli allegati.
- **Rimozione di un allegato citato nel testo:** chiede conferma. Senza citazioni lo segna subito.
- **Allegato segnato da rimuovere:** nell'anteprima dell'editor non si vede più. Ripristinandolo torna.
- **Modifica con un allegato appena rimosso (`foto.webp`) e una foto nuova con lo stesso nome:** la nuova diventa `foto-2.webp`.
- **`PUT` mentre la nota è stata cambiata da un'altra parte:** risposta 409 e messaggio. La nota resta nell'editor.
- **Foto verticale scattata col telefono:** dopo la compressione non è ruotata.
- **Link a un documento nel testo (`[slide](lezione%203.pdf)`):** apre `/content/<id>/lezione%203.pdf`.
- **Destinazione che non corrisponde a nessun allegato:** resta com'è, senza errori.

---

## 12. Dove guardare nel client web

| File | Contenuto |
|---|---|
| `src/app/markdown-attachments.ts` | codifica dei nomi, riconoscimento dei riferimenti, resolver, segnaposto |
| `src/app/markdown-sanitizer.ts` | renderer di marked: risoluzione di immagini e link, segnaposto come testo |
| `src/app/markdown-editor/markdown-editor.component.ts` | inserimento nel testo, nomi unici, limiti, rimozione, salvataggio (`insertImageFiles`, `withUniqueName`, `removeContent`, `saveExistingNote`, `publishNewNote`) |
| `src/app/image-compression/` | compressione delle foto nel web worker e parametri |
| `src/app/note/note.component.ts` | resolver della pagina della nota ed elenco degli allegati |
| `src/app/cnou-leg-api.service.ts` | `contentUrl`, `uploadNote`, `updateNote`, campi del form multipart |
| `src/api-docs/openapi.yaml` | regole del server: `/api/notes` (`POST`, `PUT`), `/content/{noteId}/{file}`, errori |
