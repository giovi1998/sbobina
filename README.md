# Sbobina — la tua sbobbinatrice locale

Trascrivi lezioni e registrazioni senza inviare nulla online: carica un file audio/video oppure accendi il microfono e ottieni una **sbobina sincronizzata con l'audio, parola per parola**.


> **Repository sorgente.** Questa copia pubblica contiene codice, test e documentazione. Per dimensione e privacy non include l’ambiente Python (`.venv`), i modelli vocali, la build Windows (`dist`), i backup, gli audio/dispense reali delle lezioni, gli appunti, gli screenshot o gli esempi derivati da registrazioni reali, né gli altri dati locali. Le istruzioni per costruire l’exe sono in **Sviluppo** più sotto; la versione pronta sul PC dell’autore è in `dist\Sbobina\Sbobina.exe`.


Per un altro agente che deve operare senza questo assistente: [AGENTS.md](AGENTS.md).

## Avvio rapido

1. Nella cartella principale fai doppio clic su **`AVVIA SBOBINA.cmd`** (oppure sul collegamento **Sbobina** sul Desktop).
   L'exe si trova in `dist\Sbobina\Sbobina.exe` — se apri quella cartella, fai doppio clic su **`Sbobina.exe`**.
2. La app si apre: i file già trascritti sono nella **Libreria**.
3. Carica un file (Trascina qui / scegli dal computer) oppure vai su **Dal vivo** e premi **Inizia a registrare**.

Non serve installare Python, ffmpeg o altro: il pacchetto contiene già tutto quello che serve.
La prima apertura richiede qualche secondo in più (avvio del server locale e della finestra dell'applicazione).

Sbobina apre una **finestra applicazione senza barra degli indirizzi** usando il motore Chromium di **Microsoft Edge** (preinstallato su Windows 10/11); se Edge non c'è, usa Google Chrome. Requisiti: Windows 10/11 a 64 bit e Edge o Chrome. Consigliati 8 GB di RAM e un microfono per il live.

## Cosa sa fare

### Guida passo passo — per chi inizia

In basso nella barra laterale c’è **Guida passo passo** (anche un richiamo «Prima volta?» nella home). Spiega in parole semplici: 1) come caricare una lezione, 2) come ascoltare e correggere la trascrizione, 3) le schede da usare per studiare, 4) come esportare e condividere su WhatsApp, 5) cosa fare se qualcosa non torna. In fondo ci sono il dizionario di **tutti i pulsanti** e le **domande frequenti**.

### Dispense di studio delle lezioni di esempio

Le dispense, gli schemi e gli altri esempi derivati da registrazioni reali sono dati locali e non sono inclusi nel repository pubblico. Le funzioni per generare Punti chiave, domande, esercizi e schemi sono descritte più sotto.

### Da file — MP4 e altri formati famosi

- Puoi scegliere o trascinare **più file**: parte una coda sequenziale («Sequenza: file X di N · Y in coda»), un file alla volta, e alla fine si apre la Libreria con le sbobine pronte. Il PDF facoltativo si allega solo caricando una lezione per volta (per le altre si aggiunge dalla scheda PDF).
- Trascina un file nella zona di caricamento oppure scegli dal computer.
- Formati verificati: **MP4 (anche con video), M4A, MP3, WAV, FLAC, OGG, OPUS, WebM, MKV**; in generale tutti quelli decodificabili da FFmpeg (per esempio MOV, AAC, WMA, MPEG).
- Durante la trascrizione vedi l'avanzamento, il tempo rimanente, la velocità e l'**anteprima delle frasi** appena sono pronte. Puoi annullare.
- Il file viene normalizzato in un WAV 16 kHz mono per la riproduzione e per il modello: non serve alcun player esterno.

### Dal vivo — semi tempo reale

- Registra dal microfono: il testo compare **mentre parli**. Le frasi definitive si aggiungono man mano; un'anteprima provvisoria (in corsivo) mostra cosa stai dicendo.
- Timer, misuratore di livello, pulsanti **Pausa/Riprendi** e **Termina e salva**.
- Alla fine la registrazione diventa una sbobina come le altre: puoi riascoltarla, cercarla, esportarla.


### Interlocutori — chi ha detto cosa

- Dopo una trascrizione (da file **o Dal vivo**) nella barra della Trascrizione trovi **Riconosci chi parla**: assegna a ogni frase l’interlocutore (Interlocutore 1, 2, …) in base alla voce.
- Ogni frase mostra un **chip colorato**; se ci sono più voci compare il **filtro** per guardare solo un interlocutore. Le etichette restano salvate nella sbobina e compaiono anche in TXT, Markdown, Sbobina completa HTML e contesto AI (`speaker` per segmento).
- Funziona **offline** con modelli ONNX (`sherpa-onnx`: pyannote segmentation 3.0 + 3D-Speaker CAM++) in `models\diarization\`; niente torch, niente servizi esterni. Su questa macchina: circa 47 s per 3 min 20 s di audio, quindi qualche minuto per una lezione intera. Il pulsante si preme una volta per sbobina e mostra l’avanzamento.
- Sono etichette **generiche e automatiche**, non nomi veri né riconoscimento biometrico: l’ordine è per tempo di parola (Interlocutore 1 = chi parla di più). Può sbagliare o dividere troppo; controlla ascoltando.

### Riascolto sincronizzato

- Clicca una **parola** (o il suo timestamp): l'audio parte da quel punto.
- La parola in ascolto si accende in giallo, la frase attiva viene sottolineata e la forma d'onda mostra il segmento corrente.
- Forma d'onda cliccabile e trascinabile per spostarsi in qualsiasi punto.
- Velocità 0,75× – 2×; ±5 secondi; **Segui la lettura** per lo scorrimento automatico **parola per parola**: la parola attiva resta nella fascia comoda dello schermo e la pagina scorre quando sta per uscire; ricerca nel testo.
- **Modifica diretta della trascrizione**: pulsante **«Modifica trascrizione»** sopra le frasi → clicca una frase, correggi (per esempio «nitride carbonica» → «anidride carbonica») e premi **«Salva trascrizione»** (oppure Ctrl+Invio). Al salvataggio i tempi delle parole della frase corretta vengono ridistribuiti, il conteggio parole si aggiorna e la correzione resta dopo il riavvio. **Annulla** (o Esc) scarta le modifiche. La copia nel **Documento** resta separata e modificabile a parte.
- Scorciatoie: **Spazio** play/pausa, **← / →** 5 secondi indietro/avanti. Con un clic puoi copiare l'intero testo.



### Punti chiave — cosa è importante ricordare

- Sbobina ricostruisce le **frasi complete** dai timestamp delle parole e dà un punteggio a quelle che contengono parole spia tipiche delle lezioni: «ricorda», «importante», «fondamentale», «essenziale», «per l'esame», «tenete presente», «soprattutto», «in sintesi», «si definisce», «formula», «non dimenticare»…
- Le migliori (fino a 5) diventano il riquadro **Punti chiave** nella scheda **Studio → Ripasso**: **clicca una frase per riascoltarla** da quel punto. Le stesse frasi sono evidenziate nella trascrizione e riportate nel documento generato (sezione «Punti chiave»).
- Il rilevamento è **locale ed euristico**: nessun modello AI, possono esserci falsi positivi o frasi importanti non segnalate. La frase segnalata resta normale testo modificabile nel Documento.


### Punti da chiarire — tasto «?»

- Ogni frase della Trascrizione ha un piccolo pulsante **?**: un clic segna quel punto come poco chiaro (clic successivo per togliere il segno). I punti segnati compaiono nel pannello **Punti da chiarire** nella scheda **Studio → Domande**, con minuto di riascolto e testo della frase. Dopo il segno, il toast «Apri» porta subito lì: la Trascrizione resta solo trascrizione.
- Nel pannello puoi scrivere la tua **domanda** (viene salvata appena esci dal campo), riascoltare il passaggio, **Segna come chiarito** / **Riapri**, eliminare e **Copia domande**: il testo copiato è pronto per il ricevimento o per una email. È la «modalità silenziosa»: le domande non fatte in aula restano salvate nella sbobina.
- I punti sono in `unclear_points` di `session.json`, esposti da `POST/PATCH/DELETE /api/sessions/{id}/unclear/{uid}` (e `POST /api/sessions/{id}/unclear` con `{segment, note}`); la Libreria espone `unclear_count`. Tutto offline.
- I **segnali d’esame** nei Punti chiave ora riconoscono anche «questo lo chiedo», «lo chiedo», «per l’esame», «all’esame», «domanda d’esame», «ripeto/ve lo ripeto», «mi raccomando», «non dimenticate».

### Domande suggerite

- Nella scheda **Studio → Domande**, dopo i Punti da chiarire, compare il pannello **Domande suggerite**: poche domande (al massimo 6) legate a una frase precisa, con minuto cliccabile per riascoltare e citazione della frase.
- Se la sessione contiene **domande curate** nel campo `study_questions` (es. preparate con un modello), compaiono per prime con il collegamento al segmento e il badge «domande curate + spunti locali»; poi si aggiungono le euristiche fino al limite.
- Le regole sono locali ed euristiche (nessun modello AI): numeri («vale sempre o ci sono eccezioni?»), parole come «sempre/tutti/mai», definizioni, confronti, esempi e, se hai generato il confronto automatico con il PDF, le possibili contraddizioni numeriche tra dispensa e audio.
- Lo studente decide se farle: **Aggiungi a «?»** salva la domanda tra i Punti da chiarire (senza duplicare; se c’è già una nota, la accoda). API `GET /api/sessions/{id}/suggestions` (parametro `limit` 1–12).

### Piano di ripasso

- Nuova voce in sidebar **Piano di ripasso** (`#/study`): inserisci la **data obiettivo** (esame, presentazione, colloquio, consegna di lavoro…) e Sbobina distribuisce le tue sbobine in **ripassi progressivi** fino a quel giorno. Con almeno 14 giorni fa 3 giri (primo ripasso, ripasso attivo, ripasso finale), con 5–13 due, con meno di 5 uno; le attività sono dilazionate nel tempo e raggruppate per giorno (Oggi, Domani, Tra N giorni, In ritardo).
- Ogni attività ha minuto stimato, titolo della sbobina (cliccabile), istruzione e numero di punti «?» aperti. Il cerchio a sinistra la segna **fatta/da fare** con barra di progresso; cambiando data il piano si ricalcola e azzera le spunte; **Rimuovi data** cancella il piano.
- Persistenza in `study_plan.json` nella cartella dati (locale, offline). API: `GET /api/study/plan`, `PUT /api/study/exam-date`, `POST /api/study/done`.

### Esercizi generati dal contenuto

- Nella scheda **Studio → Esercizi** compare il pannello **Esercizi** (se il testo è abbastanza ricco): cloze a scelta multipla costruiti dal contenuto — numeri (es. «La fase luminosa produce _____ molecole di ATP») o parole chiave (es. «La _____ è importante per la vita sulla Terra») con tre distrattori — più, quando c’è spazio, una domanda aperta con risposta di riferimento.
- Clic su un’opzione: subito «Non è questa: riprova» oppure «Esatto!» con la frase della lezione. Sono esercizi **locali ed euristici** (nessun modello AI), deterministici per la stessa sbobina.
- API `GET /api/sessions/{id}/exercises?limit=1.12`; i test sono `test_exercises_api.py` e `ui_exercises_flow.cjs`.

### Auto-spiegazione

- Nella scheda **Studio → Ripasso**, **prima dei Punti chiave**, trovi il riquadro **Auto-spiegazione**: «Senza rileggere, spiega in tre parole quello che hai capito di questa lezione. Poi confronta con i Punti chiave». Puoi scrivere una frase breve (max 2000 caratteri): il conteggio parole si aggiorna mentre scrivi.
- **Salva e confronta** salva la risposta in `session.json` (`self_explanation`: testo, `word_count`, `created_at`, `updated_at`) e porta ai Punti chiave; **Aggiorna e confronta** modifica la risposta, **Cancella** la rimuove. La risposta resta dopo il reload. È un invito, non blocca la lettura della sintesi.
- API `GET/PUT/DELETE /api/sessions/{id}/self-explanation`. Test: `test_self_explanation_api.py`, `ui_self_explanation_flow.cjs`.

### Prepara tutto — studio in un clic

- Nella scheda **Studio** c’è **Prepara tutto** (`POST /api/sessions/{id}/prepare`): se mancano i tag, aggiunge **tag suggeriti** localmente dalla trascrizione; se c’è un PDF e non esiste già un confronto, genera il **confronto automatico**; riporta i conteggi di Punti chiave, domande ed esercizi già disponibili. Non sovrascrive tag o confronti esistenti e non chiama un modello AI. API `POST /api/sessions/{id}/prepare`, moduli `app/tagging.py` e `app/prepare.py`. Test: `test_prepare_api.py`, `ui_prepare_all_flow.cjs`.
- I tag automatici sono euristici e modificabili; il testo completo della preparazione si aggiorna al ricaricamento della scheda Studio.

### Come usare l’AI dalla UI

- **Prepara tutto** (scheda Studio) è una preparazione **locale**: tag, confronto se c’è un PDF, Punti chiave, domande ed esercizi sono euristiche già presenti in Sbobina. Una nota visibile nella scheda Studio lo ricorda.
- **AI generativa**: scheda **Trascrizione** → **Esporta** → **Contesto per AI**. Scarichi un Markdown con istruzioni, trascrizione con tempi, documento e PDF; lo carichi nel tuo assistente AI. Nessun dato lascia il PC finché non lo fai tu. Sbobina non ha un pulsante che chiama automaticamente un LLM né un provider/chiave configurato.

### Schema vivo (durante la registrazione)

- Nella vista **Dal vivo**, durante una registrazione, sopra la trascrizione compare il pannello **Schema vivo**: «titoli e definizioni, mentre la lezione cresce». Si aggiorna man mano che arrivano le frasi definitive e l’anteprima.
- **Titoli e passaggi**: frasi come «Oggi parliamo di…», «Parliamo di…», «Primo punto:…» diventano chip con timestamp. **Definizioni**: frasi con «X è…», «significa…», «consiste in…» diventano voci con termine, spiegazione e minuto. È una bozza euristica locale (nessun AI): può mancare qualcosa o prendere una frase per definizione; la trascrizione resta la fonte.
- La bozza è calcolata al volo durante il live da `app/live_schema.py`; endpoint `GET /api/live/{id}/schema`. Non sostituisce né modifica lo schema a frecce salvato della sbobina. Test: `test_live_schema.py` e il controllo nello `ui_live_flow.cjs`.

### Chat locale con fonti — Chiedi alle sbobine

- Voce sidebar **Chat ed esami** (`#/ask`): scheda **Chiedi**. Scegli «Tutte le sbobine» o una sola, scrivi una domanda e premi Cerca. Non è un chatbot generativo: è una ricerca locale per parole/frasi che restituisce i passaggi pertinenti con titolo della sbobina, minuto e link «Apri nella sbobina».
- Se non ci sono parole utili o passaggi, lo dice senza inventare. È tutto offline e senza modello AI. API `POST /api/chat` (`question`, `session_id` facoltativo, `limit` 1–10), implementata in `app/chat.py`. Test: `test_chat_exam_api.py`, `ui_chat_exam_flow.cjs`.

### Esame simulato

- Scheda **Esame simulato** (`#/exam`) dentro Chat ed esami: scegli una sbobina o tutte, numero di domande (5/10/15) e Genera. La simulazione è **mista**: cloze a scelta multipla e domande aperte (prima le curate, poi le suggerite); con più sbobine le domande ruotano tra loro.
- Dopo **Consegna**: punteggio automatico delle domande chiuse (soluzione corretta e spiegazione), mentre per le aperte compare il passaggio di riferimento da confrontare; poi «Nuova simulazione». Nessun salvataggio del tentativo: è un esercizio.
- API `POST /api/exam/generate` (`session_id` facoltativo, `count` 1–20), `app/exam.py`. Test: `test_chat_exam_api.py`, `ui_chat_exam_flow.cjs`, `test_exe_chat_exam.py`.

### Condividere una sbobina con un collega — pacchetto offline

- Nella sessione, accanto a Esporta, c’è **Condividi pacchetto**: scarica un `.zip` con audio, trascrizione, materia, tag, Punti da chiarire, Domande curate, Auto-spiegazione, note del Documento, schema e PDF (quando presenti). Non serve internet e non passa da nessun server. Il pacchetto pesa quanto l’audio.
- **Libreria → Importa pacchetto condiviso** accetta il file e crea una **nuova sbobina** chiamata come l’originale, con etichetta «Sbobina condivisa»; non sovrascrive mai una sbobina esistente. Il toast «Apri» porta subito alla copia importata. Lo stesso pacchetto può essere importato più volte (ogni volta un nuovo ID).
- Sicurezza: formato e manifesto controllati, audio e trascrizione obbligatori, limite 750 MB, nessuna estrazione di percorsi arbitrari; il confronto con la dispensa non viaggia nel pacchetto (resta locale). API `GET /api/sessions/{id}/share`, `POST /api/share/import`; moduli `app/share.py`. Test: `test_share_pack_api.py`, `ui_share_pack_flow.cjs`, `test_exe_share_pack.py`.,.

### Documento modificabile — come un Word, con la penna

Ogni audio genera anche un **documento**: nella scheda **Documento** trovi la sbobina in un foglio bianco, pronta da correggere, integrare e personalizzare.

- **Testo**: stili (Paragrafo, Titolo 1/2/3, Citazione), grassetto, corsivo, sottolineato, barrato, elenchi puntati e numerati, colore del testo, evidenziatore, «Pulisci formattazione» (che non cancella il contenuto). Per cancellare una scritta o un’immagine: selezionala e usa **Elimina selezione** (oppure Backspace/Canc).
- **Immagini**: pulsante «Immagine», trascinamento di un file sul documento oppure incolla da appunti. Le immagini vengono salvate con la sbobina e ricompaiono dopo il riavvio.
- **Penna**: modalità penna con 6 inchiostri e spessore regolabile; scrivi a mano sul foglio con mouse, touch o penna digitale. **Gomma**: passa sopra un tratto per cancellare solo quello, anche se è vecchio o viene dopo un riavvio. «Annulla tratto» cancella l’ultimo tratto; «Pulisci penna» li cancella tutti.
- **Salvataggio automatico** (stato «Salvato ✓» in alto a destra, oppure Ctrl+S): il documento e i tratti sono salvati in `notes.json` e `assets\` dentro la cartella dell'audio.
- Si parte dal testo generato e lo si modifica: la vista **Trascrizione** resta la copia originale con i tempi, quindi puoi sempre riascoltare il punto esatto.


### PDF — le slide della lezione, con gli appunti sopra

- Puoi allegare un **PDF** direttamente dalla home, insieme all'audio («Allega anche un PDF · facoltativo»), oppure aggiungerlo in seguito dalla scheda **PDF** di una sbobina.
- Il PDF viene mostrato pagina per pagina (pagina precedente/successiva, anche con ← →), con strumenti per annotarlo:
  **Penna** (inchiostro colorato), **Evidenzia**, **Gomma**, **Nuova nota** (riquadro di testo dove clicchi), **Annulla tratto**, **Pulisci pagina** e **Rimuovi PDF**.
- **Gomma** sul PDF cancella i tratti che sfiori (e non le note di testo). Per cancellare una singola nota si usa la **×** accanto al testo; «Pulisci pagina» cancella tratti e note di quella pagina.
- Tutte le annotazioni sono salvate automaticamente e separate per pagina; restano anche dopo il riavvio.
- Il PDF originale non viene modificato: le annotazioni sono un livello a parte, salvato nella cartella della sbobina.


### Materia e tag — organizza e ritrova le sbobine

- In ogni sbobina il pulsante **«Modifica»** accanto a Materia/Tag apre la finestra **Materia e tag** (es. materia «Biologia», tag «Fotosintesi», «Esame», «capitolo 3»). Fino a 12 tag, senza duplicati.
- In **Libreria** compaiono i filtri **Materia** e **Tag** e il pulsante **Raggruppa per materia**; la ricerca libera trova anche materia e tag. I filtri e il raggruppamento si possono usare insieme.
- Materia e tag sono salvati in `session.json` e disponibili anche via API: `PATCH /api/sessions/{id}` con `subject` / `tags`, `GET /api/sessions?q=&subject=&tag=`.


### Contesto per AI, schemi e CLI

- **Scheda «Schema»**: ogni lezione di esempio ha la sua mappa a frecce visibile dentro Sbobina (tab **Schema** accanto a Trascrizione, Documento, PDF). Si può **modificare** (titolo, sottotitolo, testi dei riquadri, etichette delle frecce), **salvare** e ritrovare dopo il riavvio. Frecce, colori e posizioni restano quelli dello schema; i testi vengono rifluiti automaticamente.
- **Schema riproducibile**: nella scheda Schema trovi **Scarica sorgente JSON** e **Importa JSON**. Il JSON è la sorgente; il server rigenera l’SVG con `app/schemas.py::render_svg` (stesso JSON → stesso SVG, verificato byte per byte). La guida con il prompt per DeepSeek Harness/API è in [docs/SCHEMA_REPRODUCIBILE.md](docs/SCHEMA_REPRODUCIBILE.md).
- **Export dello schema**: dalla scheda Schema e dal menu **Esporta** della Trascrizione → **Sbobina completa (HTML)** (schema a frecce + Punti chiave + trascrizione in un solo file, pronto da stampare) e **Schema a frecce (SVG)** (solo mappa vettoriale). Il file dello schema sta in `sessioni/<id>/schema.json` accanto a trascrizione e note.
- Nel menu **Esporta** ci sono **Schema di studio** (bozza estrattiva locale: Punti chiave + scaletta + appunti sul PDF) e **Contesto per AI** (Markdown con istruzioni, dati della lezione, Punti chiave, trascrizione con tempi, documento e testo/annotazioni del PDF).
- **CLI** per agenti e automazioni: `python -m app.cli list`, `context --latest --format md --out contesto.md`, `schema --latest --out schema.md`, `transcribe lezione.mp4 --pdf slide.pdf --subject Biologia --tags "esame, capitolo 4" --context-out contesto.md`. Funziona anche dal pacchetto: `Sbobina.exe cli context <id> --out contesto.md` (senza console, indica sempre `--out`).
- **API locale**: `GET /api/sessions/{id}/context?format=md|outline|json`, `GET /api/sessions/{id}/keypoints`, filtri `GET /api/sessions?q=&subject=&tag=`.
- Guida completa: [docs/AI_USAGE.md](docs/AI_USAGE.md) · skill pronta per agenti: [docs/skills/sbobina-context/SKILL.md](docs/skills/sbobina-context/SKILL.md).

### Confronto con la dispensa del docente

- Quando una sbobina ha una dispensa PDF, la scheda **Confronto** mostra i conteggi, l'**anteprima incorporata della dispensa annotata** e i pulsanti **Scarica dispensa annotata (PDF)**, **Condividi su WhatsApp**, **Apri report completo** e **Tutto in uno ZIP**, con l'elenco dei file scaricabili (PDF, HTML, MD, JSON, TXT, originale, ZIP).
- L'esempio preparato sui dati di prova evidenzia **15 aggiunte** dall'ascolto, **4 differenze** da verificare, **11 argomenti solo nella dispensa** e **10 conferme**: sono numeri dell'esempio, non un risultato garantito. «Condividi su WhatsApp» usa la condivisione di sistema con il PDF se disponibile; altrimenti scarica il PDF pronto da allegare.,.
- **Dispensa con audio:** nella scheda Confronto c’è il pulsante **Dispensa con audio**; il file autonomo `dispensa_con_audio.html` incorpora le pagine e l’audio della lezione (MP3), con tasti **▶** accanto a ogni aggiunta/differenza che partono dal minuto giusto. Anche `audio_lezione.mp3` è scaricabile. PDF e copertina hanno il tasto **ASCOLTA** che apre la versione interattiva: i viewer PDF di Edge/Chrome non riproducono audio nativo.
- Gli esempi completi con dispensa e audio non sono inclusi nel repository pubblico: sono dati locali. I riferimenti a `
### Confronto automatico per qualsiasi sbobina con PDF

- Se una sbobina ha un PDF allegato (scheda **PDF**), compare la scheda **Confronto**. Se non esiste un confronto pronto, trovi **Genera confronto automatico**: una bozza **locale e offline** che confronta il testo del PDF con le frasi della trascrizione.
- Il risultato ha quattro sezioni: **aggiunte dall’audio** (frasi senza riscontro nella dispensa), **possibili differenze numeriche**, **argomenti solo nella dispensa**, **conferme**. È un confronto lessicale euristico (nessun modello AI): può sbagliare, quindi va verificato con ascolto e PDF. Per un’analisi più approfondita usa **Esporta → Contesto per AI**, che include anche il testo del PDF allegato.
- I file vengono salvati in `sessions/<id>/confronto/`: `confronto_automatico.html`, `confronto_automatico.md`, `confronto_dati.json`, `dispensa_testo.txt`, `trascrizione_testo.txt` e la copia `dispensa_originale.pdf`; report e originale sono scaricabili/anteprimabili dalla scheda. Rigenerare un confronto automatico è possibile; un confronto preparato manualmente non viene sovrascritto.
- Il PDF originale della dispensa di esempio è stato collegato anche alla scheda PDF (`source.pdf`), quindi è visibile e annotabile lì come nelle altre sbobine; la scheda **Confronto** con la dispensa annotata e l’audio resta quella già preparata.
- Nella ricerca della Trascrizione puoi cercare parole o **frasi contigue** (maiuscole/accenti ignorati, dentro una frase).

### Controllo del PC — quanta potenza c'è

All'avvio Sbobina controlla il computer e mostra in **Impostazioni → Controllo del PC** (e in una riga nella home):

- **CPU**: modello, core fisici e thread, frequenza; **RAM**: totale e libera; **GPU**: modello e VRAM; **disco**: spazio libero.
- In base ai thread e alla RAM sceglie i modelli consigliati per i file e per il live. Al primo avvio imposta automaticamente quelli adatti (su questa macchina: **Small per i file · Base per il live**) e li evidenzia come «Consigliati per questo PC».
- Il pulsante **Ricontrolla il PC** rifà il controllo; i risultati sono disponibili anche da `GET /api/hardware`.
- Su questa macchina: Intel Core i7-8565U (4 core / 8 thread), 7,9 GB di RAM, NVIDIA GeForce MX130 (2 GB). La GPU viene rilevata ma **non usata per Whisper** (mancano le librerie CUDA compatibili): la trascrizione gira su **CPU in modalità int8**, che è la scelta stabile e coperta dai test.

### Migliora l'audio — volume, rumore, ronzii

Le registrazioni d'aula sono spesso piano e con rumore di fondo: **Impostazioni → Ascolto e trascrizione → «Migliora l'audio dei file»** offre quattro profili, applicati prima della trascrizione (senza cambiare i tempi):

- **Leggero** — riduce lievemente il rumore (gate 1,0×, floor 0,45) e alza il parlato troppo basso fino a +10 dB con limitatore morbido.
- **Bilanciato (predefinito)** — stima lo spettro del rumore dai frame silenziosi e lo riduce con uno spectral gate (passa-alto <110 Hz + soglia 1,5×), poi normalizza a −22 dBFS.
- **Forte** — gate più aggressivo (2,2×), normalizza a −21 dBFS; per registrazioni molto rovinate.
- **Spento** — audio decodificato identico. Dopo un file migliorato, la sessione mostra **«Audio migliorato · Leggero/Bilanciato/Forte»** (dettagli nel tooltip) e il pulsante **«Scarica audio migliorato»** salva il WAV elaborato.
- **Tutti i profili attivi riducono il rumore**; il gate non viene più saltato quando il rapporto parlato/fondo è basso.
- **Modello per i file**: in Impostazioni ci sono le tre scelte rapide **Veloce (Base)** · **Bilanciato (Small)** · **Qualità (Medium)** con velocità indicate; oppure usa il menu completo (Tiny, Base, Small, Medium).

Misure del 19 dicembre 2026 sui quattro file nuovi (campione di 90 s ciascuno, prima/dopo): **Bilanciato** migliora il rapporto parlato/fondo di **+5,1 / +7,8 / +10,1 / +9,4 dB**; **Forte** di **+7,6 / +11,0 / +14,3 / +13,0 dB**. Con il vecchio «Leggero» (senza denoise) il rumore restava. Sono misure su campione, senza ascolto umano: verifica sempre il risultato; se il gate toglie dettagli utili, scegli «Leggero». Dettagli storici in [docs/AUDIO_ENHANCEMENT.md](docs/AUDIO_ENHANCEMENT.md).

La prova dei modelli sulle stesse lezioni dà: **Medium** il più preciso (conf. 0,81–0,87; WER di riferimento) ma lento (0,84–0,89× tempo reale); **Small** il miglior compromesso (conf. 0,77–0,80, WER 17–34 % vs Medium, **2–2,9×**); **Base** (WER 50–59 %) e **Tiny** (77–87 %) non sono adatti a queste registrazioni rumorose. Le prove storiche di confidenza si riferiscono al vecchio preset Leggero (senza denoise): con il nuovo default verificare sul proprio audio.

### Libreria, rinomina, export

- **Libreria** con ricerca, filtri per materia/tag, raggruppamento per materia, anteprime, durata, lingua, numero di parole; rinomina (matita accanto al titolo) ed eliminazione con conferma.
- Export: **TXT** (con timestamp), **SRT**, **WebVTT**, **Markdown**, **JSON** (testo + tempi + parole), **Schema di studio**, **Contesto per AI**, **Sbobina completa (HTML)** e **Schema a frecce (SVG)**. Il file viene scaricato nella cartella Download predefinita di Edge/Chrome (se hai attivato «Chiedi dove salvare», si apre la finestra di salvataggio).
- Nel pacchetto le sbobine sono salvate come cartelle in `%LOCALAPPDATA%\Sbobbinatrice\sessions\` (audio WAV + `session.json`).

### Organizzazione: colori, gruppi e stato

- Ogni sbobina può avere un **colore** (pallino e bordo colorato nella Libreria) e uno **stato di ascolto**: «Da ascoltare» o «Ascoltato». Lo stato si cambia in un clic dal pulsante sulla card oppure dal modal «Organizza sbobina».
- Dalla Libreria → **Gestisci gruppi** crei, rinomini, colori ed elimini **gruppi** (es. «Anatomia», «Esame 18/12»). Una sbobina può stare in più gruppi; i gruppi si scelgono nel modal «Organizza sbobina» → «Gruppi».
- **Trascina una sbobina su un gruppo**: quando esistono gruppi, in Libreria compare la barra «Trascina una sbobina su un gruppo» con un bersaglio colorato per ogni gruppo. Puoi trascinare la card della sbobina sul bersaglio (evidenziato durante il passaggio): viene aggiunta a quel gruppo e il conteggio si aggiorna. Un clic sul bersaglio filtra la Libreria per quel gruppo; il modal «Organizza sbobina» resta il fallback per tastiera/touch.
- Sotto il titolo, ogni card di un gruppo mostra ora l’indicazione esplicita **«Fa parte del gruppo»** con il nome del gruppo e il numero di sbobine che contiene (per esempio «Gruppo Esame · 2 sbobine»): l’appartenenza si riconosce a colpo d’occhio, anche senza aprire filtri o raggruppamenti. Se una sbobina è in più gruppi, sono indicati tutti; nel raggruppamento per gruppo l’intestazione dice «Gruppo» e il conteggio è «N sbobine».
- La Libreria si filtra per **Stato** e **Gruppo** (oltre a Materia e Tag) e si raggruppa per gruppo con **Raggruppa per gruppo** (le sbobine senza gruppo finiscono in «Senza gruppo»). I gruppi sono salvati in `groups.json` nella cartella dati; tutto resta offline.
- **Nomi e colori degli interlocutori**: nella barra della Trascrizione, dopo aver riconosciuto le voci, premi **Nomi e colori** e assegna a ogni interlocutore un nome (es. «Docente», «Studenti») e un colore. I chip di ogni frase e gli export usano subito il nome e il colore scelti; un nome vuoto torna al predefinito «Interlocutore N». Colori e stato della sbobina si modificano da **Modifica** (modal Organizza sbobina).
- Tutti i campi sono salvati in `session.json` (colore, stato, gruppi, nomi/colori interlocutori) e esposti dalle API locali: `PATCH /api/sessions/{id}` e `GET/POST/PATCH/DELETE /api/groups`.

### Impostazioni

- **Controllo del PC**: riepilogo di processore, memoria, scheda video, disco, modelli consigliati e pulsante «Ricontrolla il PC».
- **Modello per i file**: scelta rapida Veloce (Base) / Bilanciato (Small) / Qualità (Medium), più menu completo per file e live (Tiny, Base, Small, Medium), con descrizione, velocità e dimensione.
- **Lingua: italiano** (per ora solo italiano), **parole e nomi che contano** (contesto per nomi propri, sigle, formule).
- **Migliora l'audio dei file** (Spento / Leggero / Bilanciato / Forte), interruttori: salta i silenzi nei file, anteprima dal vivo, segui la lettura.
- Microfono predefinito, tema **Chiaro / Scuro / Segue il sistema**, cartella dati e statistiche d'uso.


### Tema chiaro/scuro e qualità UI

- I pannelli Domande suggerite, Punti da chiarire, Esercizi, Auto-spiegazione e Schema vivo, più chip interlocutore, stato ascoltato, guida e card del confronto, usano ora **token semantici** per chiaro e scuro (niente sfondi chiari fissi con testo chiaro). I contrasti principali vanno da 5,47:1 a 15,72:1 e superano WCAG AA.
- Miglioramenti UI: i prompt degli esercizi sono accorciati a un estratto di ~28 parole attorno alla lacuna (prima potevano superare 100 parole); il campo Auto-spiegazione cresce col testo.
- Evidenze e screenshot: [UIUX_STUDIO.md](docs/UIUX_STUDIO.md); schermi `43-tema-scuro-domande.png`, `45-tema-scuro-ripasso.png`, `46-tema-scuro-esercizi.png`, `49-tema-scuro-libreria.png`, `50-tema-scuro-studio.png`.
- **Implementato (v1.16.0)**: la scheda **Trascrizione** contiene solo audio, ricerca, correzione e testo; la nuova scheda **Studio** ha le sotto-schede **Ripasso / Domande / Esercizi** (route `#/session/{id}/studio/...`, ricarica e link diretto). La posizione audio sopravvive al cambio scheda. Lo studio [UIUX_STUDIO.md](docs/UIUX_STUDIO.md) documenta misure e criteri: la trascrizione parte ora a 594 px (prima 3.556), mentre il testo resta lungo 34k px (serve virtualizzazione/indice in seguito).

## Privacy e funzionamento offline

- Trascrizione, audio, libreria e impostazioni restano **sul tuo computer**. Nessun account, nessun cloud, nessun invio di audio.
- L'unica connessione a Internet possibile è il **download opzionale** di un modello non incluso (per esempio Medium), avviato da te dalle Impostazioni. I modelli Tiny, Base e Small sono già nel pacchetto.
- Dati: `%LOCALAPPDATA%\Sbobbinatrice\` (`sessions\`, `settings.json`, `logs\sbobina.log`). I log servono solo per diagnosi locali.
- Per fare un backup o spostare le sbobine basta copiare questa cartella.

## Online: specifiche in progettazione (non implementato)

Il futuro servizio online è descritto in [specs/online/README.md](specs/online/README.md): **bozza 0.1, non implementata**. Comprende specifiche di prodotto, architettura, API `/v1` con contratto OpenAPI, modello dati, PWA e mobile, sicurezza/privacy, qualità e piano di consegna con gate. Deriva da [docs/ANALISI_ONLINE_SERVER_MOBILE.md](docs/ANALISI_ONLINE_SERVER_MOBILE.md).

Nessuna di queste funzioni è attiva oggi: non ci sono account, server online, upload cloud o invii a fornitori. L’app desktop 1.18.0 resta **completamente offline** e la sezione Privacy qui sopra continua a valere. Le decisioni su provider, regione, prezzi e dati devono ancora essere approvate prima di qualsiasi implementazione.

## Modelli inclusi

| Modello | Dimensione | Velocità indicativa* | Consigliato per | Nel pacchetto |
|---|---|---|---|---|
| Tiny | 75 MB | ~5× tempo reale | bozze rapide, PC poco potenti | sì |
| Base | 141 MB | ~3,9× tempo reale | **live** (predefinito) | sì |
| Small | 464 MB | ~1,6× tempo reale | **file** (predefinito) | sì |
| Medium | 1,46 GB | più lento | massima qualità | no: scaricabile da Impostazioni, oppure copia la cartella in `models\medium` |

\* Misure effettuate su questa macchina con CPU a 8 thread, precisione `int8`. La velocità dipende dal processore e dalla durata dell'audio.
I modelli girano su CPU (nessuna GPU richiesta). Su questa macchina il modello Medium è già nella cache di Hugging Face, quindi viene mostrato come disponibile; su un PC pulito Sbobina proporrà di scaricarlo.

## Limiti noti (versione 1.21.0)

- La trascrizione è automatica: possono esserci errori di ortografia o nomi propri sbagliati (aiuta il campo «Parole e nomi che contano»; un modello più grande è più preciso).
- La correzione del testo si può fare direttamente nella **Trascrizione** (Modifica trascrizione): i tempi delle parole della frase vengono ridistribuiti. Il **Documento** resta un foglio separato e modificabile.
- La penna disegna un livello vettoriale sopra il documento (non converte la grafia in testo digitale); se modifichi molto il testo sopra i tratti, possono spostarsi. Il PDF è mostrato come immagini di pagina: non si possono selezionare o cercare parole dentro il PDF.
- **Interlocutori (diarizzazione)**: il pulsante «Riconosci chi parla» usa sherpa-onnx (pyannote 3.0 + CAM++) offline; sull’estratto di prova di 3 min 20 s riconosce 3 voci. Sulle 4 lezioni di esempio è stato applicato: 3 hanno 2 interlocutori, 1 è un monologo. Senza vincolo l’automatico ha sovra-segmentato (16 cluster su 40 min): funzione **sperimentale, da tarare**. Etichette generiche, non verificate con ascolto umano; non sono nomi veri.
- La lingua è per ora solo l’italiano. Per il live, il modello Base consuma CPU in proporzione alla quantità di parlato.
- Il live registra un solo microfono; durante una trascrizione in corso non se ne può avviare un'altra (file o live) contemporaneamente.
- Un file molto lungo richiede tempo: con Small, su questa macchina, un'ora di lezione richiede circa 35–40 minuti. Per lezioni intere si consiglia di lasciare il PC acceso e usare l'anteprima per seguire i progressi.
- I **Punti chiave** sono un'euristica italiana basata su parole spia: utili come promemoria, non sono un giudizio del modello. Lo «Schema di studio» è una bozza estrattiva (nessuna sintesi generativa): per mappe concettuali e riassunti chiedi a un'AI usando il «Contesto per AI».
- La **CLI** vive nel progetto con Python (`.venv`); dal pacchetto si usa `Sbobina.exe cli ... --out file` (l'exe non ha console, quindi senza `--out` l'output va nel log).
- Il **miglioramento audio** vale per i file caricati (non per il live). Tutti i profili attivi (Leggero, Bilanciato, Forte) riducono il rumore; possono cambiare leggermente la trascrizione. Le misure di rumore sono su campioni di 90 s dei quattro file nuovi e su test sintetici, non su ascolto umano di tutte le lezioni. La confidenza di Whisper non è una garanzia di correttezza.
- I **limiti di velocità** dipendono dal PC: con Small, su questa macchina, le quattro lezioni di esempio (40,9–45,6 min) sono state trascritte in **18,0 / 28,7 / 18,5 / 18,2 minuti** (in tutto 83,5 min per 2 h 55 min di audio; 2,1× tempo reale in media). Altri programmi aperti influiscono.

## Struttura del progetto

```
app/
  main.py          avvio finestra applicazione Edge/Chrome + server locale
  server.py        API HTTP (FastAPI): upload, job, live, sessioni, export
  audio.py         decodifica PyAV → PCM 16 kHz, WAV, forma d'onda, miglioramento audio (gate, normalizzazione)
  transcriber.py   wrapper faster-whisper, serializzazione segmenti/parole
  jobs.py          job di trascrizione da file con avanzamento in tempo reale
  live.py          acquisizione microfono, VAD a energia, chunk, interim + finali
  store.py         libreria su disco (sessioni, titoli, statistiche)
  exports.py       TXT / SRT / VTT / Markdown / JSON / Sbobina completa HTML
  schemas.py       schema a frecce per sessione: modello JSON editabile + rendering SVG
  diarization.py   interlocutori con sherpa-onnx (pyannote segmentation 3.0 + CAM++), job in background
  organization.py  colori, stato di ascolto, nomi/colori interlocutori e gruppi (groups.json)
  unclear.py       tasto «?»: punti poco chiari, note, risolto e domande da fare
  suggestions.py   domande suggerite locali (regole + differenze del confronto)
  study.py         piano di ripasso: data obiettivo, attività dilazionate e progresso (study_plan.json)
  exercises.py     esercizi generati localmente dal contenuto (cloze, domande aperte)
  chat.py          ricerca locale nelle trascrizioni con fonti (Chat ed esami → Chiedi)
  exam.py          simulazione d’esame locale mista (scelta multipla + aperte)
  share.py         pacchetto di studio condiviso offline (.zip: audio, testo, note, schema)
  tagging.py       tag suggeriti localmente dalla trascrizione
  prepare.py       Prepara tutto: tag, confronto se c’è un PDF, conteggi di studio
  comparison_auto.py confronto automatico locale trascrizione↔PDF (bozza euristica, manifest dei file)
  comparisons.py   confronto audio ↔ dispensa: dati per la UI, elenco file e percorso sicuro
  insights.py      Punti chiave automatici (frasi ricostruite, parole spia italiane)
  context.py       contesto per AI (trascrizione + documento + PDF + Punti chiave) e schema
  cli.py           riga di comando: list, context, schema, transcribe
  workspace.py     documento modificabile (notes.json), immagini, PDF e annotazioni
  hardware.py      controllo CPU / RAM / GPU / disco e modelli consigliati
  catalog.py       catalogo modelli, ricerca su disco, download opzionale
  config.py        impostazioni e lingue
  paths.py         percorsi (sviluppo e pacchetto PyInstaller)
  static/          interfaccia (HTML/CSS/JS, font, icone)
models/            tiny, base, small (faster-whisper, CTranslate2 int8)
models/diarization/ modello pyannote segmentation 3.0 ONNX + embedding CAM++
testdata/          audio di prova generati (italiano), formati, diarization_demo.wav (200 s)
scripts/           test, strumenti, generazione audio
docs/s/ schermate dell'applicazione
docs/AI_USAGE.md   guida CLI, API e contesto per l'AI
docs/AUDIO_ENHANCEMENT.md  misure e prova dei modelli + profili audio
docs/SCHEMA_REPRODUCIBILE.md guida al modello JSON dello schema + prompt DeepSeek Harness/API
docs/skills/       skill «sbobina-context» per agenti
specs/online/      specifiche non implementate: prodotto, architettura, API/OpenAPI, dati, mobile, privacy, qualità, piano
sbobina.spec       ricetta PyInstaller (one-folder)
dist/Sbobina/      applicazione pronta: Sbobina.exe + _internal + models
```

### Dati di una sbobina

`%LOCALAPPDATA%\Sbobbinatrice\sessions\<id>\` contiene `audio.wav`, `session.json` (trascrizione con tempi e parole), `schema.json` (schema a frecce editabile, per le quattro lezioni di esempio), `notes.json` + `assets\` (documento modificabile, immagini, tratti di penna), `confronto\` (quando preparato: dispensa annotata, report, dati, ZIP), e — se allegato — `source.pdf`, `pdf_pages\` e `pdf_notes.json` (annotazioni per pagina).

## Sviluppo

```powershell
# ambiente (già presente in .venv durante lo sviluppo)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# modalità sviluppo: server + finestra nativa
.\.venv\Scripts\python.exe -m app.main

# solo server HTTP (utile per i test / browser)
.\.venv\Scripts\python.exe -m app.main --no-window --port 8765
```

- Font inclusi: **Fraunces** e **Manrope** (licenza SIL Open Font License), scaricati in `app/static/fonts/`.
- Dipendenze runtime: faster-whisper 1.2.1, ctranslate2, onnxruntime, av (FFmpeg), sounddevice, fastapi, uvicorn, numpy, huggingface-hub, pymupdf (rendering PDF), psutil (controllo del PC). La finestra usa Microsoft Edge/Chrome in modalità applicazione (nessun framework GUI Python).
- Per ricostruire il pacchetto: `powershell -File scripts\build.ps1` (esegue PyInstaller, copia `models\` e il LEGGIMI accanto all'exe).

### Test automatici (tutti eseguiti con esito positivo)

| Test | Cosa verifica |
|---|---|
| `scripts/smoke_backend.py` | upload → job → sessione → audio Range → export → rinomina → elimina (con trascrizione reale) |
| `scripts/test_live_engine.py` | live con microfono simulato (WAV): chunk, segmenti, salvataggio, pausa/riprendi |
| `scripts/test_live_interim.py` | anteprima interim a velocità reale |
| `scripts/test_real_mic_api.py` | percorso microfono reale (sounddevice) dal server |
| `scripts/make_formats.py` + `test_formats_api.py` | 9 formati audio/video decodificati; pipeline MP4 completa; errore su file non audio |
| `scripts/ui_flow.cjs` | flusso UI completo: upload, anteprima job, sessione, click-parola, tastiera, seek, ricerca, SRT, rinomina, libreria, impostazioni, temi |
| `scripts/test_live_schema.py` | v1.13: schema vivo, titoli/definizioni, crescita, interim, endpoint |
| `scripts/ui_live_flow.cjs` | flusso UI live simulato: livelli, interim, fine, sessione sincronizzata, pausa/riprendi; v1.13 verifica Schema vivo e un titolo dalla lezione |
| `scripts/test_exe_live_schema.py` | v1.13: Schema vivo dentro Sbobina.exe con microfono simulato |
| `scripts/test_exe_backend.py` | pacchetto `dist\Sbobina\Sbobina.exe`: avvio, modelli inclusi, upload MP4, export, elimina |
| `scripts/ui_exe_flow.cjs` (+ `launch_exe_window.py`) | finestra reale del pacchetto: upload MP4, sessione, riproduzione, chiusura = uscita dell'exe |
| `scripts/test_workspace_api.py` | hardware e primo avvio, documento generato e salvato, immagini, PDF/rendering/annotazioni, upload audio+PDF, PDF non valido |
| `scripts/ui_workspace_flow.cjs` | UI v1.1–v1.21: PDF dalla home, editor (digitazione, grassetto, titolo, immagine, penna, undo, reload), PDF (penna, evidenziatore, nota, pagine, rimozione, ri-allegato); v1.21: gomma su vecchi tratti e PDF, Elimina selezione, × nota |
| `scripts/test_org_insights_cli.py` | v1.2: materia/tag e filtri/facets, Punti chiave, contesto JSON/MD/outline con PDF, CLI list/context/schema/transcribe |
| `scripts/ui_org_insights_flow.cjs` | UI v1.2: Punti chiave cliccabili, modale Materia e tag, persistenza, export Contesto per AI, filtri e raggruppamento libreria |
| `scripts/test_audio_enhance.py` | v1.3: profili audio, normalizzazione/gate, impostazione `audio_enhance`, job, WAV migliorato |
| `scripts/ui_audio_enhance_flow.cjs` | UI v1.3/v1.20: selettore audio (default Bilanciato, persistenza), badge «Audio migliorato», profilo Spento |
| `scripts/test_transcript_edit.py` | v1.4: modifica Trascrizione via `PUT /transcript`, validazioni, parole ritimbrate, `word_count`, contesto |
| `scripts/ui_transcript_edit_flow.cjs` | UI v1.4: Modifica trascrizione, Salva, Annulla, persistenza dopo reload; auto-scroll sulla parola attiva |
| `scripts/confronto_*.py` | genera dispensa annotata PDF + report colorato MD/HTML/JSON del confronto audio-dispensa |
| `scripts/render_schema.py` | rigenera lo SVG da un modello JSON con il renderer dell’app (riproducibilità byte-identica) |
| `scripts/ui_guide_flow.cjs` | UI v1.7: Guida passo passo dalla home/sidebar, 5 passi, dizionario pulsanti, FAQ |
| `scripts/test_diarization_api.py` | v1.8: assign_speakers, avvio/poll diarizzazione su 200 s, 3 voci, export, idempotenza |
| `scripts/ui_diarization_flow.cjs` | UI v1.8: Riconosci chi parla → chip Interlocutore, filtro, persistenza |
| `scripts/test_exe_diarization.py` | v1.8: diarizzazione dentro Sbobina.exe (sherpa-onnx e modelli inclusi, 3 voci in 47 s) |
| `scripts/test_organization_api.py` | v1.9: colori/stato/gruppi/nomi e colori interlocutori, filtri, validazione, export |
| `scripts/ui_organization_flow.cjs` | UI v1.9: gruppi, filtri Stato/Gruppo, raggruppa per gruppo, nomi/colori interlocutori |
| `scripts/ui_library_drag_flow.cjs` | UI v1.9.1/v1.19: trascina le card sui bersagli dei gruppi, conteggio, filtro, persistenza, indicazione esplicita «Fa parte del gruppo · N sbobine» |
| `scripts/test_unclear_api.py` | v1.9: tasto ?, note, risolto, elimina, conteggio Libreria |
| `scripts/ui_unclear_flow.cjs` | UI v1.9: segna con ?, scrive e salva domanda, copia, risolve/riapre, elimina |
| `scripts/test_exam_signals.py` | v1.9: segnali d’esame estesi |
| `scripts/test_suggestions_api.py` | v1.9: domande suggerite locali, limiti, contraddizioni dal confronto, salvataggio |
| `scripts/ui_suggestions_flow.cjs` | UI v1.9: pannello Domande suggerite, aggiungi a «?», persistenza |
| `scripts/ui_curated_questions_flow.cjs` | UI v1.14: badge domande curate, primi elementi, minuto, Aggiungi a ? |
| `scripts/ui_session_tabs_flow.cjs` | UI v1.16: Trascrizione solo testo, scheda Studio Ripasso/Domande/Esercizi, deep link, reload, audio continui |
| `scripts/test_chat_exam_api.py` | v1.17: chat locale con fonti e filtro; esame misto, rotazione, validazioni, determinismo |
| `scripts/ui_chat_exam_flow.cjs` | UI v1.17: chat con fonti, filtro, nessun risultato; esame, consegna, correzione, nuova simulazione, tema scuro |
| `scripts/test_prepare_api.py` | v1.20: Prepara tutto, tag suggeriti senza sovrascrittura, confronto con PDF, conteggi |
| `scripts/ui_prepare_all_flow.cjs` | UI v1.20/v1.21: Prepara tutto nella scheda Studio, tag automatici, riepilogo, nota locale vs AI |
| `scripts/ui_batch_flow.cjs` | UI v1.20: seleziona 3 file, coda sequenziale 1→2→3, apertura Libreria, audio Bilanciato |
| `scripts/test_share_pack_api.py` | v1.18: export/import ZIP condiviso, note/schema/PDF, nuova sessione, validazioni e sicurezza |
| `scripts/ui_share_pack_flow.cjs` | UI v1.18: Condividi pacchetto dalla sessione, import dalla Libreria, apertura, audio/note |
| `scripts/test_exe_share_pack.py` | v1.18: pacchetto condiviso dentro Sbobina.exe |
| `scripts/test_exe_chat_exam.py` | v1.17: chat ed esame dentro Sbobina.exe |
| `scripts/test_theme_contrast.py` | v1.15: token tema chiaro/scuro, contrasto ≥4,5:1, pannelli con colori semantici |
| `scripts/ui_theme_audit.cjs` | audit visivo chiaro/scuro su sessione reale e nuove schede, misure densità, screenshot 43–52 (manuale, richiede server con la sessione) |
| `scripts/test_exercises_api.py` | v1.11: esercizi cloze deterministi, opzioni, risposta, limiti |
| `scripts/ui_exercises_flow.cjs` | UI v1.11: pannello Esercizi, risposta errata/corretta, feedback, reload |
| `scripts/test_self_explanation_api.py` | v1.12: auto-spiegazione, salvataggio/aggiornamento/cancellazione, validazioni |
| `scripts/ui_self_explanation_flow.cjs` | UI v1.12: riquadro prima dei Punti chiave, conteggio parole, persistenza, cancella |
| `scripts/test_exe_exercises.py` | v1.11: esercizi dentro Sbobina.exe |
| `scripts/test_exe_self_explanation.py` | v1.12: auto-spiegazione dentro Sbobina.exe |
| `scripts/test_study_api.py` | v1.10: piano di ripasso, data esame, giri e scadenze, progresso, validazioni |
| `scripts/test_exe_study.py` | v1.10: piano di ripasso dentro Sbobina.exe |
| `scripts/ui_study_flow.cjs` | UI v1.10: pagina Piano di ripasso, 9 attività, spunta, reload, cambio data, rimozione |
| `scripts/test_exe_suggestions.py` | v1.9: domande suggerite dentro Sbobina.exe |
| `scripts/test_comparison_auto.py` | v1.9: confronto automatico locale generico da PDF, categorie, manifest file, errori, protezione confronto manuale |
| `scripts/ui_comparison_generic_flow.cjs` | UI v1.9: scheda Confronto con PDF, Genera confronto automatico, anteprima originale, persistenza |
| `scripts/test_exe_comparison_auto.py` | v1.9: confronto automatico generico dentro Sbobina.exe |
| `scripts/test_exe_unclear.py` | v1.9: tasto «?» e punti da chiarire dentro Sbobina.exe |

Dettagli e risultati in [docs/TEST_REPORT.md](docs/TEST_REPORT.md).
I test UI usano Playwright (Chromium via CDP) e richiedono i server di sviluppo avviati; le variabili `SBOBBINATRICE_TEST_STREAM_WAV` / `_SPEED` servono **solo** ai test per sostituire il microfono con un WAV e non hanno effetto nell'uso normale.
