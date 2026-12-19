# 01 — Specifica di prodotto

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [indice](README.md), [analisi](../../docs/ANALISI_ONLINE_SERVER_MOBILE.md), [API](03-api-spec.md), [sicurezza](06-security-privacy-spec.md). La priorità è **M** (must), **S** (should), **C** (could).

## 1. Visione e confine

Sbobina nasce come applicazione locale: trascrive, sincronizza l’audio e aiuta a studiare senza mandare nulla in rete. Il servizio online è un **secondo prodotto facoltativo** per chi non ha un PC potente, vuole registrare dal telefono o vuole continuare lo studio in mobilità. Non è il nuovo requisito per usare Sbobina.

Il pilota deve rispondere a una domanda: *qualcuno usa e paga un servizio online che fa la stessa cosa del desktop, quando il desktop è già gratuito?* Le risposte non si inventano: si misurano su un gruppo ristretto, con costi e privacy sotto controllo.

**Principi di prodotto**

1. **Local-first, non cloud-first.** Desktop offline, gratis e illimitato per le funzioni locali; account e upload solo su scelta dell’utente.
2. **Nessuna sorpresa sui dati.** Prima di ogni upload si vede dove finisce l’audio, chi lo elabora, per quanto resta e come si cancella. L’AI generativa è un consenso diverso e separato.
3. **Un solo percorso principale.** Carica o registra → vedi avanzamento → leggi/ascolta la trascrizione → scegli se studiare → esporta o cancella.
4. **Niente quote che si consumano in silenzio.** Prima di avviare un job si vedono i secondi disponibili; una quota esaurita ferma il job prima del costo.
5. **Qualità prima della quantità.** Se il modello sbaglia molto, non si aumenta il limite: si misura e si corregge.
6. **Accessibile e sobrio.** Stessi criteri visivi e semantici di Sbobina; nessun dark-pattern, niente auto-rinnovo nascosto, niente notifiche senza consenso.

## 2. Persone e lavori da svolgere

| Persona | Situazione | Lavoro da svolgere | Bisogno principale |
|---|---|---|---|
| Studente senza PC potente | Ha solo telefono/tablet o un portatile lento | registrare o caricare una lezione, ottenere il testo | trascrizione affidabile senza installare modelli |
| Professionista in mobilità | Registra una riunione o un colloquio | caricare dopo l’incontro e rileggere i punti | privacy, export rapido, cancellazione |
| Utente desktop che si sposta | Usa già Sbobina sul PC | ritrovare una lezione anche da telefono | continuità e formati compatibili, non necessariamente sync automatica |
| Utente con esigenze AI | Vuole tag/domande/riassunti | attivare una funzione generativa su una lezione | costo e consenso chiari, poter tornare alle euristiche gratuite |

Il pilota non dichiara di servire scuole, minori, aziende con ruoli o dati sanitari: sono casi che richiedono requisiti e accordi a parte.

## 3. Perimetro per fasi

| Fase | Contenuto | Criterio di uscita |
|---|---|---|
| **S0 — Fondazione e benchmark** | decisioni D-01…D-04, benchmark con 10–20 lezioni autorizzate, schema DB, minacce/DPIA iniziale | fornitore e costo/ora misurati; nessun dato reale a un fornitore senza DPA |
| **S1 — Trascrizione cloud** | account email OTP, upload diretto, coda, job, trascrizione, lettura con audio, export e cancellazione | pilota interno con 10–20 utenti, 100% casi di cancellazione verificati, costo per job misurato |
| **S2 — PWA di studio** | libreria, PWA installabile, Punti chiave/Domande/Punti da chiarire in cloud se utili, ricerca, quota visibile, export account | pilota più ampio; accessibilità e SLO verificati |
| **S3 — Studio avanzato e AI** | eventuali tag/domande curate/auto-spiegazione/esercizi con LLM via API, opt-in, crediti separati, pagamenti web | costo variabile sotto controllo per utente; consenso tracciato; qualità verificata |
| **S4 — Mobile nativa** | registrazione in background, upload riprendibile, notifiche, lettura offline | solo se i criteri del documento 05 sono soddisfatti |
| **S5 — Organizzazioni** | ruoli, classi, fatturazione a ente, DPA e amministrazione | fuori dal pilota; nuovo documento di requisiti |

### S1 — ciò che il pilota deve già fare

Dentro S1 troviamo: account, upload, job, trascrizione, visualizzazione, audio, export e cancellazione, quota/limite con pagina di consumo. Senza export/cancellazione non si apre il pilota. Senza pagamento automatico si può stare in un pilota a invito con quota impostata dall’amministratore.

### S2/S3 — ciò che viene dopo

- Libreria cloud con ricerca per titolo/tag e filtri (S2). Editing completo del testo, condivisione tra utenti e collaborazione non sono nel primo taglio.
- Punti chiave, Punti da chiarire, domande suggerite: si portano dal codice locale solo dopo un confronto di qualità (S2).
- Tag, domande curate e auto-spiegazione possono usare un LLM esterno (S3). Testo inviato al provider, consenso esplicito, output validato contro segmenti reali, costo per token misurato. **Non** sono prerequisito della trascrizione.
- Pagamenti: checkout web (Stripe/PayPal/Paddle da scegliere) e quota mensile; l’acquisto in-app Apple/Google è solo una decisione successiva e sconta la commissione dello store (15–30%). Non si promette una versione gratuita illimitata.

## 4. Requisiti funzionali

### 4.1 Account e accesso

| ID | Pri | Requisito | Accettazione |
|---|---|---|---|
| PRD-AUTH-01 | M | Accesso con email OTP monouso; nessuna password. | Richiesta sempre con risposta generica (non rivela se l’email esiste); codice a 6 cifre, scade in 10 minuti, massimo 5 tentativi; rate limit per email/IP. |
| PRD-AUTH-02 | M | Logout e revoca delle sessioni; token di accesso breve e refresh ruotato. | Dopo logout il refresh non funziona; un altro dispositivo resta valido solo se non revocato; access token ≤15 min. |
| PRD-AUTH-03 | M | L’utente può esportare i propri dati e chiedere la cancellazione dell’account dalla UI. | Esportazione scaricabile; cancellazione confermata via email e completata entro i tempi del documento 06; accesso negato subito. |
| PRD-AUTH-04 | M | Il desktop offline non richiede account né chiama questi servizi. | Test offline completo senza rete, senza token, con account eliminato. |
| PRD-AUTH-05 | S | Supporto futuro a Google/Apple via OIDC; linking sicuro a un’email esistente. | Solo dopo D-03; nessun reset password o account duplicato. |

### 4.2 Upload e job

| ID | Pri | Requisito | Accettazione |
|---|---|---|---|
| PRD-UPL-01 | M | Upload di audio/video fino a **3 ore / 500 MB** per file (valori configurabili), con formati della versione desktop (MP4, M4A, MP3, WAV, FLAC, OGG, OPUS, WebM, MKV). | Limite mostrato prima dell’upload; file oltre il limite respinto con messaggio chiaro e nessun addebito; MIME e durata verificati lato server. |
| PRD-UPL-02 | M | Upload diretto a object storage con URL firmato a breve scadenza; barra di avanzamento e annullamento. | Il browser non vede credenziali del provider; URL scade; un file annullato non crea job né consumo. |
| PRD-UPL-03 | S | Ripresa di upload interrotto per file grandi (obbligatoria nell’app nativa; per la PWA si può ricominciare). | Dopo interruzione di rete il client riprende senza ripartire da zero almeno nell’app nativa. |
| PRD-JOB-01 | M | Elaborazione asincrona con stato visibile: `queued`, `processing`, `done`, `failed`, `canceled`; avanzamento e fase leggibile. | Stato e percentuale aggiornati entro 10 s; l’utente vede un messaggio utile se il job fallisce. |
| PRD-JOB-02 | M | Annullamento del job in coda o in lavorazione; retry idempotente. | Un doppio invio con la stessa `Idempotency-Key` non crea doppi job né doppi addebiti; il cancel non può trasformare un job già finito in errore. |
| PRD-JOB-03 | M | La trascrizione è in italiano nel pilota; modello/qualità selezionabile (`fast`, `balanced`, `accurate`) solo fra quelli disponibili. | Se una qualità non è disponibile non è selezionabile; lingua diversa dall’italiano respinta o gestita esplicitamente. |
| PRD-JOB-04 | S | Diarizzazione opzionale con etichette generiche (Interlocutore 1…), presentata come sperimentale. | Non è inclusa di default nella quota base; non inventa nomi reali; etichette modificabili in futuro. |
| PRD-JOB-05 | S | Notifica a fine job via email o Web Push, con consenso separato e opzione di disattivazione. | Nessuna notifica senza opt-in; il polling resta sempre disponibile. |
| PRD-JOB-06 | M | Il job usa solo l’upload dell’utente; input non referenziabile di un altro utente è rifiutato. | Test di autorizzazione cross-tenant; risposta `404` senza dettagli. |

### 4.3 Trascrizione, libreria e studio

| ID | Pri | Requisito | Accettazione |
|---|---|---|---|
| PRD-SES-01 | M | Dopo il job, l’utente trova la sbobina in libreria con titolo, data, durata e stato. | Lista paginata; elemento visibile al completamento; cancellabile; nessuna sbobina di altri utenti. |
| PRD-SES-02 | M | La sbobina contiene segmenti con testo, inizio/fine in secondi e timestamp; l’audio si può ascoltare e cliccare per partire dal segmento. | Copia dei tempi stabile; audio firmato con scadenza; se l’audio è stato cancellato il trascritto resta leggibile e lo dice. |
| PRD-SES-03 | M | Esportazione per sbobina in TXT, SRT, VTT, JSON; esportazione account completa in ZIP. | Formati apribili e coerenti coi tempi; il download non richiede di nuovo la password; link scadono. |
| PRD-SES-04 | M | Rinomina, materia/tag e cancellazione della sbobina. | Modifica visibile dopo refresh; cancellazione immediata dalla UI e via API; la cancellazione dell’audio può essere indipendente. |
| PRD-SES-05 | S | Modifica del testo della trascrizione; salva le modifiche con concorrenza semplice (`ETag`/versione). | Nessun last-write-wins silenzioso: conflitto mostrato. |
| PRD-SES-06 | S | Punti chiave, Punti da chiarire, domande suggerite, ricerca nel testo. | Qualità confrontabile con il desktop; niente attribuzione a un’AI se è euristica locale. |
| PRD-SES-07 | S | Export/import di un pacchetto studio compatibile con il formato offline `sbobina-share` (senza obbligo nel MVP). | Test di round-trip con una lezione sintetica; audio e note non devono corrompersi. |

### 4.4 Quote, uso e pagamenti

| ID | Pri | Requisito | Accettazione |
|---|---|---|---|
| PRD-QUO-01 | M | Consumo misurato in **secondi di audio**; prima del job si riserva la stima, alla fine si conguaglia la durata reale. | Job fallito/annullato non addebita; job riuscito addebita una sola volta; ledger riconciliabile. |
| PRD-QUO-02 | M | Prima di caricare/avviare si vedono quota disponibile, piano e data di rinnovo; il superamento del limite è bloccato prima del costo. | `GET /me/usage` coerente con il ledger; errore `QUOTA_EXCEEDED` con secondi necessari e disponibili, nessun job creato. |
| PRD-QUO-03 | M | Limiti anti-abuso: dimensione file, durata, job concorrenti, richieste al minuto; log senza contenuto. | 429 con `Retry-After`; limiti documentati; nessuna quota illimitata nonostante errori. |
| PRD-QUO-04 | S | Checkout web e gestione abbonamento (dopo il pilota), fatture/ricevute e recesso secondo legge. | Solo dopo revisione commercialista; prezzo, tasse e rinnovo visibili **prima** del pagamento; niente rinnovo ingannevole. |
| PRD-QUO-05 | C | Crediti/pacchetti aggiuntivi e priorità Pro. | Se attivati, ogni tipo di consumo ha una voce di ledger distinta. |

### 4.5 Privacy, consenso e trasparenza

| ID | Pri | Requisito | Accettazione |
|---|---|---|---|
| PRD-PRI-01 | M | Il cloud è opt-in; l’informativa spiega cosa esce dal dispositivo, a chi, dove e per quanto. | Prima del primo upload l’utente accetta una versione dell’informativa; consenso tracciato con data/versione/IP minimizzato. |
| PRD-PRI-02 | M | Avvertenza su registrazioni di terzi e obbligo di avere diritti/consensi per registrare e caricare. | Dichiarazione esplicita prima del primo upload; non blocca il desktop offline. |
| PRD-PRI-03 | M | L’utente sceglie la conservazione dell’audio (7/30/90 giorni o fino a cancellazione; default 30) e può cancellare subito. Il trascritto resta finché non lo cancella. | Job di pulizia verificato; indica chiaramente quando audio e trascritto scadono; esportazione disponibile prima di cancellare. |
| PRD-PRI-04 | M | Nessun uso dei contenuti per pubblicità o training di modelli; nessun accesso umano ai contenuti salvo richiesta di supporto autorizzata. | Contratti con fornitori e log di accesso amministrativo; accesso di supporto con ticket e scadenza. |
| PRD-PRI-05 | M | Le funzioni AI generativa sono off di default; ogni attivazione dice quali dati escono e permette di revocare il consenso per il futuro. | Consenso separato per finalità; nessun invio a LLM senza attivazione; output verificato e salvato con provenienza. |

### 4.6 PWA, accessibilità, internazionalizzazione

| ID | Pri | Requisito | Accettazione |
|---|---|---|---|
| PRD-UI-01 | M | PWA responsive e installabile; percorsi chiari per account, upload, coda, libreria, sessione, quota, privacy. | Verifica su Chrome, Edge, Safari iOS e Firefox; nessun layout rotto a 320 CSS px; PWA installabile su Chromium. |
| PRD-UI-02 | M | Supporto tastiera, screen reader, focus visibile, contrasto AA, zoom 200%, rispetto di `prefers-reduced-motion`. | Audit WCAG 2.2 AA sulle schermate del flusso principale; due temi coerenti. |
| PRD-UI-03 | M | Italiano nel pilota; testi esterni centralizzati e date/numeri localizzabili. | Nessuna stringa critica cablata; struttura pronta per `en` futura. |
| PRD-UI-04 | S | PWA offline per guscio e sbobine scaricate; upload in coda solo su app nativa. | Senza rete la lettura dei contenuti scaricati funziona; non si perde la coda; richieste non partono in silenzio. |

## 5. Flussi principali (criteri utente)

**F1 — Primo upload riuscito.** Accedo con email → vedo quota e informativa → carico un file entro i limiti → vedo avanzamento → al termine vedo la sbobina e posso ascoltare una frase → posso esportare o cancellare. Nessun passaggio obbligatorio di pagamento nel pilota a invito.

**F2 — Quota insufficiente.** Vedrò quanto mi resta; se il file supera il disponibile, l’app me lo dice prima di creare il job e propone di ridurre il file o passare a un piano. Nessun addebito a sorpresa.

**F3 — Errore del fornitore.** Un job fallisce; vedo messaggio non tecnico, posso riprovare con lo stesso upload senza pagare due volte. Se il guasto è esteso, la pagina di stato lo comunica.

**F4 — Cancellazione.** Dalla sessione cancello prima l’audio e poi il trascritto; dall’account chiedo la cancellazione con conferma email. Ricevo un identificativo e posso verificare cosa resta e per quanto.

**F5 — AI facoltativa.** Posso generare domande curate solo dopo attivazione esplicita, sapendo che il testo va a un fornitore; posso usare le domande suggerite locali senza attivarla.

## 6. Metriche e criteri di pilota

Non sono impegni commerciali; sono target da misurare e rivedere.

| Metrica | Definizione | Target iniziale |
|---|---|---|
| Attivazione | % di nuovi account che completano un job entro 24 h dal primo accesso | Da misurare; target pilota ≥50% con supporto |
| Success rate job | job `done` / (job `done` + `failed`), esclusi cancellati e input non validi | ≥97% |
| Tempo alla trascrizione | da upload completato a job `done`, per durata audio | p50 e p95 riportati; obiettivo p95 ≤ 0,5×durata + 2 min con carico concordato |
| Costo per ora audio | costo provider + storage + compute / ore elaborate | misurato per fornitore; margine piano verificato prima dei prezzi |
| Quota invalida | job respinti per quota insufficiente | <5% dei tentativi; messaggio compreso |
| Cancellazioni | richieste di cancellazione eseguite entro il tempo dichiarato | 100% nei test e nel pilota |
| Accessibilità | criteri WCAG 2.2 AA del flusso principale | nessun blocco critico/grave aperto |

Criteri per allargare il pilota: benchmark completato; nessun rischio legale aperto sul trattamento; test di autorizzazione e cancellazione superati; log/metriche senza contenuti; costo per job noto; supporto e recensione delle segnalazioni.

## 7. Fuori perimetro (MVP)

- Riconoscimento biometrico o nomi reali degli interlocutori; diagnosi mediche; consulenza legale.
- Collaborazione in tempo reale, classi, bacheca condivisa, commenti tra utenti, marketplace di sbobine.
- Registrazione live dal browser in background, live schema cloud, trascrizione streaming.
- GPU propria, fine-tuning, uso dei dati per addestramento.
- Import automatico su desktop, sync bidirezionale, client desktop Microsoft Store / mobile store.
- Minori, istituti scolastici, utenti con disabilità che richiedono accomodamenti specifici non ancora progettati.

## 8. Domande aperte di prodotto

1. Il pilota include un piano gratuito a minuti o solo inviti con quota manuale? (proposta: inviti, quota manuale; gratis = prova).
2. Il limite audio di default è 3 h/500 MB o si abbassa per il pilota? (proposta da validare con costi).
3. Quale provider di trascrizione e quale livello di qualità sono abbastanza buoni per l’italiano reale? (benchmark S0).
4. Serve la conservazione dell’audio per il pilota o basta il trascritto con export? (proposta: 30 giorni modificabile).
5. L’AI generativa è un add-on a crediti o inclusa in un piano Pro? (proposta: crediti separati).
6. Che livello di continuità desktop↔cloud vuole l’utente? (proposta: esporta/importa pacchetto, niente sync nel pilota).
7. È accettabile per l’utente inviare il testo a un fornitore LLM per tag/domande/auto-spiegazione? (da testare con consenso esplicito).
