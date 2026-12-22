/**
 * Modelli di diagrammi Mermaid inseribili dall'editor, raggruppati nei sottomenu
 * della barra degli strumenti. `label` e `group.label` sono chiavi del TranslatorService.
 */
export interface MermaidTemplate {
  id: string;
  label: string;
  icon: string;
  source: string;
}

export interface MermaidTemplateGroup {
  label: string;
  icon: string;
  templates: MermaidTemplate[];
}

/** Toglie la riga vuota iniziale e il rientro comune, così i sorgenti restano leggibili qui. */
function dedent(text: string): string {
  const lines = text.replace(/^\n/, '').replace(/\s+$/, '').split('\n');
  const indent = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length)
  );
  return lines.map((l) => l.slice(indent)).join('\n');
}

const template = (id: string, label: string, icon: string, source: string): MermaidTemplate => ({
  id,
  label,
  icon,
  source: dedent(source),
});

export const MERMAID_TEMPLATE_GROUPS: MermaidTemplateGroup[] = [
  {
    label: 'diagram_group_flows',
    icon: 'account_tree',
    templates: [
      template('flowchart', 'flowchart', 'account_tree', `
        flowchart TD
            A[Start] --> B{Condition}
            B -->|Yes| C[Action 1]
            B -->|No| D[Action 2]
      `),
      template('flowchart_lr', 'flowchart_horizontal', 'linear_scale', `
        flowchart LR
            A[Start] --> B{Condition}
            B -->|Yes| C[Action 1]
            B -->|No| D[Action 2]
            C --> E[End]
            D --> E
      `),
      template('sequence', 'sequence_diagram', 'swap_horiz', `
        sequenceDiagram
            Alice->>Bob: Request
            Bob-->>Alice: Response
      `),
      template('zenuml', 'zenuml_diagram', 'sync_alt', `
        zenuml
            title Richiesta
            @Actor Utente
            Utente->Server.richiesta() {
              Database.leggi()
              return risposta
            }
      `),
      template('state', 'state_diagram', 'conversion_path', `
        stateDiagram-v2
            [*] --> Idle
            Idle --> Running : start
            Running --> Paused : pause
            Paused --> Running : resume
            Running --> [*] : stop
      `),
      template('journey', 'user_journey', 'route', `
        journey
            title Giornata di studio
            section Mattina
              Lezione: 4: Studente, Professore
              Appunti: 3: Studente
            section Pomeriggio
              Esercizi: 2: Studente
              Ripasso di gruppo: 5: Studente, Compagni
      `),
      template('swimlane', 'swimlane_diagram', 'table_rows', `
        swimlane-beta LR
          subgraph studente [Studente]
            scrive[Scrive la nota]
            legge[Legge i commenti]
          end
          subgraph sistema [Sistema]
            salva[Salva la nota]
            notifica[Invia la notifica]
          end
          scrive --> salva --> notifica --> legge
      `),
      template('agentflow', 'agent_flow', 'smart_toy', `
        agentflow TB
          flow ricerca["Ricerca"]
            domanda["domanda"]@{ shape: input, value: "Argomento" }
            cerca["cerca_appunti"]@{ shape: tool, returns: "Appunti" }
            controlla{"Risultati sufficienti?"}@{ shape: decision }
            domanda --> cerca --> controlla
            controlla --x domanda
          end
      `),
      template('eventmodeling', 'event_modeling', 'event_note', `
        eventmodeling

        tf 01 ui Editor
        tf 02 cmd SalvaNota
        tf 03 evt NotaSalvata
        tf 04 cmd PubblicaNota
        tf 05 evt NotaPubblicata
      `),
    ],
  },
  {
    label: 'diagram_group_charts',
    icon: 'bar_chart',
    templates: [
      template('pie', 'pie_chart', 'pie_chart', `
        pie title Distribuzione
            "Categoria A" : 45
            "Categoria B" : 30
            "Categoria C" : 25
      `),
      template('xychart', 'xy_chart', 'bar_chart', `
        xychart-beta
            title "Andamento"
            x-axis [Gen, Feb, Mar, Apr, Mag]
            y-axis "Valore" 0 --> 100
            bar [30, 55, 45, 75, 90]
            line [25, 50, 48, 70, 88]
      `),
      template('radar', 'radar_chart', 'radar', `
        radar-beta
          title Competenze
          axis a["Teoria"], b["Esercizi"], c["Laboratorio"], d["Progetti"], e["Esposizione"]
          curve x["Primo anno"]{3, 2, 4, 2, 3}
          curve y["Secondo anno"]{4, 4, 5, 3, 4}
          max 5
          min 0
      `),
      template('sankey', 'sankey_diagram', 'alt_route', `
        sankey

        Ore totali,Teoria,12
        Ore totali,Esercizi,8
        Teoria,Lezioni,7
        Teoria,Libro,5
        Esercizi,Da soli,5
        Esercizi,In gruppo,3
      `),
      template('quadrant', 'quadrant_chart', 'grid_view', `
        quadrantChart
            title Priorità
            x-axis Poco urgente --> Molto urgente
            y-axis Poco importante --> Molto importante
            quadrant-1 Fai subito
            quadrant-2 Pianifica
            quadrant-3 Elimina
            quadrant-4 Delega
            Attività A: [0.8, 0.9]
            Attività B: [0.3, 0.7]
            Attività C: [0.6, 0.2]
      `),
      template('treemap', 'treemap_chart', 'space_dashboard', `
        treemap-beta
        "Gruppo A"
            "Elemento 1": 12
            "Elemento 2": 8
        "Gruppo B"
            "Elemento 3": 10
            "Elemento 4": 5
      `),
      template('venn', 'venn_diagram', 'join', `
        venn-beta
          set A["Insieme A"]:20
          set B["Insieme B"]:16
          set C["Insieme C"]:12
          union A,B["A e B"]:6
          union A,C["A e C"]:5
          union B,C["B e C"]:3
      `),
    ],
  },
  {
    label: 'diagram_group_structures',
    icon: 'widgets',
    templates: [
      template('mindmap', 'mindmap', 'hub', `
        mindmap
          root((Argomento))
            Concetto 1
              Dettaglio A
            Concetto 2
      `),
      template('class', 'class_diagram', 'dataset', `
        classDiagram
            class Entity {
                +String id
                +execute()
            }
      `),
      template('er', 'er_diagram', 'database', `
        erDiagram
            STUDENT ||--o{ ENROLLMENT : has
            COURSE ||--o{ ENROLLMENT : includes
            STUDENT {
                string id PK
                string name
            }
            COURSE {
                string id PK
                string title
            }
            ENROLLMENT {
                string student_id FK
                string course_id FK
                date enrolled_on
            }
      `),
      template('c4', 'c4_diagram', 'deployed_code', `
        C4Container
            title Sistema
            Person(utente, "Utente", "Usa l'applicazione")
            Container_Boundary(b1, "Applicazione") {
                Container(web, "Client web", "Angular", "Interfaccia utente")
                Container(api, "API", "REST", "Logica applicativa")
                ContainerDb(db, "Database", "SQL", "Dati")
            }
            Rel(utente, web, "Usa", "HTTPS")
            Rel(web, api, "Chiama", "JSON")
            Rel(api, db, "Legge e scrive")
      `),
      template('c4beta', 'c4beta_diagram', 'view_in_ar', `
        c4-beta container
        title Sistema
        person utente "Utente" "Usa l'applicazione"
        group app "Applicazione" {
          container web "Client web" "Interfaccia utente" "Angular"
          container api "API" "Logica applicativa" "REST"
          container db "Database" "Dati" "SQL"
        }
        utente --> web : "Usa" "HTTPS"
        web --> api : "Chiama" "JSON"
        api --> db : "Legge e scrive"
      `),
      template('architecture', 'architecture_diagram', 'cloud', `
        architecture-beta
            group cloud(cloud)[Cloud]

            service client(internet)[Client]
            service api(server)[API] in cloud
            service db(database)[Database] in cloud

            client:R --> L:api
            api:R -- L:db
      `),
      template('block', 'block_diagram', 'view_module', `
        block
        columns 3
            a["Blocco A"] space b["Blocco B"]
            space:3
            c["Blocco C"] space d[("Database")]
            a --> b
            b --> c
            c --> d
      `),
      template('packet', 'packet_diagram', 'view_week', `
        packet
        title Pacchetto UDP
        +16: "Porta sorgente"
        +16: "Porta destinazione"
        +16: "Lunghezza"
        +16: "Checksum"
        +32: "Dati"
      `),
      template('requirement', 'requirement_diagram', 'checklist', `
        requirementDiagram
            requirement salvataggio {
                id: 1
                text: I dati devono essere salvati automaticamente
                risk: medium
                verifymethod: test
            }
            element editor {
                type: componente
            }
            editor - satisfies -> salvataggio
      `),
      template('usecase', 'usecase_diagram', 'group', `
        usecase-beta
        direction LR
        actor Utente("Utente")
        systemBoundary app["Applicazione"]
          Scrivi("Scrivi un appunto")
          Cerca("Cerca")
        end
        Utente --> Scrivi
        Utente --> Cerca
      `),
      template('gitgraph', 'git_graph', 'commit', `
        gitGraph
            commit
            branch feature
            checkout feature
            commit
            commit
            checkout main
            merge feature
            commit tag: "v1.0"
      `),
      template('treeview', 'file_tree', 'folder_open', `
        treeView-beta
            progetto/
                src/
                    main.ts ## punto di ingresso
                    app/
                README.md
                package.json
      `),
      template('railroad', 'railroad_diagram', 'train', `
        railroad-ebnf-beta
        title "Numero"

        numero = [ "-" ] cifra ( cifra )* [ "." cifra ( cifra )* ] ;
        cifra = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" ;
      `),
    ],
  },
  {
    label: 'diagram_group_planning',
    icon: 'event',
    templates: [
      template('gantt', 'gantt_chart', 'view_timeline', `
        gantt
            title Pianificazione Progetto
            dateFormat YYYY-MM-DD
            section Fase 1
            Attività 1 :a1, 2026-01-01, 7d
            Attività 2 :after a1, 5d
      `),
      template('timeline', 'timeline_diagram', 'timeline', `
        timeline
            title Cronologia
            section Fase 1
                2024 : Primo evento
                2025 : Secondo evento
            section Fase 2
                2026 : Terzo evento
      `),
      template('kanban', 'kanban_board', 'view_kanban', `
        kanban
          todo[Da fare]
            t1[Prima attività]
            t2[Seconda attività]@{ priority: 'High' }
          doing[In corso]
            t3[Terza attività]
          done[Fatto]
            t4[Quarta attività]
      `),
      template('ishikawa', 'ishikawa_diagram', 'set_meal', `
        ishikawa-beta
            Problema
            Metodo
                Causa 1
                Causa 2
            Materiale
                Causa 3
            Persone
                Causa 4
      `),
      template('wardley', 'wardley_map', 'map', `
        wardley-beta
        title Mappa di Wardley

        anchor Utente [0.95, 0.80]
        component "Servizio" [0.75, 0.55] (build)
        component "Piattaforma" [0.45, 0.70] (buy)
        component "Infrastruttura" [0.20, 0.90] (market)

        Utente -> "Servizio"
        "Servizio" -> "Piattaforma"
        "Piattaforma" -> "Infrastruttura"
      `),
      template('cynefin', 'cynefin_framework', 'category', `
        cynefin-beta
          title Tipi di problema

          complex
            "Progetto nuovo"
          complicated
            "Analisi tecnica"
          clear
            "Procedura nota"
          chaotic
            "Emergenza"

          chaotic --> complex : "Stabilizzazione"
      `),
    ],
  },
  {
    label: 'diagram_group_data',
    icon: 'data_object',
    templates: [
      template('json', 'json_diagram', 'data_object', `
        json
        {
          "titolo": "Appunti di analisi",
          "tag": ["limiti", "derivate"],
          "voti": { "media": 4.5, "totale": 12 },
          "pubblica": true,
          "allegati": null
        }
      `),
      template('yaml', 'yaml_diagram', 'segment', `
        yaml
        titolo: Appunti di analisi
        tag:
          - limiti
          - derivate
        voti:
          media: 4.5
          totale: 12
        pubblica: true
      `),
    ],
  },
];

export const MERMAID_TEMPLATES: Record<string, string> = Object.fromEntries(
  MERMAID_TEMPLATE_GROUPS.flatMap((g) => g.templates).map((t) => [t.id, t.source])
);
