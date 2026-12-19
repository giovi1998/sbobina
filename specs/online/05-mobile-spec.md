# 05 — Specifica mobile (PWA e app nativa)

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [prodotto](01-product-spec.md), [architettura](02-architecture-spec.md), [API](03-api-spec.md), [sicurezza](06-security-privacy-spec.md), [qualità](07-quality-rollout-spec.md).

## 1. Decisione di partenza

La strada consigliata dall’analisi è **PWA prima, app nativa dopo il pilota**. Questa bozza la conferma: una PWA ben fatta copre upload, coda, lettura, audio ed export; l’app nativa si giustifica solo con requisiti che la PWA non soddisfa in modo affidabile, in particolare **registrazione in background**, notifiche push affidabili e distribuzione negli store.

La decisione finale è D-06. Il codice e le API non devono essere scritti in modo da rendere impossibile una delle due strade, ma non si inizia l’app nativa prima del gate S4.

## 2. Criteri per passare all’app nativa (gate S4)

Si apre il lavoro nativo solo se **tutti** questi punti sono veri (numeri da misurare, non promesse):

1. Almeno il 20% degli utenti attivi del pilota prova a registrare dal telefono e almeno la metà di loro rinuncia o segnala difficoltà per i limiti della PWA (blocco dello schermo, interruzione, perdita della registrazione).
2. I dati di supporto indicano che il problema non si risolve con un miglior messaggio o con un’altra UX PWA.
3. Esiste un budget per sviluppo, manutenzione e costi degli store; il piano mobile è compatibile con quello economico (commissioni 15–30% sugli acquisti digitali in-app).
4. La specifica API prevede un upload riprendibile e la retention dei file locali; non si costruisce l’app su un endpoint “solo prototipo”.
5. Il team ha scelto il framework/servizi (ADR-004) e accettato i requisiti di privacy/consenso degli store.

Se il gate non passa, si ripete il pilota PWA: non è un fallimento, è una decisione basata sui dati.

## 3. PWA — requisiti

### 3.1 Funzioni e percorsi

- **Primo accesso**: richiesta OTP, verifica, consenso informativa/registrazioni, eventuale scelta di retention.
- **Home**: quota residua, stato dei job attivi, ultime sbobine, pulsante “Carica” e “Registra” (quest’ultimo si vede solo se il browser supporta la registrazione in primo piano).
- **Upload**: selettore file, limiti espliciti, barra avanzamento, annulla; al termine il job compare in coda.
- **Job**: stato/fase/percentuale, errore leggibile, retry o cancel; il polling continua anche cambiando pagina; un badge nell’header mostra i job attivi.
- **Sessione**: player audio (dove disponibile), testo con timestamp cliccabili, copia selezionata, export, rinomina, retention, cancella.
- **Uso**: quota usata/residua, piano, data di rinnovo, spiegazione chiara di cosa succede se il limite non basta.
- **Account**: email, lingua, retention audio, export dati, cancellazione, logout.
- **Privacy**: link sempre raggiungibile a informativa/versione accettata; niente consenso generico a servizi non usati.

La PWA **NON DEVE** promettere registrazione in background né garantire la sopravvivenza della registrazione a sospensione/chiusura del browser. Se il browser interrompe la registrazione, lo dice e conserva soltanto i dati effettivamente salvati.

### 3.2 Offline e cache

- L’app shell e i dati pubblici sono in cache per una prima apertura senza rete. Nessun upload in coda automatico dalla PWA.
- Un utente può scegliere **“disponibile offline”** su una sbobina già elaborata: si salvano in IndexedDB il testo e, se previsto, una copia audio limitata; niente contenuti di altri utenti.
- All’avvio offline: mostra le sbobine scaricate e lo stato “rete assente”; le azioni che richiedono il server sono disabilitate con spiegazione, non restano in caricamento infinito.
- Il logout cancella le copie offline e i segreti dal dispositivo (o chiede esplicitamente prima di scaricarle). Un dispositivo condiviso deve poter eliminare i dati locali.
- Un service worker non può mettere in cache risposte autenticate di altri utenti; la cache è per utente e viene invalidata al logout. Le risposte mutabili non vengono servite stale.
- Limite iniziale proposto per le copie offline: 20 lezioni per dispositivo (da configurare), con indicatore di spazio. Non scaricare audio automaticamente in 4G/5G senza consenso.

### 3.3 Web APIs e compatibilità

- MediaRecorder + getUserMedia solo con consenso microfono, con indicatore visibile; mostra durata e “Interrompi e carica”.
- Upload: `fetch`/XHR con progress, timeout e annullamento; dopo un errore di rete si può **ricominciare** dalla PWA, mentre la ripresa a chunk è obbligo dell’app nativa. Il server deve supportare almeno un PUT firmato semplice.
- Web Push dove supportato e solo dopo consenso; email come fallback. Nessun service worker che “allarga” il consenso.
- PWA installabile: manifest, icone, nome, colori coerenti con Sbobina (tema chiaro/scuro), `display: standalone`, nessuna installazione forzata.
- Supporto S1/S2 proposto: ultime due versioni importanti di Chrome/Edge/Firefox, Safari iOS 17+ (verificare le API MediaRecorder/Web Push disponibili; dove mancano, mostrare messaggio e proporre desktop/upload file). La matrice definitiva va approvata con test reali.

## 4. App nativa — requisiti (S4)

### 4.1 Framework e struttura

- Proposta: **React Native + Expo/EAS** oppure Flutter, da decidere in ADR-004. Preferire React Native/TypeScript per condividere tipi del contratto e componenti logici con la PWA, se il team lo conferma. Non è una decisione già presa.
- Una base di codice, target iOS e Android; modulo di registrazione e upload isolato e testabile. Niente librerie che inviano analytics di contenuti/audio.
- DB locale cifrato dal sistema (es. SQLite di app) per cache di libreria, segmenti, stato job, coda locale; segreti nel Keychain/Keystore (non nello storage “normale”).
- Client API generato dall’OpenAPI o tipizzato a mano con contract test: niente chiamate duplicate tra app e PWA.

### 4.2 Flussi e schermate

```mermaid
flowchart LR
  O[Onboarding/privacy] --> A{Account?}
  A -- no --> OTP[Email OTP] --> H
  A -- sì --> H[Home: quota, job attivi, ultime sbobine]
  H --> R[Registra: microfono + durata]
  H --> U[Carica file / scegli registrazione locale]
  R --> L[[File locale cifrato\n+ coda persistente]]
  U --> L
  L --> P[Upload riprendibile]
  P --> J[Job: stato e notifica]
  J --> S[Sessione: testo + audio cliccabile]
  S --> X[Esporta / cancella / quota]
  H --> D[Download per offline]
  D --> S
```

- **Registra**: schermata semplice con timer, livello microfono, pausa/riprendi, termina; nome/titolo facoltativo; avviso su voci di terzi e consenso. Non si registra senza una spiegazione visibile e permesso di sistema.
- **Registrazione in background**: su Android usare un Foreground Service con notifica persistente e pulsanti pausa/stop, rispettando le policy Play; su iOS usare le modalità background audio/microfono supportate se l’App Review le accetta. Se l’OS sospende l’app, i chunk già scritti sono recuperabili; l’utente vede che la registrazione è stata interrotta, non un successo falso.
- **Coda persistente**: ogni registrazione/file ha stato locale (`local_only|upload_queued|uploading|uploaded|job_running|done|failed`) e dimensione; la coda sopravvive a riavvio/app kill. Il file originale non si cancella finché il server non ha confermato l’ingest e l’utente non lo decide.
- **Ripresa**: chunk da 5–10 s o upload multipart; ogni parte ha hash/dimensione; dopo loss of network riprende dall’ultimo chunk confermato. L’API 0.1 non definisce ancora parti/multipart: **prima di costruire l’app**, si aggiunge un contratto retrocompatibile per upload riprendibili e si testa crash/riapertura.
- **Notifiche**: locale a fine job e push solo con opt-in; il deep link apre la sessione. Nessuna notifica promozionale senza consenso separato. Se il push non è disponibile, badge/email/polling.
- **Lettura offline**: solo sessioni scelte e già elaborate, con stato e quota “ultimo aggiornamento”. Le azioni distruttive/upload richiedono rete; una modifica offline, se aggiunta in futuro, usa versione/ETag e mostra il conflitto. Niente modifica silenziosa.
- **Audio**: riproduzione in background con controlli di sistema e posizione mantenuta; interruzioni chiamate gestite; cuffie/Bluetooth; non usare player che registrano o trasmettono senza consenso. L’audio può essere eliminato per retention: il testo e i timestamp restano leggibili con avviso.
- **Accessibilità**: VoiceOver/TalkBack etichettati; dimensioni testo dinamiche senza troncamenti critici; contrasto AA; target ≥44 pt; nessun gesto obbligatorio senza alternativa; riduzione motion. Stessi criteri della PWA.
- **Fine vita**: cancellazione account dentro l’app (requisito store), pulizia di DB/cache/chiavi locali; logout pulisce i segreti e chiede se eliminare le copie offline.

### 4.3 Sicurezza mobile

- TLS + pinning opzionale (da valutare contro la manutenzione delle catene); niente certificati hardcoded senza piano.
- Token in Keychain/Keystore, refresh usa rotazione; non loggare token/audio/testo. Blocco biometrico ed blocco screenshot sono opzionali e devono avere un’alternativa accessibile.
- Permessi solo quando servono (microfono, notifiche, rete); spiegazione prima del prompt; rifiuto gestito senza loop.
- Le copie locali sono nella sandbox dell’app; su dispositivi condivisi si avvisa che i dati restano finché non si fa logout. Non esiste un “backup cloud automatico” dei contenuti locali.
- Aggiornamenti di sicurezza distribuiti via store; un’API incompatibile non deve bloccare la lettura delle copie offline.

## 5. Backend necessario per il mobile

- Upload riprendibile/multipart con parti, scadenza, hash per parte e completamento idempotente: da aggiungere all’API **prima** di S4 (retrocompatibile con `/uploads` semplice della PWA).
- Job con stato consultabile paginato e, opzionalmente, SSE/notifica push; retry/cancel; quota visibile.
- Sessioni con ETag/versione e con `audio_status`/`audio_expires_at`; export e cancellazione con ID richiesta.
- Deletion account e export raggiungibili dall’app; deep link/universal link verificati; versione minima supportata comunicata dal server.
- Nessuna logica di trascrizione sul dispositivo nel primo taglio mobile: l’app registra/carica e legge; non include un modello locale. Un’eventuale modalità locale futura è un altro prodotto.

## 6. Store, pagamenti, mercato

- Se si vende un abbonamento digitale **dentro** l’app, Apple/Google possono richiedere l’acquisto in-app con commissione (15–30%) e vietare il link a checkout esterni; le regole variano per paese e tipo di servizio. Va verificato prima del rilascio, non dopo.
- Alternativa: acquisto solo sul web e app “reader”/sola lettura dove consentito; non assumere che sia sempre ammesso.
- Privacy label degli store, consenso tracking/ATT solo se necessario (la proposta è **non** usare SDK pubblicitari/tracking di terze parti nel pilota), data retention, account deletion, accessibilità.
- Il pilota nativo parte da un TestFlight/Play internal testing con 20–50 utenti, senza promettere disponibilità generale.

## 7. Test di accettazione mobile

| ID | Test | Esito atteso |
|---|---|---|
| MOB-T01 | Registra 10 minuti con schermo bloccato / app in background su dispositivo reale | File recuperabile, timer coerente, notifica persistente (Android); su iOS esito dichiarato per versione OS |
| MOB-T02 | Uccidi l’app durante registrazione/upload | Al riavvio coda e chunk fino all’ultimo salvato; nessun falso `done` |
| MOB-T03 | Perdi rete a metà upload, poi riprendi | Nessun nuovo addebito; upload completa; job riparte dall’upload corretto |
| MOB-T04 | Retry su job fallito e cancel | Un solo addebito, stato coerente, errore leggibile |
| MOB-T05 | Due account sullo stesso dispositivo | Logout/cambio account non mostra cache o sessione dell’altro |
| MOB-T06 | Cancellazione account da app | Accesso off, ricevuta, copie locali rimosse, coda annullata |
| MOB-T07 | Uso con VoiceOver/TalkBack e testo grande | Flusso principale completabile; etichette e focus corretti |
| MOB-T08 | Offline: sbobine scaricate e azione non consentita | Lettura disponibile, azione disabilitata con messaggio, nessun dato stale ingannevole |

## 8. Fuori perimetro mobile (S4 iniziale)

- Trascrizione locale sul telefono, live schema, AI generativa on-device, editing completo del testo, collaborazione, acquisti in-app se non decisi.
- Tablet/foldable ottimizzati oltre al layout responsive; smartwatch; trascrizione telefonate/chiamate.
- Sync bidirezionale con desktop senza risoluzione dei conflitti.
