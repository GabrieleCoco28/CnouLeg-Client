# Prova di tutti i diagrammi Mermaid

Una nota di prova con un esempio per ogni tipo di diagramma di Mermaid 13, di media complessità. Serve a controllare a colpo d'occhio temi, zoom, icone e casi limite.

---

## 1. Flussi e processi

### Flowchart

```mermaid
flowchart TD
    start([Inizio sessione]) --> login{Utente loggato?}
    login -->|No| form[/Form di accesso/]
    form --> verifica[[Verifica credenziali]]
    verifica -->|Errate| form
    verifica -->|Corrette| home
    login -->|Sì| home[fa:fa-house Pagina principale]

    subgraph ricerca [Ricerca delle note]
        home --> query[Scrive la query]
        query --> filtri{{Filtri: materia, classe, tag}}
        filtri --> risultati[(Risultati dal DB)]
    end

    risultati --> scelta{Nota trovata?}
    scelta -->|Sì| apri>Apre la nota]
    scelta -->|No| nuova[fa:fa-pen Scrive una nuova nota]
    nuova -.->|bozza| salva[(Salvataggio)]
    salva ==> pubblica((Pubblica))
    apri --> voto[Lascia un voto]
    voto --> fine([Fine])
    pubblica --> fine

    classDef azione fill:#3b82f6,stroke:#1d4ed8,color:#fff
    classDef dato fill:#10b981,stroke:#047857,color:#fff
    class query,nuova,voto azione
    class risultati,salva dato
    linkStyle 0 stroke:#f59e0b,stroke-width:2px
```

### Swimlane

```mermaid
swimlane-beta LR
  subgraph studente [Studente]
    scrive[Scrive la nota]
    corregge[Corregge la nota]
    legge[Legge l'esito]
  end
  subgraph sistema [Sistema]
    salva[Salva la bozza]
    segnala[Invia la segnalazione]
    notifica[Notifica l'esito]
  end
  subgraph moderatore [Moderatore]
    controlla{Contenuto valido?}
    approva[Approva]
  end
  scrive --> salva --> segnala --> controlla
  controlla -->|Sì| approva --> notifica
  controlla -->|No| corregge --> salva
  notifica --> legge
```

### Agent flow

```mermaid
agentflow TB
  flow riassunto["Riassunto di una nota"]
    nota["nota"]@{ shape: input, value: "Testo della nota" }
    dividi["dividi_in_sezioni"]@{ shape: tool, returns: "Sezioni" }
    riassumi["riassumi_sezione"]@{ shape: tool, returns: "Riassunti" }
    controlla{"Riassunto completo?"}@{ shape: decision }
    unisci["unisci_riassunti"]@{ shape: tool, returns: "Riassunto finale" }
    nota --> dividi --> riassumi --> controlla
    controlla --> unisci
    controlla --x riassumi
  end
```

### Sequence diagram

```mermaid
sequenceDiagram
    autonumber
    actor S as Studente
    participant W as Client web
    participant A as API
    participant DB as Database
    participant P as Pandoc

    S->>W: Carica un file .docx
    activate W
    W->>A: POST /api/notes/convert
    activate A
    A->>P: Converte in markdown
    P-->>A: Markdown
    A-->>W: Anteprima
    deactivate A
    W-->>S: Mostra l'editor
    deactivate W

    S->>W: Pubblica
    alt Token valido
        W->>A: POST /api/notes
        A->>DB: INSERT nota
        DB-->>A: id
        A-->>W: 201 Created
        W-->>S: Nota pubblicata
    else Token scaduto
        A-->>W: 401 Unauthorized
        W->>A: Refresh del token
        Note over W,A: Ritenta la richiesta una volta sola
    end

    par Notifiche
        A-)DB: Aggiorna le statistiche
    and
        A-)A: Svuota la cache della ricerca
    end

    loop Ogni 30 secondi
        W->>A: Controlla i nuovi commenti
    end
    rect rgba(100, 150, 255, 0.15)
        Note right of S: Fine della sessione
        S-xW: Logout
    end
```

### ZenUML

```mermaid
zenuml
    title Pubblicazione di una nota
    @Actor Studente
    @Boundary Client
    @Control API
    @Database DB
    Studente->Client.pubblica(nota) {
      API.valida(nota) {
        if(valida) {
          DB.salva(nota)
          return id
        } else {
          return errore
        }
      }
      return esito
    }
```

### State diagram

```mermaid
stateDiagram-v2
    [*] --> Bozza
    Bozza --> InRevisione : invia
    InRevisione --> Bozza : rifiutata
    InRevisione --> Pubblicata : approvata

    state Pubblicata {
        [*] --> Visibile
        Visibile --> Segnalata : segnalazione
        Segnalata --> Visibile : segnalazione respinta
        Segnalata --> Nascosta : segnalazione accolta
        --
        [*] --> SenzaVoti
        SenzaVoti --> ConVoti : primo voto
    }

    state scelta <<choice>>
    Pubblicata --> scelta : l'autore modifica
    scelta --> Bozza : modifica sostanziale
    scelta --> Pubblicata : correzione minore

    state archivio <<fork>>
    Pubblicata --> archivio : fine semestre
    archivio --> Archiviata
    archivio --> Esportata
    Archiviata --> [*]
    Esportata --> [*]

    note right of InRevisione
        Un moderatore ha
        48 ore per decidere
    end note
```

### User journey

```mermaid
journey
    title Preparazione di un esame
    section Due settimane prima
      Cerca gli appunti: 3: Studente
      Scarica le note migliori: 4: Studente
      Chiede chiarimenti nei commenti: 3: Studente, Autore
    section Una settimana prima
      Fa gli esercizi: 2: Studente
      Studio di gruppo: 5: Studente, Compagni
    section Il giorno prima
      Ripasso veloce: 4: Studente
      Ansia: 1: Studente
    section Esame
      Scritto: 3: Studente, Professore
      Orale: 5: Studente, Professore
```

### Event modeling

```mermaid
eventmodeling

tf 01 ui EditorDellaNota
tf 02 cmd SalvaBozza
tf 03 evt BozzaSalvata
tf 04 rmo ElencoBozze
tf 05 cmd PubblicaNota
tf 06 evt NotaPubblicata
tf 07 rmo RisultatiRicerca
tf 08 ui PaginaDellaNota
tf 09 cmd VotaNota
tf 10 evt VotoRegistrato
```

---

## 2. Grafici

### Pie chart

```mermaid
pie showData
    title Note pubblicate per materia
    "Matematica" : 128
    "Informatica" : 96
    "Fisica" : 64
    "Chimica" : 38
    "Lettere" : 30
    "Storia" : 22
    "Altro" : 12
```

### Quadrant chart

```mermaid
quadrantChart
    title Materie: difficoltà e interesse
    x-axis Facile --> Difficile
    y-axis Poco interessante --> Molto interessante
    quadrant-1 Sfide stimolanti
    quadrant-2 Piacevoli
    quadrant-3 Da sbrigare
    quadrant-4 Ostiche
    Analisi 1: [0.85, 0.55]
    Algebra lineare: [0.65, 0.70]
    Programmazione: [0.45, 0.90]
    Basi di dati: [0.35, 0.75]
    Fisica 1: [0.75, 0.40]
    Inglese: [0.20, 0.30]
    Statistica: [0.55, 0.45]
    Reti: [0.60, 0.85]
```

### XY chart

```mermaid
xychart-beta
    title "Note caricate e voti medi nel 2026"
    x-axis [Gen, Feb, Mar, Apr, Mag, Giu, Lug, Ago, Set, Ott, Nov, Dic]
    y-axis "Note caricate" 0 --> 160
    bar [42, 58, 75, 90, 120, 145, 60, 12, 70, 98, 115, 130]
    line [40, 52, 70, 85, 110, 138, 65, 20, 68, 92, 108, 125]
```

### Radar chart

```mermaid
radar-beta
  title Valutazione di tre note
  axis chiarezza["Chiarezza"], completezza["Completezza"], esempi["Esempi"], formule["Formule"], grafica["Grafica"], ordine["Ordine"]
  curve a["Analisi 1"]{4, 5, 3, 5, 2, 4}
  curve b["Basi di dati"]{5, 4, 5, 1, 4, 5}
  curve c["Fisica 1"]{3, 3, 4, 4, 3, 2}
  max 5
  min 0
```

### Sankey

```mermaid
sankey

Visite,Ricerca,620
Visite,Profilo,180
Visite,Link diretto,200
Ricerca,Nota aperta,480
Ricerca,Uscita,140
Profilo,Nota aperta,120
Profilo,Uscita,60
Link diretto,Nota aperta,190
Link diretto,Uscita,10
Nota aperta,Voto,210
Nota aperta,Commento,95
Nota aperta,Solo lettura,485
```

### Treemap

```mermaid
treemap-beta
"Scienze"
    "Matematica"
        "Analisi": 60
        "Algebra": 40
        "Geometria": 28
    "Fisica"
        "Meccanica": 36
        "Elettromagnetismo": 28
"Informatica"
    "Programmazione": 50
    "Basi di dati": 26
    "Reti": 20
"Umanistiche"
    "Lettere": 30
    "Storia": 22
    "Filosofia": 14
```

### Venn

```mermaid
venn-beta
  set M["Matematica"]:40
  set I["Informatica"]:34
  set F["Fisica"]:26
  union M,I["Algoritmi"]:12
  union M,F["Meccanica"]:10
  union I,F["Simulazioni"]:6
  union M,I,F["Calcolo numerico"]:3
```

---

## 3. Strutture

### Mindmap

```mermaid
mindmap
  root((Basi di dati))
    Modello relazionale
      Tabelle
      Chiavi
        Primarie
        Esterne
      Algebra relazionale
    SQL
      DDL
      DML
        SELECT
        JOIN
      Viste
    Progettazione
      Diagrammi ER
      Normalizzazione
        1NF
        2NF
        3NF
    NoSQL
      ::icon(fa fa-database)
      Documenti
      Chiave valore
      Grafi
```

### Class diagram

```mermaid
classDiagram
    direction LR
    class Utente {
        <<abstract>>
        +String id
        +String username
        +Date dataNascita
        +login(password) bool
        +logout() void
    }
    class Studente {
        +String scuola
        +pubblica(Nota nota) void
        +vota(Nota nota, int voto) void
    }
    class Moderatore {
        +nascondi(Nota nota) void
        +bloccaUtente(Utente utente, int giorni) void
    }
    class Nota {
        +String titolo
        +String materia
        +List~String~ tag
        +double mediaVoti
        +aggiungiCommento(Commento c) void
    }
    class Commento {
        +String testo
        +Date data
    }
    class Allegato {
        <<interface>>
        +url() String
        +dimensione() long
    }
    class Immagine
    class Pdf

    Utente <|-- Studente
    Utente <|-- Moderatore
    Studente "1" --> "*" Nota : scrive
    Nota "1" *-- "*" Commento : contiene
    Nota "1" o-- "*" Allegato : allega
    Allegato <|.. Immagine
    Allegato <|.. Pdf
    Commento --> Utente : autore
    note for Nota "La media si aggiorna\nad ogni nuovo voto"
```

### ER diagram

```mermaid
erDiagram
    UTENTE ||--o{ NOTA : scrive
    UTENTE ||--o{ VOTO : assegna
    UTENTE ||--o{ COMMENTO : scrive
    NOTA ||--o{ VOTO : riceve
    NOTA ||--o{ COMMENTO : ha
    NOTA }o--o{ TAG : "è etichettata con"
    NOTA ||--o{ ALLEGATO : contiene
    COMMENTO |o--o{ COMMENTO : "risponde a"
    UTENTE {
        string id PK
        string username UK
        string email UK
        date data_nascita
        string ruolo "studente, moderatore o admin"
    }
    NOTA {
        string id PK
        string autore_id FK
        string titolo
        string materia
        datetime caricata_il
        float media_voti
    }
    VOTO {
        string utente_id PK, FK
        string nota_id PK, FK
        int valore
    }
    COMMENTO {
        string id PK
        string nota_id FK
        string padre_id FK
        text testo
    }
    TAG {
        string nome PK
    }
    ALLEGATO {
        string id PK
        string nota_id FK
        string tipo
        int byte
    }
```

### C4 (sintassi classica)

```mermaid
C4Container
    title CnouLeg: container
    Person(studente, "Studente", "Scrive e legge appunti")
    Person(moderatore, "Moderatore", "Controlla le segnalazioni")
    System_Ext(email, "Servizio email", "Invia le notifiche")

    Container_Boundary(cnouleg, "CnouLeg") {
        Container(web, "Client web", "Angular", "Interfaccia per studenti e staff")
        Container(api, "API", "Node.js, Express", "Autenticazione, note, ricerca")
        Container(pandoc, "Convertitore", "Pandoc", "Da docx e PDF a markdown")
        ContainerDb(mongo, "Note", "MongoDB", "Testo, tag e allegati")
        ContainerDb(sql, "Utenti", "SQL Server", "Account, ruoli e voti")
    }

    Rel(studente, web, "Usa", "HTTPS")
    Rel(moderatore, web, "Modera", "HTTPS")
    Rel(web, api, "Chiama", "JSON")
    Rel(api, pandoc, "Converte i file")
    Rel(api, mongo, "Legge e scrive")
    Rel(api, sql, "Legge e scrive")
    Rel(api, email, "Invia", "SMTP")
```

### C4 (nuova sintassi c4-beta)

```mermaid
c4-beta container
title CnouLeg: container
direction LR
person studente "Studente" "Scrive e legge appunti"
group cnouleg "CnouLeg" {
  container web "Client web" "Interfaccia utente" "Angular"
  container api "API" "Logica applicativa" "Node.js"
  container db "Database" "Note e allegati" "MongoDB"
}
softwareSystem email "Servizio email" "Notifiche"
studente --> web : "Usa" "HTTPS"
web --> api : "Chiama" "JSON"
api --> db : "Legge e scrive"
api --> email : "Invia"
```

### Architecture

```mermaid
architecture-beta
    group cloud(cloud)[Server]
    group dati(database)[Dati] in cloud

    service browser(internet)[Browser]
    service web(server)[Client web] in cloud
    service api(server)[API] in cloud
    service pandoc(server)[Pandoc] in cloud
    service mongo(database)[MongoDB] in dati
    service sql(database)[SQL Server] in dati
    service files(disk)[Allegati] in dati

    browser:R --> L:web
    web:R --> L:api
    api:B --> T:pandoc
    api:R --> L:mongo
    mongo:B -- T:sql
    sql:B -- T:files
```

### Block

```mermaid
block
columns 4
    utente(("Utente")):4
    space:4
    block:client:4
        columns 3
        editor["Editor"] anteprima["Anteprima"] ricerca["Ricerca"]
    end
    space:4
    api["API REST"]:2 pandoc["Pandoc"]:2
    space:4
    mongo[("MongoDB")]:2 sql[("SQL Server")]:2

    utente --> client
    client --> api
    api --> pandoc
    api --> mongo
    api --> sql

    style api fill:#6366f1,stroke:#4338ca,color:#fff
```

### Packet

```mermaid
packet
title Intestazione TCP
+16: "Porta sorgente"
+16: "Porta destinazione"
+32: "Numero di sequenza"
+32: "Numero di riscontro"
+4: "Offset"
+6: "Riservati"
+1: "URG"
+1: "ACK"
+1: "PSH"
+1: "RST"
+1: "SYN"
+1: "FIN"
+16: "Finestra"
+16: "Checksum"
+16: "Puntatore urgente"
+32: "Opzioni (variabili)"
```

### Requirement diagram

```mermaid
requirementDiagram
    requirement ricerca {
        id: 1
        text: "La ricerca restituisce le note per titolo, materia e tag"
        risk: medium
        verifymethod: test
    }
    functionalRequirement ordinamento {
        id: 1.1
        text: "I risultati si ordinano per data, voto o titolo"
        risk: low
        verifymethod: demonstration
    }
    performanceRequirement velocita {
        id: 1.2
        text: "Risposta in meno di 500 ms con 10000 note"
        risk: high
        verifymethod: analysis
    }
    designConstraint mobile {
        id: 2
        text: "L'interfaccia funziona da 360 px di larghezza"
        risk: low
        verifymethod: inspection
    }
    element pagina_ricerca {
        type: "componente Angular"
        docref: src/app/search
    }
    element test_ricerca {
        type: "test unitario"
    }

    ordinamento - derives -> ricerca
    velocita - refines -> ricerca
    pagina_ricerca - satisfies -> ricerca
    pagina_ricerca - satisfies -> mobile
    test_ricerca - verifies -> ordinamento
```

### Use case

```mermaid
usecase-beta
direction LR
actor Studente("Studente")
actor Moderatore("Moderatore")
actor Admin("Amministratore")
systemBoundary app["CnouLeg"]
  Cerca("Cerca una nota")
  Pubblica("Pubblica una nota")
  Vota("Vota una nota")
  Segnala("Segnala un contenuto")
  Gestisci("Gestisce le segnalazioni")
  Blocca("Blocca un utente")
  Ruoli("Assegna i ruoli")
end
Studente --> Cerca
Studente --> Pubblica
Studente --> Vota
Studente --> Segnala
Moderatore --> Gestisci
Moderatore --> Blocca
Admin --> Ruoli
Admin --> Blocca
```

### Git graph

```mermaid
gitGraph
    commit id: "Progetto iniziale"
    commit id: "Login"
    branch feature/editor
    checkout feature/editor
    commit id: "Editor markdown"
    commit id: "Anteprima"
    checkout main
    branch fix/token
    commit id: "Refresh del token"
    checkout main
    merge fix/token tag: "v1.0.1"
    checkout feature/editor
    commit id: "Diagrammi Mermaid"
    checkout main
    merge feature/editor tag: "v1.1.0"
    branch feature/moderazione
    commit id: "Segnalazioni"
    commit id: "Dashboard admin" type: HIGHLIGHT
    checkout main
    commit id: "Hotfix" type: REVERSE
    merge feature/moderazione tag: "v1.2.0"
```

### Tree view (con icone)

```mermaid
---
config:
  treeView:
    showIcons: true
    defaultIconPack: material-icon-theme
    filenameIcons:
      Dockerfile: docker
    extensionIcons:
      .ts: typescript
      .html: html
      .scss: sass
      .txt: none
---
treeView-beta
    cnouleg-client/
        src/
            app/
                note/
                    note.component.ts ## pagina della nota
                    note.component.html
                    note.component.scss
                mermaid-config.ts
                mermaid-zoom.ts
            main.ts ## punto di ingresso
            styles.scss
        doc/
            mermaid-prova.md
            appunti.txt
        Dockerfile
        package.json
        README.md
```

### Railroad

```mermaid
railroad-ebnf-beta
title "Indirizzo email (semplificato)"

email = locale "@" dominio ;
locale = parola ( "." parola )* ;
dominio = parola ( "." parola )+ ;
parola = carattere ( carattere )* ;
carattere = lettera | cifra | "-" | "_" ;
lettera = "a" | "b" | "c" | "..." | "z" ;
cifra = "0" | "1" | "..." | "9" ;
```

---

## 4. Pianificazione e analisi

### Gantt

```mermaid
gantt
    title Sviluppo del progetto d'esame
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    excludes weekends

    section Analisi
    Requisiti                 :done,    req, 2026-09-01, 5d
    Progettazione del DB      :done,    db,  after req, 4d
    Mockup                    :done,    ui,  after req, 6d

    section Sviluppo
    API                       :active,  api, after db, 15d
    Client web                :active,  web, after ui, 20d
    Diagrammi e markdown      :         md,  after web, 6d
    App Android               :         and, after api, 18d

    section Verifica
    Test unitari              :         test, after md, 5d
    Revisione                 :crit,    rev, after test, 3d
    Consegna                  :milestone, crit, after rev, 0d
```

### Timeline

```mermaid
timeline
    title Storia del progetto
    section Primo semestre
        Settembre : Idea e requisiti
                  : Scelta delle tecnologie
        Ottobre : Prime API
                : Login e registrazione
        Novembre : Editor markdown
    section Secondo semestre
        Febbraio : Ricerca e filtri
        Marzo : Commenti e voti
              : Moderazione
        Aprile : App Android
        Maggio : Esame
```

### Kanban

```mermaid
---
config:
  kanban:
    ticketBaseUrl: 'https://example.com/issue/#TICKET#'
---
kanban
  todo[Da fare]
    t1[Esportazione in PDF]@{ ticket: 41, priority: 'Low', assigned: 'Giulia' }
    t2[Notifiche push]@{ ticket: 42, priority: 'Medium' }
  doing[In corso]
    t3[Diagrammi Mermaid 13]@{ ticket: 37, priority: 'High', assigned: 'Marco' }
    t4[Ordinamento delle note]@{ ticket: 38, priority: 'Very High', assigned: 'Giulia' }
  review[In revisione]
    t5[Zoom delle immagini]@{ ticket: 35, assigned: 'Luca' }
  done[Fatto]
    t6[Login con refresh token]@{ ticket: 12 }
    t7[Dashboard admin]@{ ticket: 20 }
```

### Ishikawa

```mermaid
ishikawa-beta
    Voti bassi alle note
    Contenuto
        Spiegazioni poco chiare
        Mancano gli esempi
        Errori nelle formule
    Formato
        Immagini sfocate
        Testo senza titoli
    Autore
        Poco tempo per scrivere
        Non risponde ai commenti
    Piattaforma
        Ricerca imprecisa
        Anteprima lenta su mobile
    Lettori
        Cercano solo esercizi svolti
```

### Wardley map

```mermaid
wardley-beta
title Mappa di CnouLeg

anchor Studente [0.95, 0.78]
component "Trovare appunti" [0.85, 0.60] (build)
component "Ricerca" [0.68, 0.48] (build)
component "Editor markdown" [0.62, 0.66] (build)
component "Diagrammi" [0.50, 0.75] (buy)
component "Conversione file" [0.42, 0.70] (buy)
component "Database" [0.28, 0.85] (market)
component "Hosting" [0.12, 0.92] (market)

Studente -> "Trovare appunti"
"Trovare appunti" -> "Ricerca"
"Trovare appunti" -> "Editor markdown"
"Editor markdown" -> "Diagrammi"
"Editor markdown" -> "Conversione file"
"Ricerca" -> "Database"
"Database" -> "Hosting"
"Conversione file" -> "Hosting"
```

### Cynefin

```mermaid
cynefin-beta
  title Problemi durante lo sviluppo

  complex
    "Prestazioni della ricerca"
    "Gesti touch sui diagrammi"
  complicated
    "Migrazione a Mermaid 13"
    "Refresh del token"
  clear
    "Aggiornare una traduzione"
    "Correggere un colore"
  chaotic
    "Server di produzione giù"
  confusion
    "Bug segnalato senza dettagli"

  chaotic --> complex : "Ripristino"
  complex --> complicated : "Analisi"
  complicated --> clear : "Procedura scritta"
```

---

## 5. Dati

### JSON

```mermaid
json
{
  "id": "6612a0f4c2",
  "titolo": "Limiti e continuità",
  "materia": "Matematica",
  "tag": ["analisi", "limiti", "esercizi"],
  "autore": { "username": "giulia", "ruolo": "studente" },
  "voti": { "media": 4.6, "totale": 40 },
  "allegati": [
    { "tipo": "immagine", "byte": 182044 },
    { "tipo": "pdf", "byte": 1048576 }
  ],
  "nascosta": false,
  "modificata_il": null
}
```

### YAML

```mermaid
yaml
servizi:
  api:
    immagine: cnouleg-api
    porte:
      - 3000
    dipende_da:
      - mongodb
      - mssql
  mongodb:
    immagine: mongo:8
    volumi:
      - dati:/data/db
  pandoc:
    immagine: pandoc/core
volumi:
  dati: {}
```

---

## 6. Casi limite

### Icone in un flowchart

```mermaid
flowchart LR
    utente[fa:fa-user Studente] --> sito@{ icon: "logos:angular-icon", form: "rounded", label: "Client web", pos: "b" }
    sito --> api@{ icon: "logos:nodejs-icon", form: "rounded", label: "API", pos: "b" }
    api --> mongo@{ icon: "logos:mongodb-icon", form: "rounded", label: "MongoDB", pos: "b" }
    api --> mail@{ icon: "mdi:email-fast", form: "square", label: "Notifiche", pos: "b" }
    sito --> gh[fab:fa-github Codice]
```

### Diagramma con un errore di sintassi

Questo blocco è sbagliato apposta: deve comparire il messaggio di errore di Mermaid e gli altri diagrammi devono restare intatti.

```mermaid
flowchart TD
    A[Inizio] --> B{Decisione
    B -->|Sì| C
```

### Info

```mermaid
info
```
