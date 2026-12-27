# Vers

Un tavolo virtuale open source e opinionated, con mappe, token e tiri riutilizzabili.

**[Prova la demo nel browser su itch.io](https://aleversace.itch.io/vers)** — senza account.
Salva Attacco: d20 + 5 o Danni: 2d6 + 3 come macro, cioè un pulsante
riutilizzabile, e tira con un clic. Prova mappe e token sulla griglia con dati fittizi.
La demo funziona separatamente in ogni browser e si azzera ricaricando: non ha
multiplayer né salvataggi delle sessioni. Il relativo codice sorgente è scaricabile
dalla pagina della demo. È separata dall'installazione personale del manutentore.

**[Configura il tuo tavolo](docs/DEPLOYMENT.md)** · [English](README.md)

**[Showcase video](docs/SHOWCASE.it.md)** — parti dalla guida completa, poi
esplora un breve video per ogni funzionalità. [Vers su YouTube](https://www.youtube.com/@VersTabletop).

**Guarda il trailer · 45 secondi · Italiano**

https://github.com/user-attachments/assets/67abd757-3dd7-4c67-9774-e090eb92ebca

**Scarica i video originali Full HD:** [Italiano (MP4)](https://github.com/AleVersace/Vers/releases/download/trailer-v2/vers-trailer-v2-it-1080p.mp4) · [English (MP4)](https://github.com/AleVersace/Vers/releases/download/trailer-v2/vers-trailer-v2-en-1080p.mp4) · [Crediti e dettagli](docs/TRAILER.md)

Musica: “Pathfinder” di Scott Buckley · CC BY 4.0. [Crediti e licenza](docs/TRAILER.md#music-credit-and-permission).

<details>
<summary>Illustrazione di copertina</summary>

![Illustrazione di Vers: una mappa tattica con linee dorate, token circolari e un dado a venti facce.](docs/assets/vers-cover.webp)

</details>

Vers è un **tavolo virtuale opinionated** per giocare a molti giochi di ruolo
che hanno bisogno di mappe, misure, token e dadi condivisi. Offre strumenti
pratici per gestire il tavolo senza imporre il regolamento di un singolo gioco.

Lo sviluppo secondo il mio modo di giocare: implemento le cose come piacciono a
me, cercando interazioni funzionali che velocizzino la sessione e richiedano poca
preparazione. Scelgo le funzionalità con questo criterio, evitando di rendere
complicate operazioni che al tavolo dovrebbero essere semplici.

### Gli elementi distintivi

- **Tiri con un clic:** salva attacchi, danni e altri tiri ricorrenti come
  pulsanti macro riutilizzabili. Aggiungi bonus temporanei, usa ADV/DIS e
  condividi i risultati nel log. ADV/DIS confrontano i totali di due tiri dei
  dadi base e applicano i bonus una sola volta. Per i tiri spot c’è un dado
  configurabile al volo. Scrivi la quantità da 1 a 50 o usa **−** e **+**.
  Apri **Tiri** dal menu **Master** o **Giocatore** per consultare lo storico
  del gruppo con dadi, bonus e subtotali per tipo di danno.
  Passa il mouse sulla sigla di tre lettere o raggiungila con Tab per leggere
  nome e formula. Fai clic per tirare, usa il tasto destro per gestire la
  macro e **+** per aggiungere una macro o una sezione.
- **La mappa al centro:** regola lo zoom dal 25% all’800% con la rotellina
  sul punto che ti interessa o con **−** e **+** al centro della vista.
  Seleziona un token per leggerne il nome nella scheda. Gestisci misure,
  oggetti, disegni, ping e nebbia sul tavolo. La barra in alto sfuma dopo
  tre secondi lontano dal bordo. Avvicina il mouse al bordo superiore per
  rivederla. Su touch i comandi restano visibili.
  Premi **H** per nascondere l’interfaccia e di nuovo **H** per ripristinarla
  senza cambiare l’inquadratura.
- **HUD personale.** Dal menu **Master** o **Giocatore** apri **Aspetto HUD**
  per provare le dodici finiture direttamente sul tavolo. **Salva aspetto**
  memorizza la scelta sul tuo profilo. **Esc** ripristina la finitura precedente.
  La scelta della campagna, i caricamenti e il cambio turno riprendono i colori
  del tuo profilo. Prima dell’accesso Vers usa l’ultima finitura confermata
  in questo browser. Per questa schermata conserva solo il nome della finitura
  e al primo accesso usa Cattedrale.
- **Controlli a portata di mano:** il dettaglio del token resta selezionato mentre
  usi gli strumenti. Trascina un pannello dal titolo o dalla maniglia per
  spostarlo sulla mappa o agganciarlo a una barra laterale aperta.
  **Esc** annulla lo spostamento. Il dado resta accanto al personaggio
  selezionato. Puoi riordinare le barre delle macro alla sua destra.
  Sugli schermi stretti le barre si dispongono nella riga sopra.
- **Gioco condiviso, viste separate:** scene live per i giocatori, vista master,
  personaggi e NPC riutilizzabili e strumenti per l’iniziativa.
  Da **Master → Iniziativa** scegli **Avvia combattimento** per mostrare
  l’ordine dei turni in alto. Con **Prossimo turno** un filo di luce passa
  tra i ritratti e un astrolabio evidenzia i token visibili di chi deve agire.
  Puoi passare subito al turno successivo. Se hai attivato la riduzione del
  movimento, l’animazione rimane disattivata. **Reset** nasconde la barra.
- **Un’installazione tua:** accesso su invito, interfaccia italiana, inglese, francese e tedesca,
  setup documentato con Firebase, Supabase e Vercel.
- **Schede collegate, se vuoi:** un’app di schede personaggio gestita dal tuo
  gruppo può tirare direttamente nel log della campagna, per chi usa la stessa
  email in entrambe. Con il consenso del giocatore, PF2 può anche fornire
  i PF e la CA mancanti nel riquadro del token. I valori sul token hanno
  la precedenza. Per attivare il collegamento consulta
  [schede collegate](docs/SHEET-APPS.md) (in inglese).

Vers è uno strumento flessibile, non un motore completo per ogni regolamento.
Alcune comodità riflettono il mio stile di gioco, come HP, classe armatura,
tiri salvezza e ADV/DIS: puoi usare ciò che serve al tuo gruppo.
La documentazione tecnica principale è in inglese, per facilitare installazione
e contributi anche dall’estero.
Il codice è pubblico e distribuito con licenza **[0BSD (BSD Zero Clause)](LICENSE)**:
puoi usarlo, modificarlo e ridistribuirlo anche per scopi commerciali o in prodotti
chiusi, senza obblighi di attribuzione o di pubblicazione delle modifiche.
Contributi e link al progetto sono benvenuti, ma facoltativi. Il codice è fornito
senza garanzie. Dipendenze, musica e contenuti caricati dagli utenti mantengono
le proprie licenze: vedi le [note sulla licenza](docs/LICENSING.md).

L’installazione personale del manutentore è un servizio separato, accessibile
solo su invito. Non è una demo pubblica né un servizio condiviso per chi visita
il repository. Leggere, clonare o contribuire al codice non dà accesso a quella
installazione, ai suoi account, alle campagne o ai file. La guida permette di
creare una propria istanza con progetti cloud e inviti propri.

L’interfaccia è disponibile in **italiano, inglese, francese e tedesco**. Usa il selettore **ITA / ENG / FRA / DEU**
nella schermata di accesso o nella barra del tavolo: la scelta viene ricordata
nel browser e si applica subito, senza ricaricare o perdere la selezione del token.
Nomi, descrizioni e note scritti dai giocatori restano nella lingua originale.

## Come riprodurre l’installazione

La configurazione di riferimento usa **GitHub** per codice e CI, **Vercel** per
ospitare Next.js e la route server, **Firebase Authentication** per il login
Google e **Supabase** per database, permessi, aggiornamenti in tempo reale e file.

Servono progetti propri per questi servizi: il repository non contiene le
credenziali, gli utenti o le campagne dell’installazione originale.

1. Parti dalla [guida completa al setup](docs/DEPLOYMENT.md).
2. Compila le variabili seguendo il [riferimento di configurazione](docs/CONFIGURATION.md).
3. Applica le migrazioni e inizializza la prima campagna prima del primo accesso.
4. Per aggiungere giocatori, revocare accessi o creare altre campagne, segui
   la [guida amministrativa](docs/OPERATIONS.md).
5. In caso di problemi usa la [guida diagnostica](docs/TROUBLESHOOTING.md).

Le istruzioni distinguono installazione nuova, sviluppo, preview, produzione e
aggiornamento di un database esistente. Non usare il reset del database sulla
produzione. I controlli automatici lavorano su dati sintetici e non sulle campagne
reali.

La nebbia è un effetto visivo: per tenere riservata un’immagine usa una scena
accessibile solo al master. Consulta i [limiti di sicurezza](docs/SECURITY-MODEL.md)
e le [regole per contribuire](CONTRIBUTING.md).

Per aggiornare un’installazione esistente dopo la rinomina, segui anche
[le istruzioni di compatibilità](docs/RENAMING.md): il bucket già popolato va
configurato esplicitamente prima del deploy.

Il [README principale](README.md) contiene l’indice completo.
La [checklist di pubblicazione](docs/PUBLICATION.md) spiega come rendere pubblico
il codice mantenendo i deploy automatici e il controllo CI prima della produzione.
