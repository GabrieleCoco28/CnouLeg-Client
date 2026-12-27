import { Injectable } from '@angular/core';

export type Language = 'it' | 'en';
export type Translation = Record<Language, string>;

/** Lingue dell'interfaccia, ognuna col nome scritto in quella lingua */
export const LANGUAGES: { code: Language; name: string }[] = [
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
];
/** Dove resta la lingua scelta a mano dal menu */
export const LANGUAGE_STORAGE_KEY = 'cnouleg-language';

/**
 * Lingua dell'interfaccia: prima quella scelta a mano (salvata), poi la prima
 * lingua del browser che il sito conosce, altrimenti l'inglese.
 */
export function pickLanguage(saved: string | null, browserLanguages: readonly string[]): Language {
  const known = (value: string | null | undefined): Language | null =>
    LANGUAGES.find(({ code }) => value?.toLowerCase().split('-')[0] === code)?.code ?? null;
  return known(saved) ?? browserLanguages.map(known).find((lang) => lang !== null) ?? 'en';
}

@Injectable({
  providedIn: 'root',
})
export class TranslatorService {
  public subjects: any = {
    math: {
      it: 'Matematica',
      en: 'Math',
      icon: 'calculate',
    },
    ict: {
      it: 'Informatica',
      en: 'ICT',
      icon: 'terminal',
    },
    economy: {
      it: 'Economia',
      en: 'Economy',
      icon: 'account_balance',
    },
    italian_literature: {
      it: 'Letteratura italiana',
      en: 'Italian literature',
      icon: 'book_2',
    },
    italian_grammar: {
      it: 'Grammatica italiana',
      en: 'Italian grammar',
      icon: 'dictionary',
    },
    english_grammar: {
      it: 'Grammatica inglese',
      en: 'English grammar',
      icon: 'dictionary',
    },
    english_literature: {
      it: 'Letteratura inglese',
      en: 'English literature',
      icon: 'book_2',
    },
    history: {
      it: 'Storia',
      en: 'History',
      icon: 'history_edu',
    },
    chemistry: {
      it: 'Chimica',
      en: 'Chemistry',
      icon: 'experiment',
    },
    physics: {
      it: 'Fisica',
      en: 'Physics',
      icon: 'rocket_launch',
    },
    science: {
      it: 'Scienze',
      en: 'Science',
      icon: 'biotech',
    },
    biology: {
      it: 'Biologia',
      en: 'Biology',
      icon: 'genetics',
    },
    law: {
      it: 'Diritto',
      en: 'Law',
      icon: 'gavel',
    },
    geography: {
      it: 'Geografia',
      en: 'Geography',
      icon: 'globe',
    },
    art: {
      it: 'Arte',
      en: 'Art',
      icon: 'brush',
    },
    music: {
      it: 'Musica',
      en: 'Music',
      icon: 'music_note',
    },
    philosophy: {
      it: 'Filosofia',
      en: 'Philosophy',
      icon: 'cognition',
    },
    pe: {
      it: 'Educazione fisica',
      en: 'Physical Education',
      icon: 'steps'
    },
    other: {
      it: 'Altro',
      en: 'Other',
      icon: 'more_horiz'
    }
  };
  
  public schools: any = {
    high_school: {
      it: 'Scuola superiore',
      en: 'High school',
    },
    middle_school: {
      it: 'Scuola media',
      en: 'Middle school',
    },
    elementary_school: {
      it: 'Scuola elementare',
      en: 'Elementary school',
    },
    university: {
      it: 'Università',
      en: 'University',
    },
    other: {
      it: 'Altro',
      en: 'Other'
    }
  };

  public labels: any = {
    by: {
      it: 'Di',
      en: 'By',
    },
    comment: {
      it: 'Commenta',
      en: 'Comment',
    },
    comments: {
      it: 'Commenti',
      en: 'Comments',
    },
    rateThisNote: {
      it: 'Valuta questo appunto',
      en: 'Rate this note',
    },
    answer: {
      it: 'Rispondi',
      en: 'Reply',
    },
    answerSingular: {
      it: 'Risposta',
      en: 'Reply',
    },
    answerPlural: {
      it: 'Risposte',
      en: 'Replies',
    },
    cancel: {
      it: 'Annulla',
      en: 'Cancel',
    },
    leaveAComment: {
      it: 'Lascia un commento',
      en: 'Leave a comment',
    },
    answerTheComment: {
      it: 'Rispondi al commento',
      en: 'Reply to the comment',
    },
    images: {
      it: 'Immagini',
      en: 'Images',
    },
    videos: {
      it: 'Video',
      en: 'Videos',
    },
    documents: {
      it: 'Documenti',
      en: 'Documents',
    },
    login: {
      it: 'Accedi',
      en: 'Login',
    },
    register: {
      it: 'Registrati',
      en: 'Sign up',
    },
    emailRequired: {
      it: 'Inserisci un indirizzo email',
      en: 'Enter an email address',
    },
    invaildEmail: {
      it: 'Indirizzo email non valido',
      en: 'Invalid email address',
    },
    passwordRequired: {
      it: 'Inserisci una password',
      en: 'Enter a password',
    },
    usernameRequired: {
      it: 'Inserisci uno username',
      en: 'Enter a username',
    },
    birthRequired: {
      it: 'Inserisci la tua data di nascita',
      en: 'Enter your date of birth',
    },
    birthInFuture: {
      it: 'La data di nascita non può essere nel futuro',
      en: 'The date of birth cannot be in the future',
    },
    genderRequired: {
      it: 'Inserisci il tuo genere',
      en: 'Enter your gender',
    },
    birthDate: {
      it: 'Data di nascita',
      en: 'Birth date',
    },
    birthDateAndGender: {
      it: 'Data di nascita e genere',
      en: 'Birth date and gender',
    },
    gender: {
      it: 'Genere',
      en: 'Gender',
    },
    male: {
      it: 'Uomo',
      en: 'Male',
    },
    female: {
      it: 'Donna',
      en: 'Female',
    },
    genderNotSpecified: {
      it: 'Preferisco non specificare',
      en: 'I prefer not to specify',
    },
    emailAndPassword: {
      it: 'Email e password',
      en: 'Email and password'
    },
    next: {
      it: 'Avanti',
      en: 'Next'
    },
    back: {
      it: 'Indietro',
      en: 'Back'
    },
    emailAlreadyExists: {
      it: 'Email già esistente',
      en: 'Email already exists'
    },
    role: {
      it: 'Ruolo',
      en: 'Role'
    },
    // Grado della nota (elementari ... università): editor e filtri della ricerca
    noteLevel: {
      it: 'Livello',
      en: 'Level'
    },
    // Profilo (registrazione e modifica): dove si studia o si insegna
    profileInstitute: {
      it: 'Istituto',
      en: 'Institution'
    },
    // Profilo: il campo "subject" cambia nome con il ruolo
    profileStudyPath: {
      it: 'Campo di studi',
      en: 'Field of study'
    },
    profileTaughtSubject: {
      it: 'Materia insegnata',
      en: 'Subject taught'
    },
    description: {
      it: 'Descrizione',
      en: 'Description'
    },
    teacher: {
      it: 'Insegnante',
      en: 'Teacher'
    },
    student: {
      it: 'Studente',
      en: 'Student'
    },
    other: {
      it: 'Altro',
      en: 'Other'
    },
    noteNotFound: {
      it: 'Appunto non trovato',
      en: 'Note not found'
    },
    noteNotFoundSubtext: {
      it: "Ci dispiace, ma l'appunto che stai cercando non esiste o è stato eliminato",
      en: 'We are sorry, but the note you are looking for does not exist or has been deleted'
    },
    accountSuccessfullyRegistered: {
      it: 'Account registrato con successo!',
      en: 'Account successfully registered!'
    },
    subject: {
      it: 'Materia',
      en: 'Subject'
    },
    emailDoesntExist: {
      it: 'Questa email non esiste',
      en: 'This email does not exist'
    },
    wrongPassword: {
      it: 'Password errata',
      en: 'Wrong password'
    },
    alreadyRegistered: {
      it: 'Hai già un account? Accedi',
      en: 'Already have an account? Log in'
    },
    notAlreadyRegistered: {
      it: 'Non hai un account? Registrati',
      en: "Don't have an account? Sign up"
    },
    copiedToClipboard: {
      it: 'Copiato negli appunti',
      en: 'Copied to clipboard'
    },
    copyCode: {
      it: 'Copia',
      en: 'Copy'
    },
    codeCopied: {
      it: 'Copiato!',
      en: 'Copied!'
    },
    accessFirst: {
      it: 'Non puoi procedere senza aver prima effettuato l\'accesso',
      en: 'You cannot proceed without logging in first'
    },
    userNotFound: {
      it: 'Utente non trovato',
      en: 'User not found'
    },
    userNotFoundSubtext: {
      it: 'Ci dispiace, ma l\'utente che stai cercando non esiste o è stato eliminato',
      en: 'Sorry, but the user you are looking for does not exist or has been deleted'
    },
    exit: {
      it: 'Esci',
      en: 'Exit'
    },
    myProfile: {
      it: 'Il mio profilo',
      en: 'My profile'
    },
    downloadMarkdown: {
      it: 'Markdown (.md)',
      en: 'Markdown (.md)'
    },
    downloadNote: {
      it: "Scarica l'appunto",
      en: 'Download the note'
    },
    exportPdf: {
      it: 'PDF',
      en: 'PDF'
    },
    loadImage: {
      it: 'Carica immagine',
      en: 'Upload image'
    },
    deleteImage: {
      it: 'Elimina immagine',
      en: 'Delete image'
    },
    personalInfos: {
      it: 'Informazioni personali',
      en: 'Personal information'
    },
    profileSection: {
      it: 'Profilo',
      en: 'Profile',
    },
    educationSection: {
      it: 'Istruzione',
      en: 'Education',
    },
    teaches: {
      it: 'Insegna',
      en: 'Teaches'
    },
    teachesAt: {
      it: 'Insegna presso',
      en: 'Teaches at'
    },
    studies: {
      it: 'Studia',
      en: 'Studies'
    },
    studiesAt: {
      it: 'Studia presso',
      en: 'Studies at'
    },
    at: {
      it: 'presso',
      en: 'at'
    },
    title: {
      it: 'Titolo',
      en: 'Title'
    },
    createNote: {
      it: 'Crea un nuovo appunto',
      en: 'Create a new note'
    },
    updateNote: {
      it: "Aggiorna l'appunto",
      en: 'Update the note'
    },
    addTag: {
      it: 'Aggiungi tag...',
      en: 'Add tag...'
    },
    publish: {
      it: 'Pubblica',
      en: 'Publish'
    },
    titleEmptyError: {
      it: 'Il titolo non può essere vuoto',
      en: 'The title cannot be empty'
    },
    descriptionEmptyError: {
      it: 'La descrizione non può essere vuota',
      en: 'The description cannot be empty'
    },
    markdownEmptyError: {
      it: 'Il markdown non può essere vuoto',
      en: 'The markdown cannot be empty'
    },
    markdownMinCharsError: {
      it: 'Il markdown deve contenere almeno 100 caratteri',
      en: 'Markdown must contain at least 100 characters'
    },
    text: {
      it: 'Testo',
      en: 'Text'
    },
    insert: {
      it: 'Inserisci',
      en: 'Insert'
    },
    load: {
      it: 'Carica',
      en: 'Upload'
    },
    italic: {
      it: 'Corsivo',
      en: 'Italic'
    },
    bold: {
      it: 'Grassetto',
      en: 'Bold'
    },
    strikethrough: {
      it: 'Barrato',
      en: 'Strikethrough'
    },
    bulleted_list: {
      it: 'Elenco puntato',
      en: 'Bulleted list'
    },
    numbered_list: {
      it: 'Elenco numerato',
      en: 'Numbered list'
    },
    image: {
      it: 'Immagine',
      en: 'Image'
    },
    quotation: {
      it: 'Citazione',
      en: 'Quotation'
    },
    inline_code: {
      it: 'Codice in linea',
      en: 'Inline code'
    },
    code_block: {
      it: 'Blocco di codice',
      en: 'Code block'
    },
    table: {
      it: 'Tabella',
      en: 'Table'
    },
    horizontal_line: {
      it: 'Linea orizzontale',
      en: 'Horizontal line'
    },
    undo : {
      it: 'Annulla',
      en: 'Undo'
    },
    redo: {
      it: 'Ripeti',
      en: 'Redo'
    },
    underline: {
      it: 'Sottolineato',
      en: 'Underline'
    },
    highlight: {
      it: 'Evidenziato',
      en: 'Highlight'
    },
    superscript: {
      it: 'Apice',
      en: 'Superscript'
    },
    subscript: {
      it: 'Pedice',
      en: 'Subscript'
    },
    task_list: {
      it: 'Elenco attività',
      en: 'Task list'
    },
    callout: {
      it: 'Riquadro callout',
      en: 'Callout box'
    },
    inline_latex: {
      it: 'LaTeX in linea',
      en: 'Inline LaTeX'
    },
    block_latex: {
      it: 'Blocco LaTeX',
      en: 'LaTeX block'
    },
    mermaid_diagram: {
      it: 'Diagramma Mermaid',
      en: 'Mermaid diagram'
    },
    flowchart: {
      it: 'Diagramma di flusso',
      en: 'Flowchart'
    },
    flowchart_horizontal: {
      it: 'Diagramma di flusso orizzontale',
      en: 'Horizontal flowchart'
    },
    mindmap: {
      it: 'Mappa mentale',
      en: 'Mindmap'
    },
    gantt_chart: {
      it: 'Diagramma di Gantt',
      en: 'Gantt chart'
    },
    sequence_diagram: {
      it: 'Diagramma di sequenza',
      en: 'Sequence diagram'
    },
    pie_chart: {
      it: 'Grafico a torta',
      en: 'Pie chart'
    },
    xy_chart: {
      it: 'Grafico XY',
      en: 'XY chart'
    },
    class_diagram: {
      it: 'Diagramma delle classi',
      en: 'Class diagram'
    },
    state_diagram: {
      it: 'Diagramma di stato',
      en: 'State diagram'
    },
    er_diagram: {
      it: 'Diagramma ER',
      en: 'ER diagram'
    },
    diagram_group_flows: {
      it: 'Flussi e processi',
      en: 'Flows and processes'
    },
    diagram_group_charts: {
      it: 'Grafici',
      en: 'Charts'
    },
    diagram_group_structures: {
      it: 'Strutture e sistemi',
      en: 'Structures and systems'
    },
    diagram_group_planning: {
      it: 'Pianificazione e strategia',
      en: 'Planning and strategy'
    },
    diagram_group_data: {
      it: 'Dati',
      en: 'Data'
    },
    zenuml_diagram: {
      it: 'Diagramma di sequenza (ZenUML)',
      en: 'Sequence diagram (ZenUML)'
    },
    c4beta_diagram: {
      it: 'Diagramma C4 (nuova sintassi)',
      en: 'C4 diagram (new syntax)'
    },
    json_diagram: {
      it: 'Struttura JSON',
      en: 'JSON structure'
    },
    yaml_diagram: {
      it: 'Struttura YAML',
      en: 'YAML structure'
    },
    user_journey: {
      it: 'Percorso utente',
      en: 'User journey'
    },
    swimlane_diagram: {
      it: 'Diagramma a corsie',
      en: 'Swimlane diagram'
    },
    agent_flow: {
      it: 'Flusso di agenti',
      en: 'Agent flow'
    },
    event_modeling: {
      it: 'Event modeling',
      en: 'Event modeling'
    },
    radar_chart: {
      it: 'Grafico radar',
      en: 'Radar chart'
    },
    sankey_diagram: {
      it: 'Diagramma di Sankey',
      en: 'Sankey diagram'
    },
    quadrant_chart: {
      it: 'Grafico a quadranti',
      en: 'Quadrant chart'
    },
    treemap_chart: {
      it: 'Treemap',
      en: 'Treemap'
    },
    venn_diagram: {
      it: 'Diagramma di Venn',
      en: 'Venn diagram'
    },
    c4_diagram: {
      it: 'Diagramma C4',
      en: 'C4 diagram'
    },
    architecture_diagram: {
      it: 'Diagramma di architettura',
      en: 'Architecture diagram'
    },
    block_diagram: {
      it: 'Diagramma a blocchi',
      en: 'Block diagram'
    },
    packet_diagram: {
      it: 'Diagramma di pacchetto',
      en: 'Packet diagram'
    },
    requirement_diagram: {
      it: 'Diagramma dei requisiti',
      en: 'Requirement diagram'
    },
    usecase_diagram: {
      it: "Casi d'uso",
      en: 'Use case diagram'
    },
    git_graph: {
      it: 'Grafo Git',
      en: 'Git graph'
    },
    file_tree: {
      it: 'Albero dei file',
      en: 'File tree'
    },
    railroad_diagram: {
      it: 'Diagramma sintattico (railroad)',
      en: 'Railroad diagram'
    },
    timeline_diagram: {
      it: 'Linea del tempo',
      en: 'Timeline'
    },
    kanban_board: {
      it: 'Bacheca Kanban',
      en: 'Kanban board'
    },
    ishikawa_diagram: {
      it: 'Diagramma di Ishikawa',
      en: 'Ishikawa diagram'
    },
    wardley_map: {
      it: 'Mappa di Wardley',
      en: 'Wardley map'
    },
    cynefin_framework: {
      it: 'Modello Cynefin',
      en: 'Cynefin framework'
    },
    remove_formatting: {
      it: 'Rimuovi formattazione',
      en: 'Remove formatting'
    },
    notes: {
      it: 'Appunti',
      en: 'Notes'
    },
    edit: {
      it: 'Modifica',
      en: 'Edit'
    },
    delete: {
      it: 'Elimina',
      en: 'Delete'
    },
    update: {
      it: 'Aggiorna',
      en: 'Update'
    },
    search: {
      it: 'Cerca',
      en: 'Search'
    },
    users: {
      it: 'Utenti',
      en: 'Users'
    },
    rating: {
      it: 'Valutazione',
      en: 'Rating'
    },
    apply: {
      it: 'Applica',
      en: 'Apply'
    },
    type: {
      it: "Tipo",
      en: "Type"
    },
    clear: {
      it: 'Pulisci',
      en: 'Clear'
    },
    all: {
      it: 'Qualsiasi',
      en: 'All'
    },
    tags: {
      it: 'Tag',
      en: 'Tags',
    },
    preview: {
      it: 'Anteprima',
      en: 'Preview',
    },
    markdownFormatting: {
      it: 'Formattazione markdown',
      en: 'Markdown formatting',
    },
    link: {
      it: 'Link',
      en: 'Link',
    },
    insertLinkTitle: {
      it: 'Inserisci il link e il testo da mostrare',
      en: 'Enter the link and the text to display',
    },
    insertLinkDialog: {
      it: 'Inserisci link',
      en: 'Insert link',
    },
    insertImageDialog: {
      it: 'Inserisci immagine',
      en: 'Insert image',
    },
    insertImageHint: {
      it: "Inserisci l'URL dell'immagine e una breve descrizione",
      en: 'Enter the image URL and a short description',
    },
    insertImageUploadHint: {
      it: "Carica un'immagine dal dispositivo o inserisci il suo URL",
      en: 'Upload an image from your device or enter its URL',
    },
    insertImageAttachmentsHint: {
      it: "Scegli un'immagine dell'appunto, caricane una dal dispositivo o inserisci un URL",
      en: "Choose one of the note's images, upload one from your device or enter a URL",
    },
    fromAttachments: {
      it: "Dagli allegati dell'appunto",
      en: "From the note's attachments",
    },
    insertAttachment: {
      it: 'Inserisci {name}',
      en: 'Insert {name}',
    },
    imagesDragHint: {
      it: 'Trascinale nel testo per inserirle',
      en: 'Drag them into the text to insert them',
    },
    imagesReorderDragHint: {
      it: 'Trascina per riordinare o nel testo per inserire',
      en: 'Drag to reorder, or into the text to insert',
    },
    attachmentNotReady: {
      it: 'La foto è ancora in preparazione: riprova tra un attimo.',
      en: 'The photo is still being prepared: try again in a moment.',
    },
    uploadFromDevice: {
      it: 'Carica dal dispositivo',
      en: 'Upload from device',
    },
    uploadFromDeviceHint: {
      it: "Diventa un allegato dell'appunto. Puoi anche incollare o trascinare le immagini nel testo.",
      en: 'It becomes an attachment of the note. You can also paste or drop images into the text.',
    },
    orSeparator: {
      it: 'oppure',
      en: 'or',
    },
    imageUploadPlaceholder: {
      it: 'Caricamento di {name}…',
      en: 'Uploading {name}…',
    },
    inlineImagesOnly: {
      it: 'Nel testo si possono inserire solo immagini (SVG escluso): gli altri file vanno tra gli allegati.',
      en: 'Only images (not SVG) can be inserted into the text: add other files as attachments.',
    },
    altText: {
      it: 'Descrizione (testo alternativo)',
      en: 'Description (alt text)',
    },
    imageUrl: {
      it: 'URL immagine',
      en: 'Image URL',
    },
    uploadDocument: {
      it: 'Carica documento',
      en: 'Upload document',
    },
    uploadDocumentHint: {
      it: 'PDF (max 10 pagine), Word, Excel, CSV, PowerPoint, LibreOffice, RTF, ePub, Jupyter, LaTeX o Typst, convertito in Markdown',
      en: 'PDF (up to 10 pages), Word, Excel, CSV, PowerPoint, LibreOffice, RTF, ePub, Jupyter, LaTeX or Typst, converted to Markdown',
    },
    dropOnePdf: {
      it: 'I PDF si convertono uno alla volta: trascinane uno solo',
      en: 'PDFs are converted one at a time: drop just one',
    },
    documentUnsupported: {
      it: 'Formato non supportato: usa .pdf, .docx, .odt, .rtf, .epub, .xlsx, .csv, .tsv, .pptx, .ipynb, .tex o .typ.',
      en: 'Unsupported format: use .pdf, .docx, .odt, .rtf, .epub, .xlsx, .csv, .tsv, .pptx, .ipynb, .tex or .typ.',
    },
    noteUnsafeHtml: {
      it: "L'appunto contiene HTML che non è stato possibile rendere sicuro: togli i tag HTML scritti a mano (es. <script>, <iframe>, <style>) e riprova.",
      en: 'The note contains HTML that could not be made safe: remove the hand-written HTML tags (e.g. <script>, <iframe>, <style>) and try again.',
    },
    documentTooLong: {
      it: 'Il documento convertito supera 1 MB di testo: dividilo in parti più piccole.',
      en: 'The converted document is over 1 MB of text: split it into smaller parts.',
    },
    documentTooLarge: {
      it: 'Documento troppo grande: massimo 20 MB.',
      en: 'Document too large: max 20 MB.',
    },
    documentConvertFailed: {
      it: 'Impossibile leggere il documento: potrebbe essere danneggiato o protetto da password.',
      en: 'Could not read the document: it may be damaged or password-protected.',
    },
    diagramZoomIn: {
      it: 'Ingrandisci',
      en: 'Zoom in',
    },
    diagramZoomOut: {
      it: 'Riduci',
      en: 'Zoom out',
    },
    diagramZoomReset: {
      it: 'Ripristina la vista',
      en: 'Reset view',
    },
    attachmentsPreparing: {
      it: 'Ottimizzazione delle foto in corso…',
      en: 'Optimizing photos…',
    },
    attachmentsLimitImages: {
      it: 'Puoi allegare al massimo 10 foto: quelle in più non sono state aggiunte.',
      en: 'You can attach up to 10 photos: the extra ones were not added.',
    },
    attachmentsLimitVideos: {
      it: 'Puoi allegare al massimo 5 video: quelli in più non sono stati aggiunti.',
      en: 'You can attach up to 5 videos: the extra ones were not added.',
    },
    attachmentsLimitDocuments: {
      it: 'Puoi allegare al massimo 5 documenti: quelli in più non sono stati aggiunti.',
      en: 'You can attach up to 5 documents: the extra ones were not added.',
    },
    attachmentsSavedOnUpdate: {
      it: 'Gli allegati aggiunti o rimossi vengono salvati con «Aggiorna», insieme al testo.',
      en: 'Added or removed attachments are saved with "Update", together with the text.',
    },
    attachmentDelete: {
      it: 'Rimuovi {name}',
      en: 'Remove {name}',
    },
    attachmentRestore: {
      it: 'Ripristina {name}',
      en: 'Restore {name}',
    },
    attachmentRemoveReferenced: {
      it: "Il testo dell'appunto richiama «{name}»: dopo il salvataggio quel collegamento non funzionerà più. Rimuoverlo comunque?",
      en: `The note's text links to "{name}": after saving, that link will stop working. Remove it anyway?`,
    },
    attachmentRemoveConfirm: {
      it: 'Rimuovi',
      en: 'Remove',
    },
    attachmentsSending: {
      it: 'Invio degli allegati… {n}%',
      en: 'Sending attachments… {n}%',
    },
    attachmentsSaving: {
      it: "Salvataggio dell'appunto…",
      en: 'Saving the note…',
    },
    attachmentsTooMany: {
      it: 'Troppi allegati: al massimo 10 foto, 5 video e 5 documenti.',
      en: 'Too many attachments: up to 10 photos, 5 videos and 5 documents.',
    },
    attachmentsTooLarge: {
      it: 'Un allegato è troppo grande: rimuovilo e riprova.',
      en: 'An attachment is too large: remove it and try again.',
    },
    noteChangedMeanwhile: {
      it: "L'appunto è stato modificato nel frattempo (forse da un'altra scheda): ricaricalo e riprova.",
      en: 'The note was changed in the meantime (maybe in another tab): reload it and try again.',
    },
    attachmentsInvalidImages: {
      it: 'Alcuni file non sono immagini valide e non sono stati aggiunti.',
      en: 'Some files are not valid images and were not added.',
    },
    pdfTooLarge: {
      it: 'PDF troppo grande: massimo 14 MB.',
      en: 'PDF too large: max 14 MB.',
    },
    pdfTooManyPages: {
      it: 'Il PDF ha {n} pagine: il massimo è 10.',
      en: 'The PDF has {n} pages: the maximum is 10.',
    },
    pdfConvertFailed: {
      it: 'Conversione del PDF non riuscita, riprova.',
      en: 'PDF conversion failed, please try again.',
    },
    pdfConverting: {
      it: 'Conversione del PDF',
      en: 'Converting the PDF',
    },
    scanConverting: {
      it: 'Trascrizione degli appunti',
      en: 'Transcribing your notes',
    },
    upToAMinute: {
      it: 'Può richiedere fino a un minuto',
      en: 'This can take up to a minute',
    },
    documentServiceUnavailable: {
      it: 'Servizio di conversione non raggiungibile, riprova più tardi.',
      en: 'Conversion service unavailable, please try again later.',
    },
    documentEmpty: {
      it: 'Il documento non contiene testo da importare.',
      en: 'The document has no text to import.',
    },
    uploadMarkdown: {
      it: 'Carica Markdown',
      en: 'Upload Markdown',
    },
    importContent: {
      it: 'Importa',
      en: 'Import',
    },
    uploadMarkdownHint: {
      it: 'Importa un file .md o .txt',
      en: 'Import a .md or .txt file',
    },
    writeHerePlaceholder: {
      it: 'Scrivi qui il tuo appunto in Markdown, o trascina qui i documenti da convertire…',
      en: 'Write your note here in Markdown, or drop documents here to convert them…',
    },
    startWritingOr: {
      it: 'Inizia a scrivere oppure:',
      en: 'Start writing or:',
    },
    scanNotes: {
      it: 'Scansiona appunti',
      en: 'Scan notes',
    },
    scanNotesHint: {
      it: 'Fino a 4 foto di appunti scritti a mano, convertite in Markdown',
      en: 'Up to 4 photos of handwritten notes, converted to Markdown',
    },
    scanDialogHint: {
      it: "Fino a {n} foto di appunti scritti a mano: verranno convertite in Markdown nell'ordine mostrato.",
      en: 'Up to {n} photos of handwritten notes: they will be converted to Markdown in the order shown.',
    },
    scanAddPhoto: {
      it: 'Aggiungi foto',
      en: 'Add photo',
    },
    scanFromGallery: {
      it: 'Dalla galleria',
      en: 'From gallery',
    },
    scanChooseImages: {
      it: 'Scegli immagini',
      en: 'Choose images',
    },
    scanConvert: {
      it: 'Converti',
      en: 'Convert',
    },
    scanCropTitle: {
      it: 'Ritaglia foto',
      en: 'Crop photo',
    },
    scanCropHint: {
      it: 'Trascina i bordi per tenere solo gli appunti',
      en: 'Drag the edges to keep only the notes',
    },
    scanUsePhoto: {
      it: 'Usa foto',
      en: 'Use photo',
    },
    scanApplyCrop: {
      it: 'Applica',
      en: 'Apply',
    },
    scanMoveBack: {
      it: 'Sposta prima',
      en: 'Move earlier',
    },
    scanMoveForward: {
      it: 'Sposta dopo',
      en: 'Move later',
    },
    scanNotAnImage: {
      it: "Il file scelto non è un'immagine valida.",
      en: 'The selected file is not a valid image.',
    },
    scanImageTooLarge: {
      it: '"{name}" è troppo grande e non è stata aggiunta.',
      en: '"{name}" is too large and was not added.',
    },
    scanTooLargeTotal: {
      it: 'Le foto sono troppo pesanti in tutto: rimuovine una.',
      en: 'The photos are too large in total: remove one.',
    },
    scanImageRejected: {
      it: "La foto {n} non è stata accettata: prova con un'altra immagine.",
      en: 'Photo {n} was not accepted: try another image.',
    },
    scanLimitReached: {
      it: 'Puoi aggiungere al massimo {n} foto per volta.',
      en: 'You can add up to {n} photos at a time.',
    },
    errorNetwork: {
      it: 'Server non raggiungibile: controlla la connessione e riprova tra qualche secondo.',
      en: 'Server unreachable: check your connection and try again in a few seconds.',
    },
    errorTimeout: {
      it: 'Il server non risponde, riprova più tardi.',
      en: 'The server is not responding, please try again later.',
    },
    errorBadRequest: {
      it: 'Dati non validi, controlla e riprova.',
      en: 'Invalid data, please check and try again.',
    },
    errorLoginRequired: {
      it: 'Accedi per continuare.',
      en: 'Log in to continue.',
    },
    securitySection: {
      it: 'Accesso e sicurezza',
      en: 'Sign-in and security',
    },
    loginEmail: {
      it: 'Email di accesso',
      en: 'Sign-in email',
    },
    loginEmailDescription: {
      it: "L'indirizzo che usi per accedere. Per cambiarlo serve la password attuale.",
      en: 'The address you use to sign in. You need your current password to change it.',
    },
    passwordDescription: {
      it: 'Dopo il cambio resterai connesso su questo dispositivo, mentre sugli altri dovrai accedere di nuovo.',
      en: "After changing it you'll stay signed in on this device, but you'll have to sign in again on the others.",
    },
    changeEmail: {
      it: 'Cambia email',
      en: 'Change email',
    },
    changePassword: {
      it: 'Cambia password',
      en: 'Change password',
    },
    changeEmailDialogText: {
      it: 'Inserisci il nuovo indirizzo e la password attuale per confermare.',
      en: 'Enter the new address and your current password to confirm.',
    },
    changePasswordDialogText: {
      it: 'Gli altri dispositivi verranno disconnessi; su questo resterai connesso.',
      en: "Your other devices will be signed out; you'll stay signed in on this one.",
    },
    newEmail: {
      it: 'Nuova email',
      en: 'New email',
    },
    currentPassword: {
      it: 'Password attuale',
      en: 'Current password',
    },
    newPassword: {
      it: 'Nuova password',
      en: 'New password',
    },
    currentPasswordRequired: {
      it: 'Inserisci la password attuale',
      en: 'Enter your current password',
    },
    newPasswordRequired: {
      it: 'Inserisci la nuova password',
      en: 'Enter the new password',
    },
    samePassword: {
      it: 'La nuova password deve essere diversa da quella attuale',
      en: 'The new password must be different from the current one',
    },
    saveChanges: {
      it: 'Salva',
      en: 'Save',
    },
    savingChanges: {
      it: 'Salvataggio…',
      en: 'Saving…',
    },
    emailChanged: {
      it: 'Email aggiornata',
      en: 'Email updated',
    },
    passwordChanged: {
      it: 'Password aggiornata. Gli altri dispositivi sono stati disconnessi.',
      en: 'Password updated. Your other devices have been signed out.',
    },
    dangerZone: {
      it: 'Zona pericolosa',
      en: 'Danger zone',
    },
    deleteAccount: {
      it: 'Elimina account',
      en: 'Delete account',
    },
    deleteAccountDescription: {
      it: "Il tuo profilo verrà eliminato definitivamente insieme a tutti i tuoi appunti, compresi i loro allegati, le valutazioni e i commenti ricevuti. Verranno eliminati anche i commenti, i like e le valutazioni che hai lasciato. L'operazione è irreversibile.",
      en: "Your profile will be permanently deleted along with all your notes, including their attachments and the ratings and comments they received. The comments, likes and ratings you left will be deleted too. This can't be undone.",
    },
    deleteNoteConfirm: {
      it: "Sei sicuro di voler eliminare l'appunto «{title}»? Verranno eliminati anche allegati, commenti e valutazioni, e non si potrà annullare.",
      en: 'Are you sure you want to delete the note "{title}"? Its attachments, comments and ratings will be deleted too, and this cannot be undone.',
    },
    deleteAccountConfirm: {
      it: 'Vuoi davvero eliminare il tuo account? Il profilo, gli appunti, i commenti, i like e le valutazioni verranno eliminati e non potranno essere recuperati.',
      en: "Do you really want to delete your account? Your profile, notes, comments, likes and ratings will be deleted and can't be recovered.",
    },
    typeUsernameToConfirm: {
      it: 'Per confermare, scrivi il tuo username: {username}',
      en: 'To confirm, type your username: {username}',
    },
    deletingAccount: {
      it: 'Eliminazione…',
      en: 'Deleting…',
    },
    accountSuccessfullyDeleted: {
      it: 'Account eliminato con successo!',
      en: 'Account successfully deleted!',
    },
    backToHome: {
      it: 'Torna alla home',
      en: 'Back to home',
    },
    errorForbidden: {
      it: 'Non hai i permessi per farlo.',
      en: "You don't have permission to do that.",
    },
    commentMenu: {
      it: 'Altre azioni',
      en: 'More actions',
    },
    reportComment: {
      it: 'Segnala',
      en: 'Report',
    },
    deleteCommentConfirm: {
      it: 'Eliminare questo commento? Non si potrà recuperare.',
      en: "Delete this comment? It can't be recovered.",
    },
    deleteCommentWithRepliesConfirm: {
      it: 'Eliminare questo commento e le sue risposte? Non si potranno recuperare.',
      en: "Delete this comment and its replies? They can't be recovered.",
    },
    commentDeleted: {
      it: 'Commento eliminato',
      en: 'Comment deleted',
    },
    errorSessionExpired: {
      it: 'Sessione scaduta: accedi di nuovo.',
      en: 'Session expired: please log in again.',
    },
    errorNotFound: {
      it: 'Contenuto non trovato: potrebbe essere stato eliminato.',
      en: 'Content not found: it may have been deleted.',
    },
    errorUnreadableFile: {
      it: 'File danneggiato o protetto.',
      en: 'The file is damaged or protected.',
    },
    errorServiceUnavailable: {
      it: 'Servizio momentaneamente non disponibile, riprova tra qualche secondo.',
      en: 'Service temporarily unavailable, please try again in a few seconds.',
    },
    errorServer: {
      it: 'Errore del server, riprova più tardi.',
      en: 'Server error, please try again later.',
    },
    scanFailed: {
      it: 'Conversione non riuscita, riprova.',
      en: 'Conversion failed, please try again.',
    },
    rotateLeft: {
      it: 'Ruota a sinistra',
      en: 'Rotate left',
    },
    rotateRight: {
      it: 'Ruota a destra',
      en: 'Rotate right',
    },
    noteDetails: {
      it: 'Dettagli',
      en: 'Details',
    },
    noteDetailsHint: {
      it: "Come apparirà l'appunto nella ricerca",
      en: 'How the note will appear in search',
    },
    noteContent: {
      it: 'Contenuto',
      en: 'Content',
    },
    noteContentHint: {
      it: 'Scritto in Markdown, almeno 100 caratteri',
      en: 'Written in Markdown, at least 100 characters',
    },
    attachments: {
      it: 'Allegati',
      en: 'Attachments',
    },
    optional: {
      it: 'Facoltativi',
      en: 'Optional',
    },
    stepOptional: {
      it: 'Facoltativo',
      en: 'Optional',
    },
    stepCompleted: {
      it: 'Completato',
      en: 'Completed',
    },
    stepEditable: {
      it: 'Modificabile',
      en: 'Editable',
    },
    reorder_hint: {
      it: 'Trascina per riordinare',
      en: 'Drag to reorder',
    },
    viewWrite: {
      it: 'Scrivi',
      en: 'Write',
    },
    viewSplit: {
      it: 'Affiancato',
      en: 'Split',
    },
    viewMode: {
      it: 'Modalità di visualizzazione',
      en: 'View mode',
    },
    missingFields: {
      it: 'Mancano',
      en: 'Missing',
    },
    readyToPublish: {
      it: 'Pronta per la pubblicazione',
      en: 'Ready to publish',
    },
    viewerClose: {
      it: 'Chiudi',
      en: 'Close',
    },
    viewerPrevious: {
      it: 'Precedente',
      en: 'Previous',
    },
    viewerNext: {
      it: 'Successivo',
      en: 'Next',
    },
    viewerFullscreen: {
      it: 'Schermo intero (F)',
      en: 'Fullscreen (F)',
    },
    viewerExitFullscreen: {
      it: 'Esci da schermo intero',
      en: 'Exit fullscreen',
    },
    viewerOpenOriginal: {
      it: 'Apri originale',
      en: 'Open original',
    },
    viewerDownload: {
      it: 'Scarica',
      en: 'Download',
    },
    viewerDownloadError: {
      it: "Download non riuscito. Riprova, oppure apri l'originale.",
      en: 'Download failed. Try again, or open the original.',
    },
    viewerLoadError: {
      it: 'Impossibile caricare il file',
      en: 'Unable to load the file',
    },
    filterBy: {
      it: 'Filtra per {x}',
      en: 'Filter by {x}',
    },
    noRatings: {
      it: 'Nessun voto',
      en: 'No ratings',
    },
    ratingsCount: {
      it: '{n} voti',
      en: '{n} ratings',
    },
    ratingsCountOne: {
      it: '1 voto',
      en: '1 rating',
    },
    ratingOutOfFive: {
      it: '{x} su 5',
      en: '{x} out of 5',
    },
    imageLoading: {
      it: 'Caricamento dell\'immagine…',
      en: 'Loading image…',
    },
    language: {
      it: 'Lingua',
      en: 'Language',
    },
    sortBy: {
      it: 'Ordina per',
      en: 'Sort by',
    },
    sort_recent: {
      it: 'Più recenti',
      en: 'Most recent',
    },
    sort_oldest: {
      it: 'Meno recenti',
      en: 'Oldest',
    },
    sort_rating: {
      it: 'Voto migliore',
      en: 'Top rated',
    },
    sort_worst: {
      it: 'Voto peggiore',
      en: 'Lowest rated',
    },
    sort_popular: {
      it: 'Più votati',
      en: 'Most rated',
    },
    sort_title: {
      it: 'Titolo (A-Z)',
      en: 'Title (A-Z)',
    },
    readyShort: {
      it: 'Pronta',
      en: 'Ready',
    },
    toComplete: {
      it: '{n} da completare',
      en: '{n} to complete',
    },
    charactersLeft: {
      it: '{n} caratteri di contenuto',
      en: '{n} content characters',
    },
    takePhoto: {
      it: 'Scatta foto',
      en: 'Take photo',
    },
    showHidePassword: {
      it: 'Mostra o nascondi la password',
      en: 'Show or hide password',
    },
    tagRemoved: {
      it: 'Tag rimosso',
      en: 'Tag removed',
    },
    imageAlt: {
      it: 'Immagine',
      en: 'Image',
    },
    videoAlt: {
      it: 'Video',
      en: 'Video',
    },
    documentAlt: {
      it: 'Documento',
      en: 'Document',
    },
    profilePicture: {
      it: 'Immagine del profilo',
      en: 'Profile picture',
    },
    profileStep: {
      it: 'Profilo',
      en: 'Profile',
    },
    profilePictureHint: {
      it: 'Facoltativa, potrai cambiarla dal tuo profilo',
      en: 'Optional, you can change it from your profile',
    },
    // --- Segnalazioni e moderazione ---
    accountSuspendedUntil: {
      it: "Account sospeso fino al {until}.",
      en: "Account suspended until {until}.",
    },
    accountSuspendedPermanently: {
      it: "Account sospeso definitivamente.",
      en: "Account permanently suspended.",
    },
    reportTooMany: {
      it: "Hai inviato troppe segnalazioni, riprova più tardi",
      en: "You've sent too many reports, try again later",
    },
    adminDeleteReplyOfText: {
      it: "La risposta di {name} verrà eliminata. Non si potrà annullare.",
      en: "{name}'s reply will be deleted. This cannot be undone.",
    },
    cannotDeleteContent: {
      it: "Puoi ignorare queste segnalazioni ma non eliminare il contenuto.",
      en: "You can dismiss these reports but not delete the content.",
    },
    cannotDeleteAccount: {
      it: "Solo l'amministratore può eliminare un account, e mai il proprio o quello di chi ha il suo ruolo.",
      en: "Only the administrator can delete an account, never their own or one with the same role.",
    },
    openProfile: {
      it: "Apri il profilo",
      en: "Open the profile",
    },
    firstPage: {
      it: "Prima pagina",
      en: "First page",
    },
    lastPage: {
      it: "Ultima pagina",
      en: "Last page",
    },
    pageRange: {
      it: "{start}–{end} di {total}",
      en: "{start}–{end} of {total}",
    },
    showDetails: {
      it: "Mostra dettagli",
      en: "Show details",
    },
    hideDetails: {
      it: "Nascondi dettagli",
      en: "Hide details",
    },
    noSnapshot: {
      it: "Nessuna copia del contenuto.",
      en: "No copy of the content.",
    },
    yes: {
      it: "sì",
      en: "yes",
    },
    no: {
      it: "no",
      en: "no",
    },
    logDetail_until: {
      it: "Fino al",
      en: "Until",
    },
    logDetail_permanent: {
      it: "Definitivo",
      en: "Permanent",
    },
    logDetail_reason: {
      it: "Motivo del blocco",
      en: "Ban reason",
    },
    logDetail_previous_role: {
      it: "Ruolo precedente",
      en: "Previous role",
    },
    logDetail_reports_closed: {
      it: "Segnalazioni chiuse",
      en: "Reports closed",
    },
    logDetail_from: {
      it: "Da",
      en: "From",
    },
    logDetail_to: {
      it: "A",
      en: "To",
    },
    logDetail_previous_ban: {
      it: "Blocco tolto",
      en: "Lifted ban",
    },
    srvReasonRequired: {
      it: "Scrivi il motivo di questa azione.",
      en: "Write a reason for this action.",
    },
    srvPasswordRequired: {
      it: "Conferma l'azione con la tua password.",
      en: "Confirm this action with your password.",
    },
    srvBanLength: {
      it: "Scegli un blocco da 1 a 3650 giorni, oppure definitivo.",
      en: "Choose a ban between 1 and 3650 days, or a permanent one.",
    },
    srvReportOwnContent: {
      it: "Non puoi segnalare i tuoi contenuti.",
      en: "You can't report your own content.",
    },
    srvReportYourself: {
      it: "Non puoi segnalare te stesso.",
      en: "You can't report yourself.",
    },
    srvLowerRoleOnly: {
      it: "Puoi moderare solo utenti con un ruolo più basso del tuo.",
      en: "You can only moderate users with a lower role than yours.",
    },
    srvModerateYourself: {
      it: "Non puoi moderare te stesso o i tuoi contenuti.",
      en: "You can't moderate yourself or your own content.",
    },
    srvAdminOnlyDelete: {
      it: "Solo l'amministratore può eliminare un account.",
      en: "Only the administrator can delete an account.",
    },
    srvNoOpenReports: {
      it: "Su questo contenuto non ci sono segnalazioni aperte.",
      en: "There are no open reports on this content.",
    },
    srvNotSuspended: {
      it: "Questo utente non è bloccato.",
      en: "This user is not suspended.",
    },
    srvBirthFormat: {
      it: "Data di nascita non valida.",
      en: "Invalid date of birth.",
    },
    srvBirthNotExist: {
      it: "Questa data di nascita non esiste.",
      en: "This date of birth does not exist.",
    },
    srvBirthTooOld: {
      it: "La data di nascita non può essere precedente al 1900.",
      en: "The date of birth cannot be before 1900.",
    },
    srvUsernameBirthRequired: {
      it: "Inserisci username e data di nascita.",
      en: "Enter a username and a date of birth.",
    },
    srvProfileNotFound: {
      it: 'Profilo non trovato: potrebbe essere stato eliminato.',
      en: 'Profile not found: it may have been deleted.',
    },
    errorConflict: {
      it: "L'operazione è in conflitto con lo stato attuale: ricarica e riprova.",
      en: "The request conflicts with the current state: reload and try again.",
    },
    errorTooManyRequests: {
      it: "Troppe richieste: riprova più tardi.",
      en: "Too many requests: please try again later.",
    },
    banReasonLabel: {
      it: "Motivo",
      en: "Reason",
    },
    reportNote: {
      it: "Segnala l'appunto",
      en: "Report note",
    },
    reportUser: {
      it: "Segnala l'utente",
      en: "Report user",
    },
    reportNoteTitle: {
      it: "Segnala l'appunto",
      en: "Report this note",
    },
    reportCommentTitle: {
      it: "Segnala il commento",
      en: "Report this comment",
    },
    reportUserTitle: {
      it: "Segnala l'utente",
      en: "Report this user",
    },
    reportDialogText: {
      it: "La segnalazione è anonima: la vedono solo i moderatori.",
      en: "Reports are anonymous: only moderators can see them.",
    },
    reportReason: {
      it: "Motivo della segnalazione",
      en: "Reason for the report",
    },
    reportSpam: {
      it: "Spam",
      en: "Spam",
    },
    reportSpamHint: {
      it: "Pubblicità, contenuti ripetuti o fuori luogo",
      en: "Advertising, repeated or off-topic content",
    },
    reportOffensive: {
      it: "Offensivo",
      en: "Offensive",
    },
    reportOffensiveHint: {
      it: "Insulti, molestie o incitamento all'odio",
      en: "Insults, harassment or hate speech",
    },
    reportInappropriate: {
      it: "Inappropriato",
      en: "Inappropriate",
    },
    reportInappropriateHint: {
      it: "Contenuti espliciti, violenti o non adatti al sito",
      en: "Explicit, violent or unsuitable content",
    },
    reportCopyright: {
      it: "Violazione del copyright",
      en: "Copyright infringement",
    },
    reportCopyrightHint: {
      it: "Materiale copiato senza permesso",
      en: "Material copied without permission",
    },
    reportMisinformation: {
      it: "Disinformazione",
      en: "Misinformation",
    },
    reportMisinformationHint: {
      it: "Errori gravi o contenuti ingannevoli",
      en: "Serious errors or misleading content",
    },
    reportOther: {
      it: "Altro",
      en: "Other",
    },
    reportOtherHint: {
      it: "Descrivi il problema nei dettagli",
      en: "Describe the problem in the details",
    },
    reportDetails: {
      it: "Dettagli",
      en: "Details",
    },
    reportDetailsPlaceholder: {
      it: "Aggiungi informazioni utili ai moderatori",
      en: "Add information that helps the moderators",
    },
    reportDetailsRequired: {
      it: "Descrivi il problema",
      en: "Describe the problem",
    },
    optionalSingular: {
      it: "facoltativo",
      en: "optional",
    },
    reportSend: {
      it: "Invia segnalazione",
      en: "Send report",
    },
    reportSending: {
      it: "Invio…",
      en: "Sending…",
    },
    reportSent: {
      it: "Segnalazione inviata",
      en: "Report sent",
    },
    reportTargetGone: {
      it: "Il contenuto non esiste più",
      en: "This content no longer exists",
    },
    adminPanel: {
      it: "Pannello",
      en: "Panel",
    },
    backToSearch: {
      it: 'Esci dal pannello e torna alla ricerca',
      en: 'Leave the panel and go back to search',
    },
    openInPanel: {
      it: "Apri nel pannello",
      en: "Open in the panel",
    },
    panelAccessRevoked: {
      it: "Non hai più accesso al pannello di moderazione.",
      en: "You no longer have access to the moderation panel.",
    },
    adminReports: {
      it: "Segnalazioni",
      en: "Reports",
    },
    adminUsers: {
      it: "Utenti",
      en: "Users",
    },
    adminLog: {
      it: "Registro",
      en: "Log",
    },
    staffRole_user: {
      it: "Utente",
      en: "User",
    },
    staffRole_moderator: {
      it: "Moderatore",
      en: "Moderator",
    },
    staffRole_admin: {
      it: "Amministratore",
      en: "Administrator",
    },
    targetType_note: {
      it: "Appunto",
      en: "Note",
    },
    targetType_comment: {
      it: "Commento",
      en: "Comment",
    },
    targetType_user: {
      it: "Utente",
      en: "User",
    },
    targetTypePlural_note: {
      it: "Appunti",
      en: "Notes",
    },
    targetTypePlural_comment: {
      it: "Commenti",
      en: "Comments",
    },
    targetTypePlural_user: {
      it: "Utenti",
      en: "Users",
    },
    filterAll: {
      it: "Tutte",
      en: "All",
    },
    reportTypeFilter: {
      it: "Tipo di contenuto",
      en: "Content type",
    },
    previousPage: {
      it: "Pagina precedente",
      en: "Previous page",
    },
    nextPage: {
      it: "Pagina successiva",
      en: "Next page",
    },
    statReportedContents: {
      it: "Contenuti segnalati",
      en: "Reported contents",
    },
    statOpenReports: {
      it: "Segnalazioni aperte",
      en: "Open reports",
    },
    statUsers: {
      it: "Utenti",
      en: "Users",
    },
    statNotes: {
      it: "Appunti",
      en: "Notes",
    },
    statComments: {
      it: "Commenti",
      en: "Comments",
    },
    statStaff: {
      it: "Moderatori · amministratori",
      en: "Moderators · admins",
    },
    statBanned: {
      it: "Utenti bloccati",
      en: "Banned users",
    },
    reportsQueueEmpty: {
      it: "Nessuna segnalazione aperta.",
      en: "No open reports.",
    },
    reportsCount: {
      it: "{n} segnalazioni",
      en: "{n} reports",
    },
    reportsCountOne: {
      it: "1 segnalazione",
      en: "1 report",
    },
    firstReportedAt: {
      it: "Prima segnalazione:",
      en: "First reported:",
    },
    lastReportedAt: {
      it: "Ultima:",
      en: "Latest:",
    },
    author: {
      it: "Autore",
      en: "Author",
    },
    reportedUser: {
      it: "Utente segnalato",
      en: "Reported user",
    },
    deletedUser: {
      it: "Utente eliminato",
      en: "Deleted user",
    },
    openUserCard: {
      it: "Apri la scheda dell'utente",
      en: "Open the user's card",
    },
    showAllReports: {
      it: "Mostra tutte ({n})",
      en: "Show all ({n})",
    },
    showLess: {
      it: "Mostra meno",
      en: "Show less",
    },
    descriptionShowAll: {
      it: "Mostra tutto",
      en: "Show more",
    },
    cannotModerate: {
      it: "Non puoi moderare questo contenuto: è tuo o di chi ha un ruolo uguale o superiore al tuo.",
      en: "You can't moderate this content: it's yours or belongs to someone with an equal or higher role.",
    },
    untitled: {
      it: "Senza titolo",
      en: "Untitled",
    },
    replyLabel: {
      it: "Risposta",
      en: "Reply",
    },
    openNote: {
      it: "Apri l'appunto",
      en: "Open the note",
    },
    dismissReports: {
      it: "Ignora",
      en: "Dismiss",
    },
    dismissReportsTitle: {
      it: "Ignorare le segnalazioni?",
      en: "Dismiss the reports?",
    },
    dismissReportsText: {
      it: "Le segnalazioni aperte su questo contenuto ({n}) verranno chiuse senza eliminarlo.",
      en: "The open reports on this content ({n}) will be closed without deleting it.",
    },
    deleteNoteTitle: {
      it: "Eliminare l'appunto?",
      en: "Delete the note?",
    },
    deleteCommentTitle: {
      it: "Eliminare il commento?",
      en: "Delete the comment?",
    },
    deleteAccountTitle: {
      it: "Eliminare l'account?",
      en: "Delete the account?",
    },
    adminDeleteNoteText: {
      it: "L'appunto di {name} verrà eliminato con allegati, commenti e valutazioni. Non si potrà annullare.",
      en: "{name}'s note will be deleted with its attachments, comments and ratings. This cannot be undone.",
    },
    adminDeleteNoteNamed: {
      it: "«{title}» verrà eliminato con allegati, commenti e valutazioni. Non si potrà annullare.",
      en: "\"{title}\" will be deleted with its attachments, comments and ratings. This cannot be undone.",
    },
    adminDeleteCommentText: {
      it: "Il commento di {name} verrà eliminato insieme a tutte le sue risposte. Non si potrà annullare.",
      en: "{name}'s comment will be deleted together with all its replies. This cannot be undone.",
    },
    adminDeleteCommentWithRepliesText: {
      it: "Il commento verrà eliminato insieme a tutte le sue risposte. Non si potrà annullare.",
      en: "The comment will be deleted together with all its replies. This cannot be undone.",
    },
    adminDeleteReplyText: {
      it: "La risposta verrà eliminata. Non si potrà annullare.",
      en: "The reply will be deleted. This cannot be undone.",
    },
    adminDeleteUserText: {
      it: "L'account di {name} verrà eliminato con appunti, commenti, like e valutazioni. Non si potrà annullare.",
      en: "{name}'s account will be deleted with their notes, comments, likes and ratings. This cannot be undone.",
    },
    banUser: {
      it: "Blocca",
      en: "Ban",
    },
    banUserTitle: {
      it: "Bloccare {name}?",
      en: "Ban {name}?",
    },
    banUserText: {
      it: "Non potrà accedere finché il blocco dura: le sue sessioni si chiudono subito e, se era moderatore, perde il ruolo.",
      en: "They won't be able to log in while the ban lasts: their sessions end right away and, if they were a moderator, they lose the role.",
    },
    banLength: {
      it: "Durata",
      en: "Length",
    },
    banTemporary: {
      it: "Per alcuni giorni",
      en: "For some days",
    },
    banPermanent: {
      it: "Definitivo",
      en: "Permanent",
    },
    banOneDay: {
      it: "1 giorno",
      en: "1 day",
    },
    banDays: {
      it: "{n} giorni",
      en: "{n} days",
    },
    banDaysLabel: {
      it: "Giorni di blocco",
      en: "Ban length in days",
    },
    banDaysSuffix: {
      it: "giorni",
      en: "days",
    },
    banDaysDecrease: {
      it: "Un giorno in meno",
      en: "One day less",
    },
    banDaysIncrease: {
      it: "Un giorno in più",
      en: "One day more",
    },
    banDaysInvalid: {
      it: "Scegli da 1 a {max} giorni.",
      en: "Choose from 1 to {max} days.",
    },
    banPermanentHint: {
      it: "Il blocco resta finché qualcuno non lo toglie. Conferma con la tua password.",
      en: "The ban lasts until someone lifts it. Confirm with your password.",
    },
    unbanUser: {
      it: "Sblocca",
      en: "Lift ban",
    },
    unbanUserTitle: {
      it: "Sbloccare {name}?",
      en: "Lift {name}'s ban?",
    },
    makeModerator: {
      it: "Rendi moderatore",
      en: "Make moderator",
    },
    makeModeratorTitle: {
      it: "Rendere {name} moderatore?",
      en: "Make {name} a moderator?",
    },
    makeModeratorText: {
      it: "Potrà gestire le segnalazioni, eliminare appunti e commenti e bloccare gli utenti.",
      en: "They will be able to handle reports, delete notes and comments and ban users.",
    },
    revokeModerator: {
      it: "Revoca",
      en: "Revoke",
    },
    revokeModeratorTitle: {
      it: "Revocare il ruolo di moderatore a {name}?",
      en: "Revoke {name}'s moderator role?",
    },
    revokeModeratorText: {
      it: "Non avrà più accesso al pannello di moderazione.",
      en: "They will no longer have access to the moderation panel.",
    },
    unbanBeforePromoting: {
      it: "Sblocca l'utente prima di renderlo moderatore",
      en: "Lift the ban before making them a moderator",
    },
    moderationReason: {
      it: "Motivo",
      en: "Reason",
    },
    moderationReasonPlaceholder: {
      it: "Perché (resta nel registro)",
      en: "Why (kept in the log)",
    },
    moderationReasonRequired: {
      it: "Scrivi il motivo",
      en: "Write the reason",
    },
    confirmWithPassword: {
      it: "Conferma con la tua password",
      en: "Confirm with your password",
    },
    reportsDismissed: {
      it: "Segnalazioni ignorate",
      en: "Reports dismissed",
    },
    contentDeleted: {
      it: "Contenuto eliminato",
      en: "Content deleted",
    },
    contentGone: {
      it: "Il contenuto non esiste più",
      en: "The content no longer exists",
    },
    reportTargetGoneClosed: {
      it: "Il contenuto non esiste più: le sue segnalazioni sono state chiuse.",
      en: "The content no longer exists: its reports have been closed.",
    },
    userBanned: {
      it: "Utente bloccato",
      en: "User banned",
    },
    userUnbanned: {
      it: "Utente sbloccato",
      en: "Ban lifted",
    },
    moderatorAdded: {
      it: "Ora è un moderatore",
      en: "They're now a moderator",
    },
    moderatorRevoked: {
      it: "Ruolo di moderatore revocato",
      en: "Moderator role revoked",
    },
    accountDeletedByStaff: {
      it: "Account eliminato",
      en: "Account deleted",
    },
    noteDeletedByStaff: {
      it: "Appunto eliminato",
      en: "Note deleted",
    },
    userGone: {
      it: "L'utente non esiste più",
      en: "The user no longer exists",
    },
    searchUsersPlaceholder: {
      it: "Cerca per username o id",
      en: "Search by username or id",
    },
    userFilter: {
      it: "Utenti da mostrare",
      en: "Users to show",
    },
    userFilter_all: {
      it: "Tutti",
      en: "All",
    },
    userFilter_staff: {
      it: "Staff",
      en: "Staff",
    },
    userFilter_banned: {
      it: "Bloccati",
      en: "Banned",
    },
    noUsersFound: {
      it: "Nessun utente trovato.",
      en: "No users found.",
    },
    userColumn: {
      it: "Utente",
      en: "User",
    },
    roleColumn: {
      it: "Ruolo",
      en: "Role",
    },
    banColumn: {
      it: "Blocco",
      en: "Ban",
    },
    notesColumn: {
      it: "Appunti",
      en: "Notes",
    },
    commentsColumn: {
      it: "Commenti",
      en: "Comments",
    },
    openReportsColumn: {
      it: "Segnalazioni aperte",
      en: "Open reports",
    },
    bannedUntil: {
      it: "Bloccato fino al",
      en: "Banned until",
    },
    bannedPermanently: {
      it: "Bloccato definitivamente",
      en: "Permanently banned",
    },
    notBanned: {
      it: "Attivo",
      en: "Active",
    },
    none: {
      it: "nessuna",
      en: "none",
    },
    userNotFoundAdmin: {
      it: "Utente non trovato: potrebbe essere stato eliminato.",
      en: "User not found: they may have been deleted.",
    },
    openPublicProfile: {
      it: "Profilo pubblico",
      en: "Public profile",
    },
    accountMissing: {
      it: "Il profilo esiste ancora ma l'account di accesso no: si può solo eliminare.",
      en: "The profile still exists but the login account doesn't: it can only be deleted.",
    },
    cannotModerateUser: {
      it: "Non puoi moderare questo utente: sei tu o ha un ruolo uguale o superiore al tuo.",
      en: "You can't moderate this user: it's you or someone with an equal or higher role.",
    },
    noNotesYet: {
      it: "Nessun appunto.",
      en: "No notes.",
    },
    noCommentsYet: {
      it: "Nessun commento.",
      en: "No comments.",
    },
    moderationHistory: {
      it: "Storico della moderazione",
      en: "Moderation history",
    },
    openInLog: {
      it: "Vedi nel registro",
      en: "See in the log",
    },
    noHistory: {
      it: "Nessuna azione di moderazione.",
      en: "No moderation actions.",
    },
    byStaff: {
      it: "da",
      en: "by",
    },
    logEmpty: {
      it: "Nessuna azione nel registro.",
      en: "No actions in the log.",
    },
    logDate: {
      it: "Data",
      en: "Date",
    },
    logActionColumn: {
      it: "Azione",
      en: "Action",
    },
    logActor: {
      it: "Chi",
      en: "Who",
    },
    logTarget: {
      it: "Su cosa",
      en: "Target",
    },
    logFilterTarget: {
      it: "Contenuto o utente",
      en: "Content or user",
    },
    logFilterActor: {
      it: "Azioni di",
      en: "Actions by",
    },
    logOnlyThisActor: {
      it: "Solo le azioni di questa persona",
      en: "Only this person's actions",
    },
    activeFilters: {
      it: "Filtri attivi",
      en: "Active filters",
    },
    ratingAtLeastOne: {
      it: "Da 1 stella",
      en: "1+ stars",
    },
    ratingAtLeast: {
      it: "Da {n} stelle",
      en: "{n}+ stars",
    },
    removeFilterX: {
      it: "Togli il filtro {x}",
      en: "Remove filter {x}",
    },
    clearFilters: {
      it: "Togli tutti",
      en: "Clear all",
    },
    removeFilter: {
      it: "Togli il filtro",
      en: "Remove filter",
    },
    roleRemovedFrom: {
      it: "ruolo tolto: {role}",
      en: "role removed: {role}",
    },
    reportsClosedCount: {
      it: "{n} segnalazioni chiuse",
      en: "{n} reports closed",
    },
    logAction_note_deleted: {
      it: "Appunto eliminato",
      en: "Note deleted",
    },
    logAction_comment_deleted: {
      it: "Commento eliminato",
      en: "Comment deleted",
    },
    logAction_user_deleted: {
      it: "Account eliminato",
      en: "Account deleted",
    },
    logAction_reports_dismissed: {
      it: "Segnalazioni ignorate",
      en: "Reports dismissed",
    },
    logAction_user_banned: {
      it: "Utente bloccato",
      en: "User banned",
    },
    logAction_user_unbanned: {
      it: "Utente sbloccato",
      en: "Ban lifted",
    },
    logAction_role_changed: {
      it: "Ruolo cambiato",
      en: "Role changed",
    },
  };

  /** Titoli predefiniti dei callout ([!TIPO] senza titolo) */
  public callouts: Record<string, Translation> = {
    NOTE: { it: 'Nota', en: 'Note' },
    ABSTRACT: { it: 'Abstract', en: 'Abstract' },
    SUMMARY: { it: 'Riepilogo', en: 'Summary' },
    TLDR: { it: 'TL;DR', en: 'TL;DR' },
    INFO: { it: 'Info', en: 'Info' },
    TODO: { it: 'Da fare', en: 'Todo' },
    TIP: { it: 'Suggerimento', en: 'Tip' },
    HINT: { it: 'Indizio', en: 'Hint' },
    SUCCESS: { it: 'Successo', en: 'Success' },
    CHECK: { it: 'Verifica', en: 'Check' },
    DONE: { it: 'Fatto', en: 'Done' },
    QUESTION: { it: 'Domanda', en: 'Question' },
    HELP: { it: 'Aiuto', en: 'Help' },
    FAQ: { it: 'FAQ', en: 'FAQ' },
    IMPORTANT: { it: 'Importante', en: 'Important' },
    WARNING: { it: 'Attenzione', en: 'Warning' },
    CAUTION: { it: 'Cautela', en: 'Caution' },
    ATTENTION: { it: 'Attenzione', en: 'Attention' },
    FAILURE: { it: 'Fallimento', en: 'Failure' },
    FAIL: { it: 'Fallito', en: 'Fail' },
    MISSING: { it: 'Mancante', en: 'Missing' },
    DANGER: { it: 'Pericolo', en: 'Danger' },
    ERROR: { it: 'Errore', en: 'Error' },
    BUG: { it: 'Bug', en: 'Bug' },
    EXAMPLE: { it: 'Esempio', en: 'Example' },
    QUOTE: { it: 'Citazione', en: 'Quote' },
    CITE: { it: 'Citazione', en: 'Cite' },
  };
  /** Lingua dell'interfaccia, decisa una sola volta all'avvio (cambiarla ricarica la pagina) */
  private readonly language: Language = TranslatorService.detectLanguage();

  constructor() {
    // Lettori di schermo, sillabazione e correttore del browser seguono la lingua del sito
    document.documentElement.lang = this.language;
  }

  /**
   * Salva la lingua scelta e ricarica la pagina: così anche le etichette
   * fissate all'avvio (paginazione, stepper) e le date passano alla nuova lingua.
   */
  public setLanguage(language: Language): void {
    if (language === this.language) return;
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    this.reload();
  }

  protected reload(): void {
    location.reload();
  }

  public getLanguage(): Language {
    return this.language;
  }

  /** Voto medio con un decimale nella lingua scelta: 4,6 in italiano, 4.6 in inglese */
  public formatRating(value: number | null | undefined): string {
    return (value ?? 0).toLocaleString(this.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  /** Etichetta tradotta; se la chiave non esiste restituisce la chiave stessa */
  public t(key: string): string {
    return this.labels[key]?.[this.language] ?? key;
  }

  public translateSubject(sub: string | unknown): string {
    return this.subjects[sub as string]?.[this.language] ?? 'no such subject';
  }

  public translateClass(school: string | unknown): string {
    return this.schools[school as string]?.[this.language] ?? 'no such school';
  }

  public getSubjectIcon(sub: string | unknown): string | undefined {
    return this.subjects[sub as string]?.icon;
  }

  /** Titolo predefinito di un callout (es. NOTE -> "Nota"), o null se sconosciuto */
  public calloutTitle(type: string): string | null {
    return this.callouts[type.toUpperCase()]?.[this.language] ?? null;
  }

  private static detectLanguage(): Language {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    } catch {
      // localStorage bloccato (es. cookie disattivati): si usa il browser
    }
    const browser = navigator.languages?.length ? navigator.languages : [navigator.language];
    return pickLanguage(saved, browser);
  }
}
