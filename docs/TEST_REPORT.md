# Sbobina — report dei test (versione 1.21.0)

Data: data di esempio · Ambiente: Windows 10.0.26300 (x64), Python 3.11.0, 8 thread CPU, NVIDIA MX130 (non usata: trascrizione su CPU int8), display 1920×1080 al 125%.
Modelli: faster-whisper 1.2.1 · CTranslate2 4.9.4 · onnxruntime 1.32.0 · PyAV 18.1.1 · FastAPI 0.115.12 · uvicorn 0.34.2 · PyMuPDF 2.3 (PDF) · psutil 7.2.2 (hardware).

Sulla build **1.9.0** (dopo lo scambio in `dist`) sono stati eseguiti con esito positivo: `test_organization_api.py`, `ui_organization_flow.cjs`, `test_comparison_auto.py`, `ui_comparison_generic_flow.cjs`, `test_unclear_api.py`, `ui_unclear_flow.cjs`, `test_suggestions_api.py`, `ui_suggestions_flow.cjs`, `test_exam_signals.py`, `ui_org_insights_flow.cjs`, `smoke_backend.py`, `test_workspace_api.py`, `test_org_insights_cli.py`, `test_comparison_api.py`, `test_transcript_edit.py`, `test_exe_workspace.py`, `test_exe_v12.py`, `test_exe_organization.py`, `test_exe_comparison_auto.py`, `test_exe_unclear.py`, `test_exe_suggestions.py`, `test_exe_diarization.py`, `ui_exe_workspace_flow.cjs`. Le sezioni 1–7 documentano i test della base 1.0 e della 1.1; le sezioni 10–16 raccolgono i test delle versioni 1.2–1.8; la sezione 17 quelli nuovi della 1.9.

## 1. Backend: trascrizione da file, sessione, export

`scripts/smoke_backend.py` (server in-process, dati in `data-test/smoke`)

- Upload di `testdata/lezione_demo.mp3` (51,46 s, italiano, voce neuronale).
- Job: fasi `decoding` → `transcribing` → `done` in **39,1 s**; 9 segmenti progressivamente in streaming, 125 parole con timestamp, 1200 punti di forma d'onda.
- Lingua rilevata: `it` (probabilità 0,99). Segmenti con timestamp parola per parola (es. `Buongiorno` 0,06–0,80 s, prob. 0,965).
- Audio: `GET .../audio` → 200 con `Content-Length` esatto; `Range: bytes=0-999` → **206** con `Content-Range: bytes 0-999/1646636` e `Accept-Ranges: bytes`.
- Export: TXT 922 B, SRT 1085 B (timestamps `00:00:00,060 --> 00:00:06,480`), VTT 1075 B, Markdown 963 B, JSON 18 990 B — tutti 200 con `Content-Disposition` corretto.
- Rinomina (`PATCH /api/sessions/{id}`) → titolo persistito; elimina (`DELETE`) → cartella rimossa, libreria vuota.

## 2. Formati audio/video

`scripts/make_formats.py` — lo stesso spezzone di 8,00 s codificato e ridecodificato con il decoder dell'app (`app.audio.decode_audio`, PyAV):

| File | Byte | Durata decodificata | Esito |
|---|---:|---:|---|
| test.wav | 256 044 | 8,00 s | OK |
| test.mp3 (libmp3lame) | 65 133 | 8,00 s | OK |
| test.m4a (AAC) | 72 339 | 8,00 s | OK |
| test.flac | 152 965 | 8,00 s | OK |
| test.ogg (Opus) | 69 072 | 8,00 s | OK |
| test.opus (Opus) | 69 072 | 8,00 s | OK |
| test.webm (Opus) | 71 575 | 8,00 s | OK |
| test.mkv (Opus) | 71 638 | 8,00 s | OK |
| test_video.mp4 (AAC + video MPEG-4) | 83 892 | 8,00 s | OK |

`scripts/test_formats_api.py`

- Upload di `test_video.mp4` (video + audio) → job `done`, 1 segmento, 18 parole, durata 8,0 s, lingua `it`, output «Buongiorno a tutti. Oggi parliamo della fotosintesi…»; audio Range 206.
- Upload di un file di testo non audio → job `error` con messaggio leggibile («Non riesco ad aprire il file…»), sessione parziale rimossa (resta solo `lezione video`).

## 3. Live

`scripts/test_live_engine.py` — microfono simulato (`SBOBBINATRICE_TEST_STREAM_WAV=testdata/live_demo.wav`, 23,74 s, velocità 3×):

- Registrazione → `done`: **6 segmenti**, 51 parole con timestamp, 1200 punti forma d'onda, durata 23,74 s, lingua `it`, sessione salvata.
- Seconda registrazione con **Pausa/Riprendi** (pausa dopo 2,3 s per 1,2 s): il timer resta a 2,3 s, poi riprende; durata finale **21,04 s** (2,70 s in meno), 5 segmenti, testo coerente.
- `scripts/test_live_interim.py` a velocità reale 1×: l'anteprima provvisoria compare durante la registrazione (max 50 caratteri osservati; es. «la memoria lungo ter», «Per ricordare meglio, rip…»), poi viene sostituita dal finale.

`scripts/test_real_mic_api.py` — microfono reale (Realtek Microphone Array) via sounddevice sul server di sviluppo 8765:

- `/api/live/start` 200; stato `recording`; livello audio > 0; dispositivo riportato; stop dopo ~2,5 s → `stopping` → `done` in pochi istanti; sessione live da 2,8 s con sorgente `live` (nessun parlato rilevato nella stanza silenziosa). Sessione di prova poi eliminata.

## 4. Flusso UI file (Chromium 149 headless, Playwright via CDP)

`scripts/ui_flow.cjs` — 13 sezioni, tutte verdi, **zero errori console/page**:

1. Home: titolo «Nuova sbobina · Sbobina», dropzone presente.
2. Upload `lezione_demo.mp3` con input file → vista job; a 58% compaiono già 5 segmenti in anteprima; screenshot `docs/screenshots/02-job.png`.
3. Al termine navigazione automatica alla sessione: 9 segmenti, 125 parole, durata 51,46 s, 1200 punti, lingua «Italiano», testo con «fotosintesi».
4. Click su una parola → audio in riproduzione dal timestamp (15,56 s), **1 parola attiva** e **1 frase attiva**; icona play → pausa.
5. Tastiera: Spazio mette in pausa e riprende.
6. Click sulla forma d'onda al 50% → `currentTime` 25,73 s (durata 51,46).
7. Velocità: 1× → **1,25×**; etichetta aggiornata; toggle «Segui la lettura» funziona.
8. Ricerca «clorofilla» → 2 frasi evidenziate (1/2, 2/2); ricerca senza risultati → «Nessun risultato».
9. Export SRT → download `lezione demo.srt` (1084 B) valido con «-->» e «Buongiorno a tutti».
10. Rinomina → «Fotosintesi — lezione 1», persistita dopo reload.
11. Libreria: card presente, ricerca/filtro, stato vuoto del filtro.
12. Impostazioni/tema: modello file `small`, live `base`; tema scuro applicato e persistito nella home; toggle → chiaro.
13. Toggle `vad_filter` OFF/ON via UI, lingua → Italiano via UI e poi di nuovo automatica; verifica via `/api/settings`.

## 5. Flusso UI live simulato (Playwright, server 8766)

`scripts/ui_live_flow.cjs` — microfono simulato WAV a 1×:

- Avvio dal form: titolo «Memoria — lezione dal vivo» → vista registrazione con stato «In registrazione».
- Durante la registrazione: livelli audio ricevuti (max 1,0), 42/56 barre animate attive, 1 segmento definitivo già a metà (**1 frase · 3 parole**), anteprima interim vista (max **55 caratteri**).
- Al termine: sessione `live` con titolo, 6 segmenti, durata 23,74 s, 1200 punti forma d'onda; testo con «memoria», «breve termine», «lungo termine».
- Click su parola → riproduzione (t=3,08 s) con 1 parola e 1 frase attive.
- Seconda registrazione con Pausa: stato «In pausa», pulsante «Riprendi», timer fermo 00:00:02 → 00:00:02, ripresa; sessione «Prova pausa» 22,14 s, 6 segmenti.
- Zero errori console/page.

## 6. Pacchetto `dist\Sbobina`

Build: PyInstaller 6.22.3 (`scripts/build.ps1`, spec `sbobina.spec`) → exit 0.
Dimensione `dist\Sbobina` (v1.1.0): **1 049 MB** in 502 file — exe **14,7 MB** (versione file 1.1.0.0) + `_internal` 353 MB + `models` 679 MB (tiny 74,6 MB, base 141 MB, small 463,7 MB) + docs.
In `_internal`: static (HTML/CSS/JS/font/icone), faster-whisper con asset VAD Silero, onnxruntime, ctranslate2, tokenizers, av/FFmpeg, sounddevice/PortAudio, **pymupdf 2.3** (`_mupdf.pyd` + hook PyInstaller), **psutil 7.2.2**.
Warning di build residui: solo moduli opzionali non Windows (android, posix, tzdata…) — nessuno bloccante.

`scripts/test_exe_backend.py` (v1.0) — avvia `dist\Sbobina\Sbobina.exe --no-window --port 8773` con dati freschi e `SBOBBINATRICE_MODELS` rimosso:

- `/api/health` 200; `/api/meta`: `models_dir = dist\Sbobina\models`; tiny/base/small `available=True` dai modelli inclusi (medium trovato nella cache HuggingFace della macchina); 6 microfoni rilevati.
- Upload `test_video.mp4` → job `done` in **12,3 s**, 1 segmento, 18 parole, durata 8,0 s, lingua `it`; testo e SRT validi; Range 206; elimina ok; log senza errori.

`scripts/ui_exe_flow.cjs` — **finestra reale del pacchetto**:

- `Sbobina.exe` avviato senza argomenti → finestra applicazione Edge (Edge 159) su `http://127.0.0.1:65190/` → titolo «Nuova sbobina · Sbobina», viewport 1446×800, DPR 1,25.
- Upload di `testdata/formats/test_video.mp4` dalla finestra reale → job → sessione «test video»: 1 frase, 18 parole, 8 s; click parola → audio in riproduzione (2,83 s), 1 parola e 1 frase evidenziate.
- Zero errori console. Chiusura della finestra → `/api/health` non risponde dopo **1,1 s**; processo `Sbobina` uscito con codice 0; log pulito.
- Screenshot: `docs/screenshots/10-exe-window.png`, `docs/screenshots/11-exe-session.png`.

`scripts/test_exe_workspace.py` (v1.1) — `Sbobina.exe --no-window --port 8775` con dati freschi:

- `/api/health.version` **1.1.0**; `/api/meta` contiene `hardware` (i7-8565U, 8 thread, 7,9 GB RAM, GPU MX130, consigliati `small`/`base`); al primo avvio le impostazioni sono già `small`/`base`; `POST /api/hardware/refresh` 200.
- Upload `short2s.wav` + `slide_di_prova.pdf` insieme → job `done`, sessione con PDF di 3 pagine; `GET /notes` crea il documento (139 caratteri HTML); `PUT /notes` salva HTML e 1 tratto; upload immagine PNG → 200 e byte identici; `GET /pdf/pages/1.png` → PNG 48 590 B; pagina 4 → 404; `PUT/GET /pdf_notes` conservano evidenziatore e nota di testo (pagina 2 PNG > 5 KB). Log senza errori.

`scripts/ui_exe_workspace_flow.cjs` (v1.1) — finestra reale del pacchetto (Edge, CDP 9333, base URL `http://127.0.0.1:54020`):

- Home v1.1 con «Controllo del PC»; dalla home si sceglie `slide_di_prova.pdf` e poi `test_video.mp4` → sessione con 3 tab e PDF 3 pagine.
- **Documento**: modifica del testo («Modifica dalla finestra.») e tratto di penna (1 stroke, 11 punti) salvati in `notes.json` (HTML 266 caratteri).
- **PDF**: pagina 1/3 renderizzata; tratto penna + nota di testo «Appunto PDF dalla finestra» → `pdf_notes`: 1 tratto, 1 testo.
- **Trascrizione**: click su parola → audio in riproduzione a 3,34 s, 1 parola e 1 frase attive.
- Zero errori console; chiusura della finestra → `/api/health` non risponde dopo **0,7 s**, exe exit 0. Screenshot: `14-exe-documento.png`, `15-exe-pdf.png`.

## 7. Novità 1.1: controllo del PC, documento modificabile, PDF

### 7.1 API workspace — `scripts/test_workspace_api.py`

- **Hardware** (misurato su questa macchina): Intel Core i7-8565U, 4 core / 8 thread, 7,9 GB RAM (2,0–2,2 GB liberi), GPU NVIDIA GeForce MX130 2 GB, disco libero 19,6 GB su 475,7 GB; `gpu_usable=false` (Whisper resta su CPU int8); `recommended = small` per i file, `base` per il live; al primo avvio `settings.json` viene creato con questi modelli; `POST /api/hardware/refresh` 200.
- **Documento**: dopo `test_video.mp4` (base, 8 s, 1 segmento) `notes.json` esiste già (HTML 243 caratteri con titolo, data e trascrizione); `PUT /notes` salva HTML modificato e 2 tratti (punti preservati); payload non valido → **400**.
- **Immagini**: PNG 120×60 (218 B) → 200, URL `/assets/<32 hex>.png`, GET identico con `image/png`; file non-immagine o SVG → **400**.
- **PDF**: `slide_di_prova.pdf` 3 pagine → 200 e `session.pdf.pages=3`; pagina 1 PNG 48 590 B; pagina 4 → 404; `PUT /pdf_notes` salva tratti e testi normalizzati per pagina (pagine inesistenti scartate); payload non valido → 400.
- **Upload congiunto**: `short2s.wav` + PDF → job `done` (2,0 s) con PDF 3 pagine e documento; PDF rotto → **400** con messaggio chiaro, nessun job attivo; `DELETE /pdf` → PDF, pagine e annotazioni rimossi.

### 7.2 UI — `scripts/ui_workspace_flow.cjs` (Chromium 149, Playwright via CDP)

- Home: riga «Controllo del PC: 8 thread · 7,9 GB RAM · GPU non usata per Whisper → Small per i file»; pulsante «Allega anche un PDF», chip con il nome del PDF scelto.
- Upload MP4 + PDF → sessione con 3 tab (Trascrizione, Documento, PDF con badge **3**); PDF 3 pagine.
- **Documento**: testo generato presente e `contenteditable`; digitazione «Appunto aggiunto a mano»; grassetto su «Buongiorno» (`<b>`); stile Titolo 2 sul paragrafo; immagine 480×220 caricata e visibile; dopo reload persistono testo, immagine, grassetto e tratto.
- **Penna**: attivandola il testo non è editabile; tratto con 11 punti salvato; «Annulla tratto» funziona; tratto persistito dopo reload con canvas ridimensionato; ritorno alla modalità testo.
- **PDF**: pagina 1 a 952 px di larghezza; tratto penna; evidenziatore (`tool=highlighter`); Annulla tratto; nota di testo «Ricordare la fase luminosa»; navigazione 1→2→1 e nota ancora presente; rimozione PDF → stato vuoto; ri-allegato → 3 pagine, annotazioni azzerate, badge tab aggiornato.
- Zero errori console/page.

### 7.3 Regressione UI e backend sulla build 1.1.0

- `ui_flow.cjs`: tutte le 13 sezioni verdi — upload `lezione_demo.mp3`, 9 segmenti/125 parole/51,46 s, click-parola e audio sincronizzato, tastiera, seek, velocità, ricerca, **export SRT (download 1084 B)**, rinomina, libreria, impostazioni/temi, toggle. Zero errori console.
- `ui_live_flow.cjs`: microfono simulato a 1× — 6 segmenti/23,74 s, interim visto (max 35 caratteri), click-parola, seconda registrazione con pausa (22,04 s), zero errori.
- `smoke_backend.py` → exit 0 (stessi esiti: 9 segmenti, export, Range 206, rinomina/elimina); `test_formats_api.py` → exit 0 (MP4 1 segmento/18 parole, non-audio → errore pulito); `test_live_engine.py` → exit 0 (23,74 s → 21,24 s con pausa, 5 segmenti).

## 8. Note tecniche e scelte

- La prima versione del guscio usava pywebview/WebView2: su questa macchina pythonnet 3.2.1 non carica il runtime .NET Framework; con CoreCLR+WindowsDesktop pywebview 6.2.1 va in errore su `OpenFolderDialog` (API non disponibile in .NET Core). Scelta: finestra applicazione Chromium di **Microsoft Edge** (fallback Chrome), con profilo dedicato. `app/main.py` avvia il server locale, lancia il browser con `--app=http://127.0.0.1:<porta>` e termina quando la finestra viene chiusa.
- In questo ambiente di test Chromium richiede `--no-sandbox` per aprire la finestra (senza, la pagina resta bianca): il flag è incluso negli argomenti di avvio; su un desktop normale non cambia nulla per l'utente.
- La trascrizione resta **sempre locale**: il server ascolta solo su `127.0.0.1`; il motore Whisper gira su CPU con precisione int8.
- Variabili usate **solo dai test**: `SBOBBINATRICE_TEST_STREAM_WAV`, `SBOBBINATRICE_TEST_STREAM_SPEED` (microfono simulato), `SBOBBINATRICE_BROWSER_DEBUG_PORT` (CDP), `SBOBBINATRICE_DATA`, `SBOBBINATRICE_MODELS`. Non servono per l'uso normale.
- I test Playwright richiedono un browser avviato con CDP (Chromium 149 su porta 9222 per i test UI; la finestra del pacchetto su 9333) e i server di sviluppo 8765/8766 per `ui_flow.cjs` / `ui_live_flow.cjs`.

## 9. File di prova

- `testdata/lezione_demo.mp3` — lezione italiana di 51,46 s generata con edge-tts (voce Elsa), usata per trascrizione e benchmark.
- `testdata/live_demo.mp3/.wav` — lezione di 23,74 s per il live.
- `testdata/formats/*` — gli 8 formati audio + MP4 con video.
- `testdata/slide_di_prova.pdf` — 3 pagine di slide sulla fotosintesi (generato con PyMuPDF) per PDF e annotazioni.
- `testdata/immagine_prova.png` — immagine di prova 480×220 per l'editor del documento.
- `testdata/formats/short2s.wav` — spezzone di 2 s per i test di upload congiunto audio+PDF.
- `data-test/*` — cartelle di lavoro dei test (possono essere eliminate; vengono ricreate dai rispettivi script).

## 10. Novità 1.2: Punti chiave, materie/tag, contesto AI e CLI

### 10.1 Backend — `scripts/test_org_insights_cli.py`

- **Materia e tag**: `PATCH /api/sessions/{id}` con `subject="  Biologia  "` e `tags=["Fotosintesi","#Esame","fotosintesi","  ","Capitolo 3"]` → 200, `subject="Biologia"`, `tags=["Fotosintesi","Esame","Capitolo 3"]` (normalizzati, senza duplicati case-insensitive, senza `#`). `GET /api/sessions?subject=biologia`, `?tag=esame`, `?q=biologia` restituiscono la sessione; `facets` contiene materia e tag con conteggi. Payload non validi (13 tag, tag di 31 caratteri, materia di 81, campo sconosciuto, titolo vuoto) → 400. Le stringhe con virgole sono accettate (un tag = stringa).
- **Punti chiave** su una sessione di prova di 6 segmenti: 3 punti, indici 2/3/4, punteggi 2/4/8, motivi `principale`, `ricorda`, `esame + tenete presente + soprattutto`. Il documento generato include `<h2>Punti chiave</h2>` con le stesse frasi.
- **Contesto AI** (sessione + documento modificato + `slide_di_prova.pdf` + annotazione di testo): `GET .../context` restituisce `session, instructions, keypoints, transcript, document, pdf`; il PDF contiene 3 pagine di testo estratto e l'annotazione «Ripassare la fase luminosa». `?format=md` → 200, 4274 caratteri, `text/markdown`, `Content-Disposition` corretto; `?format=outline` → «Schema di studio» 1291 caratteri.
- **CLI** (sottoprocesso, `app.cli`): `list --json`, `context <id> --format md --out`, `context --format json`, `schema --latest --out` via `app.main cli` → exit 0 e file corretti. `transcribe short2s.wav --pdf slide.pdf --model base --language it --title "Lezione da CLI" --subject Chimica --tags "reazione, laboratorio" --out … --context-out …` → sessione con 1 segmento, durata 2,0 s, PDF 3 pagine, materia/tag salvati, contesto Markdown scritto. Le impostazioni iniziali (`small`, `auto`) sono state ripristinate dopo il comando.
- Una prima versione usava i segmenti Whisper grezzi (frasi spezzate a metà); ora `insights._sentence_units` ricostruisce **frasi complete** dai timestamp delle parole e mappa `segments` (tutti i segmenti coperti): testato con la lezione demo (3 Punti chiave, frasi intere).

### 10.2 UI — `scripts/ui_org_insights_flow.cjs` (Chromium 149, Playwright via CDP)

- Upload `lezione_demo.mp3` → **Punti chiave 3** (frasi complete: «Il prodotto principale…», «Ricordate che la fotosintesi…», «Per l'esame, tenete presente soprattutto…»), motivi mostrati `PRINCIPALE`, `RICORDA`, `ESAME · TENETE PRESENTE · SOPRATTUTTO`. I segmenti coinvolti sono evidenziati in trascrizione; il pannello `.kp-item` contiene 3 elementi; click sul primo → audio da ~15,7 s (inizio frase 15,04 s) e 1 frase attiva; screenshot `16-punti-chiave.png`.
- **Modale Materia e tag** (screenshot `17-organizza.png`): materia «Biologia», tag «Fotosintesi, Esame, capitolo 3» → salvati sul server e visibili nella riga `#sessionOrg`; restano dopo reload, insieme ai Punti chiave.
- Menu **Esporta** con 7 voci (`txt, srt, vtt, md, json, outline, context`); download «lezione demo - contesto AI.md», 3672 caratteri, con dati lezione, Punti chiave, trascrizione con tempi, documento e istruzioni. (Il test ha trovato e fatto correggere un bug: prima l'export passava `format=context` e scaricava JSON.)
- **Libreria** con due sbobine (Biologia; seconda sessione creata da `short2s.wav` e taggata Storia / Medioevo / capitolo 3): filtri `Materia` (Biologia, Storia) e `Tag` popolati; filtro materia → 1 card; filtro tag → 1 card; ricerca «medioevo» → 1 card; **Raggruppa per materia** → 2 gruppi (Biologia, Storia) con tutte le card; filtro + raggruppamento insieme → 1 gruppo. Screenshot `18-libreria-tag.png`.
- Zero errori console/page.

### 10.3 Pacchetto v1.2.0 (1 050,6 MB, 511 file)

- Build PyInstaller exit 0. `Sbobina.exe` 15 018 211 byte, FileVersion 1.2.0.0, SHA-256 `645676C6AFC664AB0D3858AC58EFE2E68AE4B5A437612D149B77C81145AB57B8`; `_internal` 353 MB + models 679 MB + docs (22 screenshot). In `_internal`: `pymupdf`, `psutil`, `httpx`/TestClient per la CLI, static aggiornata (hash allineato ad `app/static`).
- `scripts/test_exe_workspace.py` (aggiornato a 1.2.0): health 1.2.0, hardware, first-run settings, upload wav+pdf, notes, asset, pagine PDF, pdf_notes → tutto OK.
- `scripts/test_exe_v12.py`: PATCH materia/tag + filtri/facets; `/keypoints` e `/context` (json, md 1206 caratteri, outline) nel pacchetto; **`Sbobina.exe cli list/context/schema --out`** → exit 0 e file scritti; **`Sbobina.exe cli transcribe short2s.wav --subject Fisica --tags "onde, esperimento" --context-out`** → exit 0, sessione creata, contesto scritto; il TestClient è correttamente incluso nel bundle.
- `scripts/ui_exe_workspace_flow.cjs` (aggiornato v1.2, finestra reale Edge, base URL `http://127.0.0.1:65250`): home → PDF facoltativo + `lezione_demo.mp3` → sessione con **3 Punti chiave** (`principale`, `ricorda`, `esame + tenete presente + soprattutto`); click sul Punto chiave → riascolto dalla frase (verifica `currentTime` e frase attiva); Materia «Biologia» e tag «Fotosintesi, Esame» salvati dalla finestra; Documento con testo modificato e tratto di penna (HTML 1387, 1 stroke); PDF con tratto + nota «Appunto PDF dalla finestra»; click su parola → audio e evidenziazione (t≈3,34 s); zero errori console; chiusura finestra → server giù dopo **0,7 s**, exe exit 0. Screenshot `14-exe-documento.png`, `15-exe-pdf.png`.

### 10.4 Regressione sulla build 1.2.0

- `ui_flow.cjs`: 13 sezioni verdi — stessi esiti: 9 segmenti, 125 parole, 51,46 s, click-parola, ricerca, export SRT 1084 B, rinomina, libreria, impostazioni/temi. Zero errori console.
- `ui_workspace_flow.cjs`: documento (testo, grassetto, Titolo 2, immagine, penna, undo, reload) + PDF (pagina 952 px, penna, evidenziatore, nota, navigazione, rimozione/ri-allegato) → OK.
- `ui_live_flow.cjs`: microfono simulato 1× → 6 segmenti/23,74 s, interim, click-parola, pausa/riprendi (22,14 s) → OK.
- Python: `smoke_backend.py` exit 0; `test_formats_api.py` exit 0; `test_live_engine.py` exit 0 (23,74 → 21,14 s con pausa, 5 segmenti); `test_workspace_api.py` exit 0.

## 11. Novità 1.3: miglioramento audio e prova sulle quattro lezioni

### 11.1 Livello audio delle lezioni e profili di miglioramento

Misure sul file decodificato a 16 kHz (dettagli in `docs/AUDIO_ENHANCEMENT.md`): Docente A 45,6 min — RMS −31,6 dBFS, fondo −50,6, picco −0,7; Docente B 43,5 min — RMS −28,7, fondo −40,8, picco −0,5; Docente C fetale 45,3 min — RMS −30,0, fondo −41,8, picco −0,8; Docente C neonato 40,9 min — RMS −30,1, fondo −41,8, picco −0,4. Nessun clipping: parlato molto piano e rumore d'aula.

`app/audio.py` (solo numpy): rimozione DC, spectral gate a 512 punti / hop 160 con stima dello spettro del rumore dai frame più silenziosi, passa-alto morbido <~110 Hz, normalizzazione che **alza solo** il parlato piano fino al target (−22,5 / −22 / −21 dBFS) e limitatore morbido; la lunghezza resta identica. Profili: **Spento**, **Leggero** (predefinito: solo volume, denoise off), **Bilanciato** (gate 1,5×, −22 dBFS), **Forte** (gate 2,2×, −21 dBFS). `session.audio_enhance` salva `before`/`after`, `gain_db`, `snr_gain_db`, `denoise`.

- `scripts/test_audio_enhance.py` → OK. Su voce reale resa soffice+rumorosa (30 s): prima RMS −30,4 / parlato −28,6 / fondo −48,0 dBFS → **Leggero** +6,1 dB (parlato −22,5); **Bilanciato** +7,2 dB, SNR +7,2 dB; **Forte** +8,4 dB, SNR +11,6 dB; stessa lunghezza, tutto finito, picco ≤0,999. Impostazione di default `audio_enhance=light`, valore non valido → 400; job con Bilanciato → `audio_enhance.mode=balanced`, WAV salvato più forte; con Spento → `audio_enhance` assente; contesto AI con la nuova informazione.
- `scripts/ui_audio_enhance_flow.cjs` → OK. `#setAudioEnhance` presente con default **Leggero** e opzioni Spento/Leggero/Bilanciato/Forte; selezione Bilanciato → PATCH e persistenza dopo reload; upload → badge «Audio migliorato · Bilanciato» e dati sessione (`denoise=true`); con Spento nessun badge e `audio_enhance=null`; zero errori console. Screenshot `19-audio-settings.png`, `20-sessione-audio.png`.
- `scripts/benchmark_models.py` → `docs/benchmark_models.json` + `docs/AUDIO_ENHANCEMENT.md`. Due estratti di 45 s (Docente B 20:00, Docente A 15:00), small su 30 s del Esempio B per l'ablation: Spento conf. 0,798 / 12,2 % parole <0,5 / WER vs grezzo 0 / SNR 0 dB; **Leggero** 0,799 / 12,2 % / 10,2 % / ≈0 dB; **Bilanciato** 0,777 / 12,2 % / 16,3 % / **+4,8 dB**; **Forte** 0,767 / 14,9 % / 22,4 % / **+7,4 dB**. Small batched (batch 8): 8,0 s (3,74×), conf. 0,795, low<0,5 12,8 %, WER 28,6 % vs Small sequenziale: non usato per le sbobine finali.
- **Prova modelli** (stessi due estratti, Small/Medium/Base/Tiny, italian, VAD, beam 5, timestamp parola): Medium conf. media 0,871/0,805, WER di riferimento, 0,84–0,89× tempo reale, carico 8,0 s; **Small** 0,798/0,769, 11,9 %/19,1 % parole <0,5, WER 16,7 %/34,2 % vs Medium, 2,02×/2,87×, carico 2,4 s; Base 0,647/0,594, WER 50,0 %/58,9 %, 7,0×/7,6×; Tiny 0,494/0,479, WER 86,9 %/76,7 %, 3,4×/4,8×. **Medium è il più preciso; Small è il miglior compromesso; Base e Tiny non sono adatti a queste registrazioni.**

### 11.2 Le quattro sbobine complete (Small + Leggero, nella libreria reale)

`scripts/transcribe_examples.py` (ripresa automatica, `docs/example_transcriptions.json`) ha trascritto i quattro file in `%LOCALAPPDATA%\Sbobbinatrice\sessions`:

| Lezione | Durata | Segmenti | Parole | Conf. media | Parole <0,5 | Trascrizione | Guadagno audio | Sessione |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Lezione di esempio A | 45,6 min | 359 | 4 614 | 0,712 | 23,1 % | 1 080,3 s (18,0 min) | +7,5 dB | `fe73f76b-…` |
| Lezione di esempio B | 43,5 min | 504 | 5 949 | 0,643 | 31,6 % | 1 722,5 s (28,7 min) | +4,3 dB | `3c098c6e-…` |
| Lezione di esempio C | 45,3 min | 401 | 5 515 | 0,790 | 13,4 % | 1 112,7 s (18,5 min) | +6,1 dB | `ba78ddc8-…` |
| Lezione di esempio D | 40,9 min | 360 | 4 986 | 0,750 | 18,3 % | 1 092,5 s (18,2 min) | +6,2 dB | `e2f575a4-…` |

Totale: **2 h 55 min di audio, 21 064 parole, 83,5 min di trascrizione (2,1× tempo reale in media)**, tutte in italiano (prob. 0,970 / 0,976 / 0,975 / 0,867), modello `small`, `audio_enhance.mode=light`. Ogni sessione ha `audio.wav`, `session.json` (segmenti e parole con tempi) e `notes.json` (documento con Punti chiave) nella libreria reale; nessun 6-gramma ripetuto è emerso tranne una ricorrenza in fetale. Controllo mirato con Medium a 38:15–38:37: dove Small ripete 4 volte «anche quando si vede…», Medium legge «anche quando si va a fare la visita a medico sportiva» — una possibile allucinazione locale di Small, esempio del limite da correggere nel Documento. Le sbobine sono visibili aprendo Sbobina (o via `GET /api/sessions`).

### 11.3 Pacchetto v1.3.0 e regressioni

- Build PyInstaller exit 0. `dist\Sbobina`: **1 051 MB**, 521 file, 24 screenshot; `Sbobina.exe` **15 026 167 byte**, FileVersion **1.3.0.0**, SHA-256 `A25C1330C051D8B3FB8D16A80AEE6868A9FE8114535E981697722DA2FA77FA2D`; static allineata ad `app/static`.
- `scripts/test_exe_workspace.py` → health 1.3.0; upload wav+pdf: sessione con `audio_enhance.mode=light` (default), notes, asset, PDF, pdf_notes → OK. `scripts/test_exe_v12.py` → PATCH materia/tag, filtri/facets, keypoints/context json/md/outline, `Sbobina.exe cli list/context/schema/transcribe --out` → OK.
- `scripts/ui_exe_workspace_flow.cjs` (finestra reale Edge, base `http://127.0.0.1:63705`): badge «Audio migliorato» (Light) e `audio_enhance.mode=light`; 3 Punti chiave, click per riascolto; Materia/tag; Documento (HTML 1387, 1 tratto); PDF (1 tratto, 1 nota); riascolto (t=3,36 s); zero errori console; chiusura finestra → server giù dopo **0,7 s**, exe exit 0.
- Regressione UI: `ui_flow.cjs` 13 sezioni verdi; `ui_workspace_flow.cjs` OK; `ui_org_insights_flow.cjs` OK; `ui_live_flow.cjs` OK. Python: `smoke_backend.py`, `test_formats_api.py`, `test_live_engine.py`, `test_workspace_api.py`, `test_org_insights_cli.py` → exit 0 con il miglioramento audio attivo di default.

### 11.4 Aggiunte finali: download audio, scelta rapida del modello, solo italiano

- **Audio migliorato scaricabile**: `GET /api/sessions/{sid}/audio/download` restituisce il WAV salvato come allegato con nome «<titolo> - audio migliorato.wav» (o «… - audio.wav» senza miglioramento). `test_audio_enhance.py` → 200, `audio/wav`, `Content-Disposition: attachment`, 128 044 byte, intestazione RIFF e dimensione uguale al file; `ui_audio_enhance_flow.cjs` scarica «short2s - audio migliorato.wav» (64 044 byte) dal pulsante **«Scarica audio migliorato»**; con profilo Spento il pulsante dice «Scarica audio» e non contiene «migliorato». Screenshot `20-sessione-audio.png`.
- **Scelta rapida del modello**: in Impostazioni sopra i menu completi ci sono 3 card: **Veloce — Base** (circa 4–7×), **Bilanciato — Small** (circa 2×), **Qualità — Medium** (circa 0,85×, più preciso). Il click su Veloce imposta `file_model=base` e la card resta attiva dopo reload (verificato in `ui_audio_enhance_flow.cjs`, che elenca anche le etichette e i tempi indicativi); i menu completi Tiny/Base/Small/Medium restano disponibili.
- **Solo italiano**: default `language=it`, `GET /api/meta.languages` contiene solo Italiano, il selettore UI ha una sola opzione, `PATCH /api/settings` con `en` o `auto` → 400, `/api/live/start` rifiuta altre lingue, la CLI accetta `--language it` e rifiuta le altre; i test live usano `language=it`. `ui_flow.cjs` verifica una sola opzione e il default Italiano; `test_audio_enhance.py` verifica 400 su en/auto. Tutte le suite sopra sono state rieseguite dopo questa modifica (inclusi `ui_flow`, `ui_workspace_flow`, `ui_org_insights_flow`, `ui_live_flow` e i test Python).
- **Appunti di studio**: `docs/appunti/README.md` + 4 dispense Markdown (una per lezione) create leggendo i 1 624 segmenti/21 064 parole delle quattro sbobine. Ogni dispensa: «in una frase», mappa dei temi, 9–10 punti chiave con timestamp, definizioni/numeri, «da non confondere», 5 domande di autoverifica con risposta, glossario, nota sulle imprecisioni dell'ASR. Controlli a campione: 95 %, 40 %, 36–48 ore e Apgar presenti nei transcript. File: `esempio_a.md` (10 006 B), `esempio_b.md` (8 114 B), `esempio_c.md` (10 579 B), `docente_c_il_esempio_d.md` (9 490 B).
- **Sbobina.exe reso facile da trovare**: `AVVIA SBOBINA.cmd` nella cartella principale (controlla che esista `dist\Sbobina\Sbobina.exe` e lo avvia), `DOVE SI TROVA SBOBINA.txt`, e collegamento `Sbobina.lnk` sul Desktop; il vecchio `Sbobina.lnk` resta nella cartella. L'exe è sempre in `dist\Sbobina\Sbobina.exe` (non va spostato da solo perché usa `_internal` accanto).

## 12. Novità 1.4.0: modifica diretta della Trascrizione, auto-scroll per parola, schemi a frecce

### 12.1 Modifica diretta della Trascrizione e salvataggio

- Nuovo pulsante **«Modifica trascrizione»** sopra le frasi: fa diventare modificabile il testo di ogni frase (`contenteditable`), mostra la barra con **«Salva trascrizione»** e **«Annulla»**, e impedisce clic di riproduzione mentre si scrive. Ctrl+Invio salva, Esc annulla. Dopo il salvataggio la vista si ricarica con i nuovi dati; Annulla invece non scrive nulla.
- Nuovo endpoint **`PUT /api/sessions/{sid}/transcript`** con `{"segments":[{"index":0,"text":"..."}]}`. Valida indice e testo (vuoto → 400, frase > 4000 caratteri → 400, payload non lista → 400), salva `text`, aggiorna `word_count`, marca `edited: true`, imposta `transcript_edited_at`, e ridistribuisce i tempi delle parole della frase. Le altre frasi restano intatte.
- `app/transcriber.py::words_for_edited_text`: se il numero di parole non cambia conserva i tempi originali (correzioni di spelling/punteggiatura); se cambia, ripartisce la durata della frase in proporzione alla lunghezza delle parole. Test diretto: 5 parole da 10 s a 20 s → inizi 10,0 / 11,36 / 12,73 / 14,09 / 17,27; nessuna parola fuori dalla frase.
- `scripts/test_transcript_edit.py` → OK: sessione `Buongiorno a tutti!` (3 parole) corretta in `Buongiorno a tutti, ragazzi! Questa è la prova corretta.` → 9 parole ritimbrate, `changed: 1`, `word_count: 9`, `edited: true`, salvataggio verificato con GET, validazioni 400, seconda PUT identica `changed: 0`, `keypoints` e `context` funzionanti dopo la correzione.
- `scripts/ui_transcript_edit_flow.cjs` → OK: upload di `lezione_demo.mp3` (9 frasi, 125 parole), click su «Modifica trascrizione», 9 frasi `contenteditable`, modifica della prima frase in `CORREZIONE PROVA: …`, «Salva trascrizione» → il server ha `segments[0].text` nuovo, `edited: true`, 16 parole; la vista si aggiorna, dopo reload la correzione persiste; «Annulla» non salva e ripristina il testo salvato; zero errori console. Screenshot `docs/screenshots/21-trascrizione-modifica.png`.
- Nota: il **Documento** è un file separato e resta modificabile a parte; i tempi delle parole corrette sono stime ridistribuite, non i tempi originali di Whisper.

### 12.2 Auto-scroll legato alla parola attiva

- In `syncTime` (app.js) lo scorrimento non avviene più solo al cambio di frase: quando cambia la **parola attiva** e «Segui la lettura» è attivo, si controlla la sua posizione rispetto alla fascia visibile (`topGuard 190 px`, `bottomGuard 120 px`) e, solo se sta per uscire, si chiama `scrollIntoView({behavior:'smooth', block:'center'})`. Se la frase non ha parole si usa la frase come fallback. Anche il toggle «Segui la lettura» scorre sulla parola attiva.
- `scripts/ui_transcript_edit_flow.cjs` → OK: partendo da `scrollTop 0` e portando l'audio al 70 % della trascrizione, dopo 1,8 s la parola attiva è la n. 90, è dentro il viewport (`inside: true`), lo scroll è a 635 e il log delle chiamate `scrollIntoView` registra il target con classe `w` (parola), non solo `.seg` (frase).
- Regressione: `ui_flow.cjs` (13 sezioni) e `ui_workspace_flow.cjs` → OK con lo scroll attivo e il nuovo editor.

### 12.3 Schemi a frecce (riquadri, colori, frecce)

- `scripts/make_appunti_schemi.py` genera 4 SVG ad alta risoluzione (1560 px di larghezza): `01_esempio_a.svg` (1560×1130), `02_esempio_b.svg` (1560×1040), `03_esempio_c.svg` (1560×1130), `04_esempio_d.svg` (1560×1100), più le anteprime PNG e `docs/appunti/schemi/index.html`.
- Ogni schema è una vera mappa visiva: per Lezione di esempio A: sintomo/segno → fisiologico ~95% vs segni d'allarme → diagnosi differenziali; per Lezione di esempio B: nodo senoatriale → nodo atrioventricolare → fascio di His → branche → fibre di Purkinje, con simpatico/parasimpatico, ECG ≠ eco, gittata ≠ frequenza; per Lezione di esempio C: nato vivo/morto, tre fasce, cause e tre passaggi dell'adattamento; per Lezione di esempio D: definizione, cinque parametri Apgar, esame obiettivo e catena pratica.
- Le 4 dispense includono ora `![Schema a frecce …](schemi/…png)` e il link all'SVG; `docs/appunti/README.md` ha la sezione «Schemi a frecce»; il README principale la segnala. Tutti i file sono presenti anche in `dist\Sbobina\docs\appunti\schemi` (9 file: 4 SVG, 4 PNG, index.html).

### 12.4 Pacchetto v1.4.0 e test finali

- Build PyInstaller exit 0. `dist\Sbobina`: **1 051,7 MB**, **531 file**, **25 screenshot**, 9 file schemi; `Sbobina.exe` **15 029 173 byte**, FileVersion **1.4.0.0**, SHA-256 `FB0014D1FD7D8EF6979ACA2AA9CEBBF5A41DDFADC5F6067CC7E0EA7E3CDAE823`; `app/static` allineata al bundle.
- `scripts/test_exe_workspace.py` → OK (health 1.4.0, workspace, audio light) e `scripts/test_exe_v12.py` → OK (contesto, CLI, `--language it`).
- `scripts/ui_exe_workspace_flow.cjs` sulla finestra reale → OK: Punti chiave, Documento modificabile con penna, PDF, riascolto sincronizzato, zero errori console, chiusura pulita (server chiuso in 0,7 s, exit 0).
- Non sono state rieseguite in questa iterazione le suite 1.3 di audio/benchmark/lingua: il codice audio, i modelli e le impostazioni non sono stati toccati; i loro risultati restano nella sezione 11.

## 13. Novità 1.5.0: scheda Schema a frecce editabile, export con trascrizione, confronto con la dispensa

### 13.1 Schema a frecce dentro Sbobina

- `app/schemas.py`: modello JSON per sessione (`sessions/<id>/schema.json`) con `nodes` (riquadri: posizione, titolo, righe, colore, dimensioni), `edges` (frecce: punti, etichetta, colore), `texts` (testi liberi), `ops` (ordine di disegno) e `footer_text`. `normalize_model` valida dimensioni/testi/indici, `render_svg` rigenera lo SVG dopo le modifiche. Il generatore `scripts/make_appunti_schemi.py` ora scrive anche i modelli JSON: `docs/appunti/schemi/` ha 13 file (4 SVG + 4 PNG + 4 JSON + index).
- `scripts/seed_schemi_sessioni.py`: importati i 4 modelli nella libreria reale → Docente A **14 riquadri / 4 frecce**, Docente B **19 / 10**, Esempio C **11 / 4**, Lezione di esempio D **21 / 6**. Lo schema sta accanto a sessione e note.
- API: `GET /api/sessions/{sid}/schema` → `{schema: modello|null}`; `PUT /api/sessions/{sid}/schema` con `{"schema": ...}` → salva e restituisce il modello normalizzato; `GET /api/sessions/{sid}/schema.svg` → SVG `image/svg+xml`; `GET /api/sessions/{sid}/export?fmt=svg` → SVG allegato; `GET /api/sessions/{sid}/export?fmt=html` → **Sbobina completa (HTML)** con SVG inline + Punti chiave + trascrizione; errori di validazione → 400; sessione senza schema → 404 per SVG.
- UI: quarta scheda **Schema** (accanto a Trascrizione, Documento, PDF) con l’immagine SVG, pulsanti **Modifica schema**, **Scarica SVG**, **Sbobina completa (HTML)**. L’editor permette di cambiare titolo, sottotitolo, anno, titolo e righe di ogni riquadro (campi `details`), etichette delle frecce, testi liberi e nota a piè; **Salva schema** chiama la PUT e ricarica l’immagine, **Annulla** scarta. Aggiornato anche il menu Esporta della Trascrizione con le voci «Sbobina completa (HTML)» e «Schema a frecce (SVG)».
- `scripts/test_schema_api.py` → OK: sessione nuova senza schema; PUT del modello del Lezione di esempio D con titolo/riquadro modificati; GET, SVG rigenerato (1 `<svg>`, niente `<script>`), export SVG allegato, HTML con schema+Punti chiave+trascrizione, validazioni 400, trascrizione invariata, export classici intatti.
- `scripts/ui_schema_flow.cjs` → OK: upload `short2s.wav`, PUT schema; scheda Schema attiva, immagine SVG caricata (`naturalWidth>0`), 21 cards nell’editor; modifica titolo e primo riquadro → salvataggio → GET conferma, immagine ricaricata, reload mantiene; Annulla non salva; download **short2s.svg** 11 559 byte e **short2s.html** 13 884 byte con schema modificato e trascrizione; menu Esporta con le due voci; zero errori console. Screenshot: `docs/screenshots/22-schema-a-frecce.png`, `23-schema-editor.png`.
- Regressioni: `ui_flow.cjs` OK; `ui_workspace_flow.cjs` OK aggiornato a 4 schede; `ui_org_insights_flow.cjs` OK aggiornato a 9 voci nel menu Esporta. Le suite audio/live/transcript-edit non sono state rieseguite in questa iterazione (nessuna modifica al loro codice; restano valide).

### 13.2 Confronto audio ↔ dispensa — «Lezione di esempio D (2° modulo)»

- Fonte: PDF **`dispensa_originale.pdf`** (7 pagine, 232 505 byte) copiato come `docs/confronti/esempio_d/dispensa_originale.pdf`; trascrizione della sessione Lezione di esempio D (360 frasi, 40:52) esportata in `trascrizione_testo.txt` con timestamp; testo PDF in `dispensa_testo.txt`.
- `scripts/confronto_neonato_dispensa.py` genera **`dispensa_annotata.pdf`** (12 pagine, 257 495 byte): copertina con legenda e conteggi, le 7 pagine originali intatte, poi dopo ogni pagina interessata una pagina verde **«Dall’ascolto»** con le aggiunte dell’audio non presenti nella dispensa. Sequenza: p. 2 → 4 aggiunte; p. 3 → 3 aggiunte + 1 differenza; p. 4 → 7 aggiunte + 3 differenze; p. 7 → 1 aggiunta. Le differenze sono in riquadri/testo arancio **«Diverso · da verificare con l’ascolto»**. L’originale non è stato modificato.
- Conteggi del confronto (`confronto_dati.json`): **15 aggiunte**, **4 differenze da verificare**, **11 argomenti solo nella dispensa**, **10 conferme**. Report completi: `confronto_esempio_d.html` (22 167 byte, colorato), `confronto_esempio_d.md` (15 819 byte), dati `confronto_dati.json` (17 572 byte), indice `docs/confronti/README.md`.
- Esempi di aggiunte: cause dell’adattamento difficile (sedativi/oppioidi, immaturità polmonare, liquido nelle vie aeree, shunt del forame ovale), emogasanalisi, Apgar basso a 1 minuto (ossigeno/stimolazione, rivalutazione), riflessi di Moro e prensione, massaggio cardiaco delicato (cartilagine), accesso ombelicale/mascherina/intubazione, eritema e acrocianosi, FC 90–130 tra 1 e 6 anni, ipotonia dopo la nascita, casi di continuità assistenziale.
- Differenze da verificare: frequenza respiratoria (audio corrotto, si legge solo «40» vs 30–60 della dispensa), frequenza cardiaca basale (audio «probabilmente 160» vs 120–160), evoluzione delle macchie mongoliche, inquadramento del meconio (cronico vs acuto). Sono segnalate come incerte; l’ASR può aver omesso o deformato i numeri. La dispensa stessa avverte che la trascrizione automatica va verificata sull’audio.
- Anteprima copertina: `docs/screenshots/24-dispensa-confronto.png`.

### 13.3 Pacchetto v1.5.0

- Build PyInstaller exit 0. `dist\Sbobina`: **1 052,8 MB**, **547 file**, **28 screenshot**, 13 file in docs/appunti/schemi, 8 file in docs/confronti/esempio_d; `Sbobina.exe` **15 043 792 byte**, FileVersion **1.5.0.0**, SHA-256 `FC72595BD1CC49DDC5B8D8BE1B69FD408E4712071B974A6C8ADAAFB3870C536D`; static bundle allineata ad `app/static`.
- `test_exe_workspace.py` → OK (health/version 1.5.0, workspace, audio light), `test_exe_v12.py` → OK (context, CLI), `ui_exe_workspace_flow.cjs` → OK sulla finestra reale (4 schede, Punti chiave, Documento, PDF, riascolto, chiusura pulita in 0,7 s, zero errori console).

## 14. Novità 1.6.0: scheda Confronto nella UI — dispensa annotata, report, download e WhatsApp

### 14.1 Confronto dentro la sessione, non solo in docs

- `app/comparisons.py`: elenco tipizzato dei file del confronto nella cartella della sessione `sessions/<id>/confronto/` (chiave, nome, etichetta, descrizione, media type), `load_data`, `ui_payload`, `has_comparison`, `resolve_file` (accetta solo i file in elenco).
- `scripts/seed_confronto_sessione.py`: installato il confronto nella sessione reale **Lezione di esempio D** (`e2f575a4-b8d7-4b31-af52-aa7444d1591c`): 7 file copiati (dispensa annotata 257 495 B, report HTML 22 167 B, MD 15 819 B, JSON 17 572 B, dispensa originale 232 505 B, trascrizione TXT 35 100 B, testo dispensa TXT 10 119 B) + **`confronto_completo.zip` 482 496 B** (contiene tutto + LEGGIMI).
- `session_get` aggiunge `has_comparison` (true solo dove esiste `confronto/confronto_dati.json`). La libreria e le altre sessioni restano senza scheda Confronto.
- API: `GET /api/sessions/{sid}/comparison` → `{"comparison": {meta, aggiunte_audio, differenze, solo_dispense, conferme, files}}` oppure `null`; `GET /api/sessions/{sid}/comparison/file/{chiave_o_filename}` → allegato con `Content-Disposition: attachment` (o `inline` con `?inline=1`). File fuori elenco → 404.

### 14.2 Scheda «Confronto» nella UI

- Quinta scheda **Confronto** (icona sparkle) visibile solo dove `has_comparison` è vero: nella sessione reale del Lezione di esempio D convivono Trascrizione, Documento, PDF, Schema e Confronto.
- Contenuto: i 4 contatori (15 aggiunte, 4 differenze, 11 solo dispensa, 10 conferme); **tutte le 40 voci** in schede colorate (verde/arancio/blu/grigio); l’**anteprima PDF incorporata** (`<iframe src="…/comparison/file/dispensa_annotata?inline=1">`) con lo stesso PDF; i pulsanti **Scarica dispensa annotata (PDF)**, **Condividi su WhatsApp**, **Apri report completo** (HTML), **Tutto in uno ZIP**; l’elenco di tutti i file scaricabili con descrizione e dimensione. Screenshot: `docs/screenshots/25-confronto-scheda.png`, `26-confronto-anteprima.png` (con il lettore PDF nell’app).
- **WhatsApp**: il pulsante usa `navigator.share({files:[File PDF]})` se `navigator.canShare` lo consente (condivisione di sistema Windows); se non disponibile fa il fallback: scarica `Dispensa annotata - <titolo>.pdf` via Blob e mostra «PDF scaricato: allegalo nella chat di WhatsApp». Accanto c’è il link a WhatsApp Web e la spiegazione. Il PDF scaricato finisce nella cartella Download e si allega con la graffetta.
- `scripts/test_comparison_api.py` → OK: prima del confronto `has_comparison=false` e comparison null; dopo l’installazione conteggi `[15, 4, 11, 10]`, 8 file, PDF 257 495 byte con `application/pdf` + attachment, `inline=1` → inline, HTML/JSON/originale/ZIP 200, file non in elenco/sessione inesistente → 404.
- `scripts/ui_comparison_flow.cjs` → OK: upload di prova → 4 schede e nessun link Confronto; copiati i file → 5 schede, Confronto attiva; contatori giusti; 15+4+11+10 schede; iframe con anteprima; 7+ file in elenco; download del PDF 257 495 byte identico; fallback WhatsApp (forzato `canShare=false`) → download `Dispensa annotata - short2s.pdf` e messaggio guida; report HTML raggiungibile; zero errori console. È stato anche verificato che il browser espone `navigator.share`/`navigator.canShare`; il fallback è quindi la strada coperta dal test.

### 14.3 Pacchetto v1.6.0

- Build PyInstaller exit 0. `dist\Sbobina`: **1 053,2 MB**, **549 file**, **30 screenshot**; `Sbobina.exe` **15 047 308 byte**, FileVersion **1.6.0.0**, SHA-256 `3BF734AE970AAE2E197F27F5BE54F57F9C0CD0034FD2A5C0F1FADA98BED93A44`; `app/static` allineata al bundle.
- Dopo il bump a 1.6 sono stati rieseguiti `ui_comparison_flow.cjs` e `ui_schema_flow.cjs` (screenshot aggiornati a v1.6) → OK. `test_exe_workspace.py` → health 1.6.0 e workspace; `test_exe_v12.py` → OK; `ui_exe_workspace_flow.cjs` → OK sulla finestra reale del pacchetto (4 schede per una sessione nuova, Punti chiave, Documento, PDF, riascolto, chiusura pulita in 0,7 s, zero errori console).
- Le regressioni UI 1.5 (`ui_flow`, `ui_workspace_flow`, `ui_org_insights_flow`) e `test_schema_api.py` sono state eseguite sul codice v1.5 identico salvo il numero di versione; in questa iterazione non sono state ripetute.

## 15. Novità 1.7.0: Guida passo passo, schema riproducibile, dispensa con audio incorporato

### 15.1 Guida passo passo (per chi non ha sviluppato l’app)

- Nuova voce nella sidebar **Guida passo passo** (`#/guida`, `renderGuideView`) e richiamo nella home **«Prima volta? Non sai da dove iniziare?»**. Cinque passi: Carica una lezione → Ascolta e correggi → Studia con le schede → Esporta e condividi → Se qualcosa non torna. In fondo **23 pulsanti spiegati** (Nuova sbobina, Dal vivo, Libreria, Trascrizione, Documento, PDF, Schema, Confronto, Esporta, Segui la lettura, Modifica trascrizione, Modifica schema, Scarica sorgente JSON/Importa JSON, Condividi su WhatsApp, Dispensa con audio, Tutto in uno ZIP, …) e **8 domande frequenti**. Link diretti a Nuova sbobina, Dal vivo, Libreria, Impostazioni.
- `scripts/ui_guide_flow.cjs` → OK: dalla home si apre `#/guida` con un clic, 5 passi, ≥20 pulsanti, ≥6 FAQ, voce laterale attiva, link di ritorno funzionanti, zero errori console. Screenshot: `docs/screenshots/27-guida-passo-passo.png` (tema chiaro).
- **Computer use (app reale 1.7)**: `cua.getCapabilities()` → Windows, accessibilità e screen recording attivi, sessionLocked=false, systemInput=false (ho usato solo input alla finestra, senza portarla in primo piano). Riaperta la finestra dell’app dell’utente con il nuovo exe; screenshot: tema scuro, v1.7, sidebar con «Guida passo passo». Clic sulla voce → la pagina Guida si apre mostrando i cinque passi. La finestra è rimasta aperta per l’utente.

### 15.2 Schema riproducibile

- `GET /api/sessions/{sid}/schema.json` restituisce il **modello puro** come allegato (`schema.json`); il precedente `GET /schema` continua a restituire `{schema: …}` per la UI. Nella scheda Schema: **Scarica sorgente JSON** e **Importa JSON**; l’import accetta sia il modello puro sia il wrapper, valida lato server e rigenera subito l’SVG. Se l’editor è aperto, l’import lo chiude.
- `scripts/render_schema.py modello.json uscita.svg` rigenera lo SVG con lo stesso renderer della app. Verifica eseguita su tutti e quattro: **JSON → SVG byte-identico** al file `docs/appunti/schemi/*.svg` (hash riportati in [docs/SCHEMA_REPRODUCIBILE.md](SCHEMA_REPRODUCIBILE.md)). I 4 SVG sono stati allineati al renderer della app.
- `scripts/ui_schema_flow.cjs` → OK anche nel nuovo ciclo: scarica `schema.json` (modello aggiornato), lo modifica, lo reimporta con `#schemaImportInput`, il titolo cambia in «Schema importato dal JSON», il successivo export SVG/HTML contiene la modifica; zero errori console.
- Guida dedicata: `docs/SCHEMA_REPRODUCIBILE.md` con struttura del modello, comandi, tabella degli hash e **prompt pronto** per DeepSeek Harness/API. L’app non salva chiavi API né chiama DeepSeek da sola: la generazione creativa resta nel Harness/API e il risultato JSON viene importato; il rendering è puro e deterministico.

### 15.3 Dispensa con audio incorporato

- Perché non dentro il PDF: i viewer PDF di Edge/Chrome non riproducono audio nativo in modo affidabile. Soluzione: **`dispensa_con_audio.html`** autonomo (21 142 698 B) con le 12 pagine della dispensa annotata incorporate come JPEG, l’audio della lezione in **MP3 base64** (14 714 829 B; 48 kbps, durata 2452,33 s) e **tasti ▶** per ogni aggiunta/differenza che impostano `currentTime` al timestamp giusto. Il PDF annotato (ora **259 185 B**) ha 5 link cliccabili «ASCOLTA» (copertina + le 4 pagine Dall’ascolto) che aprono la dispensa interattiva alla pagina corrispondente. Nella scheda Confronto c’è il pulsante **Dispensa con audio**; tra i file ci sono ora **10 voci** (con `Dispensa con audio (HTML)`, `Audio lezione (MP3)`, ZIP aggiornato a 23 257 657 B).
- `scripts/make_dispensa_audio.py` → genera HTML e MP3 (codifica PyAV: l’MP3 inizia con `ID3`). `scripts/seed_confronto_sessione.py` ricopia il confronto nella sessione reale, ora 10 file.
- `scripts/ui_audio_dispensa_flow.cjs` → OK: file locale aperto senza server; 12 `.page-card` e 12 immagini caricate; 12 pagine; audio `readyState 4`, durata 2452.330688 s, `currentSrc` 19 619 795 caratteri (audio dentro il file, non link esterni); ≥19 tasti `.cue` (15+ verdi, 4+ arancio). Clic su «▶ 00:00:01 Farmaci materni e neonato soporoso» → dopo 0,9 s `currentTime=1.529771`, `paused=false`, stato «In ascolto». Zero errori console. Screenshot: `docs/screenshots/28-dispensa-con-audio.png`.
- `scripts/ui_comparison_flow.cjs` aggiornato → OK: ora copia 9 file + ZIP, trova il pulsante **Dispensa con audio**, il PDF scaricato è di 259 185 byte, le voci file aumentano; il resto (statistiche, 40 schede, anteprima, WhatsApp, report) resta verde. `scripts/test_comparison_api.py` → OK con 10 file, `dispensa_audio_html` (contiene data audio) e `audio_mp3` (audio/mpeg, `ID3`).

### 15.4 Pacchetto v1.7.0

- La prima build in `dist` è stata bloccata perché l’app 1.6 era aperta dall’utente e teneva occupato `Sbobina.exe` (PermissionError WinError 5). Ho quindi compilato in `dist-next`; con computer use ho chiuso per pochi secondi la finestra (pulsante «Chiudi» dall’albero accessibilità), ho sostituito `dist` con la nuova build (la vecchia è in `dist-old-v16` durante la verifica) e ho riaperto l’app 1.7.
- `dist\Sbobina`: **1 087,7 MB**, **554 file**, **32 screenshot**; `Sbobina.exe` **15 047 722 byte**, FileVersion **1.7.0.0**, SHA-256 `7D237FCE42EACBF2947E74D410593B8B10FEAD9CCFB2D4E90869AEC33D6943F0`; `app/static` allineata al bundle.
- Dopo lo swap: `test_exe_workspace.py` → OK (health 1.7.0), `test_exe_v12.py` → OK, `ui_exe_workspace_flow.cjs` → OK sulla finestra reale (chiusura pulita in 1,2 s, zero errori console). Poi riaperta con computer use la finestra 1.7 reale (libreria produzione, 4 sessioni) e verificata la Guida.

## 16. Novità 1.8.0: interlocutori (diarizzazione) + verifica Live/offline

### 16.1 Riconoscimento degli interlocutori

- `app/diarization.py`: pipeline offline con **sherpa-onnx 2.0.4** (ONNX Runtime, niente torch): modello di segmentazione **pyannote segmentation 3.0** (`model.onnx`) + embedding vocale **3D-Speaker CAM++** (`3dspeaker_speech_campplus_sv_zh-cn_16k-common.onnx`), entrambi in `models\diarization\`. Restituisce segmenti `{start,end,speaker}`; `assign_speakers` assegna a ogni frase l’interlocutore con più sovrapposizione e rinumera i gruppi per tempo di parola decrescente (Interlocutore 1 = chi parla di più). I segmenti senza sovrapposizione restano senza etichetta.
- `DiarizationManager`: un solo thread daemon per sessione; `GET /api/sessions/{sid}/diarization` → `available|running (+progress)|done (+speaker_count)|error`; `POST /api/sessions/{sid}/diarize` avvia e ritorna subito; una seconda POST mentre running non duplica il lavoro, e dopo `done` non riavvia. `session_get` include `diarization_state`; a fine lavoro la sessione salva `diarization` (modello, numero voci, statistiche, secondi, `finished_at`) e ogni frase ha `speaker` (0-based). I campi `diarization`/`speaker` compaiono anche negli export JSON e nei segmenti del contesto AI.
- UI (scheda Trascrizione, anche per sbobine Live): pulsante **Riconosci chi parla** (disabilitato durante il lavoro, mostra «Riconosco chi parla… N%»); a fine lavoro al suo posto compaiono «N interlocutori», un **chip colorato** su ogni frase («Interlocutore 1/2/3…») e un menu **filtro per interlocutore** (Tutti / singole voci). Il chip e il filtro restano dopo reload. La Guida passo passo è stata aggiornata (nuovo passo, voce del dizionario pulsanti, FAQ).
- Export testuali: TXT, Markdown, Sbobina completa HTML e contesto AI includono «Interlocutore N:» (nessun cambiamento per le sessioni senza interlocutori). Screenshot: `docs/screenshots/29-interlocutori.png`.

### 16.2 Test eseguiti

- `scripts/test_diarization_api.py` → OK: `assign_speakers` sintetico (sovrapposizione, riordino, secondi), modelli disponibili; upload di `testdata/diarization_demo.wav` (estratto reale di 200 s con domande/risposte, modello Base), `POST /diarize`, polling, **3 interlocutori in 47,1 s**, 29/29 frasi etichettate, distribuzione 27/1/1; export TXT/MD/HTML e contesto contengono lo speaker; seconda POST durante running e dopo done non duplica.
- `scripts/ui_diarization_flow.cjs` → OK: prima nessun chip, pulsante attivo; click → etichetta «Riconosco chi parla… 0%»; dopo ~47 s (3 voci) 29 chip, etichette Interlocutore 1/2/3; filtro sul primo interlocutore → 27 frasi visibili su 29, «Tutti» → 29; reload mantiene chip e filtro; zero errori console. Fix trovato col test: durante il lavoro pesante alcune richieste di polling si sovrapponevano e generavano toast duplicati → aggiunto `diarPollBusy`.
- **Live/offline**: `test_live_engine.py` → OK (6 frasi, parole con probabilità, durate 23,74 vs 21,14, delta 2,6); `test_live_interim.py` → OK (interim fino a 53 caratteri, 6 segmenti finali, stato done). Dunque la trascrizione dal vivo (con modello live) continua a funzionare insieme a quella da file (offline). La diarizzazione si può lanciare anche sulle sbobine live dopo «Termina e salva» (stesso pulsante). Regressioni: `smoke_backend.py`, `test_workspace_api.py`, `test_org_insights_cli.py`, `test_comparison_api.py` → OK con il nuovo campo speaker.
- **Exe 1.8**: `test_exe_diarization.py` → OK dentro `Sbobina.exe` (sherpa-onnx e modelli inclusi): 3 interlocutori in 47,1 s. `test_exe_workspace.py` → OK; `test_exe_v12.py` → OK; `ui_exe_workspace_flow.cjs` → OK sulla finestra reale (chiusura pulita in 0,7 s, zero errori console).

### 16.3 Pacchetto v1.8.0 e stato

- Build PyInstaller riuscita in `dist-next` (l’app 1.7 era aperta; dopo lo scambio in `dist` l’app non c’era più e non è stata riaperta in questa fase), inclusi `sherpa_onnx`, le sue librerie e i 13 file di `models\diarization`. `dist\Sbobina`: **1 159,5 MB**, **577 file**, **33 screenshot**; `Sbobina.exe` **15101226 byte**, FileVersion **1.8.0.0**, SHA-256 `3D49860B3406A0938C8DEBCD6430511044A6FF850BFA0F850955EC3F40BA4778`; static allineata.
- **Quattro lezioni esistenti aggiornate**: l’automatico sul Lezione di esempio D ha prodotto 16 cluster (305 frasi al principale + 15 micro-gruppi) → sovra-segmentazione. Rifatta la diarizzazione con numero di gruppi vincolato a 2 (`scripts/diarize_examples.py --ratio 0.15 --num-speakers 2 --force`): Esempio D 2 voci (341/19 frasi; 2254/83 s), Docente A 2 voci (352/7; 2390/19 s), Docente B 2 voci (346/158; 1531/765 s), l’esempio C 1 voce (401 frasi, tutte del docente: domande retoriche). La libreria reale ha ora `speaker` in ogni frase e `diarization` con `num_speakers_requested=2`; `docs/example_diarization.json` raccoglie i risultati. Fallback aggiunto in `assign_speakers`: 3 frasi senza sovrapposizione (2 Docente A, 1 Docente B) hanno ereditato il parlante del segmento più vicino nel tempo. Le etichette sono generiche, non validate con ascolto umano.
- **Limite**: senza vincolo il riconoscimento automatico sovra-segmenta le lezioni lunghe (16 cluster in prova). Con 2 gruppi il risultato su tre lezioni è plausibile ma non verificato a orecchio. Il pulsante UI usa ancora l’automatico; per rifare le esistenti si usa `scripts/diarize_examples.py --num-speakers 2 --force`.
- **Risposta al «tutte le cose implementate?»**: sì per trascrizione offline e Live (test verdi), e ora anche interlocutori; restano le etichette automatiche da controllare, non sono nomi veri.

## 17. Novità 1.9.0: organizzazione, interlocutori, confronto automatico, tasto «?» e domande suggerite

### 17.1 Cosa è stato aggiunto

- **Modello dati**: `session.json` accetta ora `color` (‑vuoto o #rrggbb), `listen_status` (`to_listen`/`listened`, default `to_listen`), `group_ids` (lista di id gruppo), `speaker_names` e `speaker_colors` (mappa numero interlocutore → testo/colore). `SessionStore.update_details` valida tutto in una scrittura atomica; i riepiloghi della Libreria espongono colore, stato e gruppi. `app/organization.py` contiene validatori e `GroupStore` (file `groups.json` nella cartella dati, nessun servizio esterno).
- **API**: `GET/POST/PATCH/DELETE /api/groups` (nome unico, colore, conteggio; l’eliminazione toglie il gruppo dalle sbobine senza cancellarle); `GET /api/sessions?group=<id|none>&status=to_listen|listened`; `GET /api/sessions` include `groups`; `PATCH /api/sessions/{id}` accetta i nuovi campi e rifiuta gruppi inesistenti/valori non validi. Gli export testuali usano i nomi personalizzati degli interlocutori.
- **UI Libreria**: sulla card pallino e bordo del colore, chip dei gruppi, stato «Da ascoltare/Ascoltato» cliccabile per invertirlo. Nuovi filtri **Stato** e **Gruppo**, pulsante **Raggruppa per gruppo** (le sbobine senza gruppo in «Senza gruppo») e **Gestisci gruppi** (crea, rinomina, cambia colore, elimina). Il modal «Organizza sbobina» ora contiene: materia, tag, **stato di ascolto**, **colore** (palette + color picker + Nessuno) e **checklist gruppi**.
- **UI interlocutori**: dopo la diarizzazione, pulsante **Nomi e colori** nella barra della Trascrizione → per ogni interlocutore nome e colore; i chip delle frasi si aggiornano (testo scuro/chiaro calcolato per contrasto) e restano dopo il reload; anche gli export usano il nome scelto. Un nome vuoto torna a «Interlocutore N».
- **Confronto automatico locale per qualsiasi sbobina con PDF**: `app/comparison_auto.py` estrae il testo del PDF allegato (PyMuPDF) e lo confronta con le frasi della trascrizione (somiglianza lessicale offline, con radici corte; nessun modello AI). Produce `aggiunte_audio`, `differenze` (numeri discordanti), `solo_dispense`, `conferme`, con timestamp/pagina, e un manifest `files`; `comparisons.py` usa il manifest nel confronto automatico e mantiene il vecchio elenco fisso per il Esempio D. Endpoint `POST /api/sessions/{sid}/comparison/generate`: 400 se manca il PDF, 409 se esiste un confronto manuale (non viene sovrascritto), rigenerabile se automatico. La scheda Confronto compare con qualunque PDF allegato e, se non c’è un confronto, offre **Genera confronto automatico**; per il generico l’anteprima mostra il PDF originale e non compaiono pulsanti inesistenti (dispensa annotata, WhatsApp). File generati: `confronto_automatico.html`, `confronto_automatico.md`, `confronto_dati.json`, `dispensa_testo.txt`, `trascrizione_testo.txt`, `dispensa_originale.pdf`.
- **PDF del Lezione di esempio D**: la dispensa esisteva solo in `confronto/dispensa_originale.pdf`; ora è copiata in `source.pdf` e `session.pdf` ha i metadati (7 pagine, 232 505 byte), quindi la scheda PDF la mostra e la rende annotabile. I 10 file del confronto restano intatti.
- **Tasto «?» / Punti da chiarire**: ogni frase della Trascrizione ha un pulsante `?`; un clic salva una voce in `unclear_points` (id `u-…`, seg, start/end, testo, nota, resolved, created_at) e la frase si accende. Pannello in cima con minuto cliccabile per riascoltare, campo nota salvato al blur, «Segna come chiarito»/«Riapri», «Elimina», «Copia domande» (testo pronto per ricevimento/email: la «modalità silenziosa»). API `POST /api/sessions/{id}/unclear`, `PATCH/DELETE /api/sessions/{id}/unclear/{uid}`; `unclear_count` nella Libreria. Modulo `app/unclear.py`.
- **Segnali d’esame estesi**: `insights._CUES` riconosce anche «questo lo chiedo», «lo chiedo», «per l’esame», «all’esame», «domanda d’esame», «ripeto/ve lo ripeto», «mi raccomando», «non dimenticate».
- **Domande suggerite**: `app/suggestions.py` genera al massimo 6 spunti locali ed euristici (nessun modello AI) — numeri, «sempre/tutti/mai», definizioni, confronti, esempi e contraddizioni numeriche dal confronto automatico — con timestamp, `seg` e citazione. `GET /api/sessions/{sid}/suggestions?limit=1..12`. Pannello in cima alla sbobina; «Aggiungi a ?» salva la domanda tra i Punti da chiarire (accoda la nota se esiste già, senza duplicare).
- Screenshot: `30-gruppi-libreria.png`, `31-organizza-sbobina.png`, `32-modifica-interlocutori.png`, `33-libreria-gruppi-colori.png`, `34-confronto-automatico.png`, `35-punti-da-chiare.png`, `36-domande-suggerite.png`.

### 17.2 Test

- `test_organization_api.py` → OK: default; CRUD gruppi con duplicati/nome vuoto/colore non valido; patch completo; filtri stato/gruppo/tag; export con «Docente: …»; validazioni; eliminazione gruppo senza perdere la sbobina.
- `ui_organization_flow.cjs` → OK: creazione «Gruppo Esempio B» dalla UI; modale organizzazione con stato Ascoltato e colore #4b6cb7; nomi/colori Docente/Studenti applicati ai chip; filtri Stato/Gruppo; raggruppa per gruppo (Gruppo Esempio B + Senza gruppo); toggle stato; persistenza; zero errori console.
- Regressione `ui_org_insights_flow.cjs` → OK (Punti chiave, modal materia/tag esteso, export contesto AI, filtri e raggruppamento per materia); backend `smoke_backend.py`, `test_workspace_api.py`, `test_org_insights_cli.py`, `test_comparison_api.py`, `test_transcript_edit.py` → OK.
- `test_comparison_auto.py` → OK: senza PDF 400, con `slide_di_prova.pdf` genera (aggiunte 1, solo dispensa 2, conferme 2 dopo deduplica), report HTML/MD e PDF scaricabili, manifest di 6 file, rigenerazione automatica permessa, confronto manuale protetto; `test_comparison_api.py` continua a passare (10 file del Esempio D invariati).
- `ui_comparison_generic_flow.cjs` → OK: tab Confronto con il solo PDF allegato, «Genera confronto automatico», schede presenti, anteprima del PDF originale, nessun pulsante di dispensa annotata/WhatsApp inesistente, report scaricabile, persistenza, zero errori console.
- `test_unclear_api.py` → OK: aggiunta punto, deduplica con nota, PATCH nota/risolto, validazioni, riapertura, eliminazione, conteggio `unclear_count`.
- `ui_unclear_flow.cjs` → OK: tre pulsanti `?`, click segna la seconda frase, pannello con citazione, nota salvata al blur, copia domande negli appunti, reload, risolto → nuovo punto → rimozione, Elimina, zero errori.
- `test_exam_signals.py` → OK: riconosce «questo lo chiedo», «ve lo ripeto», «mi raccomando», «per l’esame», «non dimenticate»; regressione `test_org_insights_cli.py` → OK.
- `test_suggestions_api.py` → OK: cinque categorie locali, limite, contraddizione dal confronto con seg/00:06, salvataggio tra i «?», frase interrogativa che non genera spunti; `ui_suggestions_flow.cjs` → OK: pannello, minuto, citazione, «Aggiungi a ?», persistenza, nessun duplicato.
- Exe: `test_exe_suggestions.py` → OK (numero + universale dentro Sbobina.exe); `test_exe_unclear.py` → OK; `ui_exe_workspace_flow.cjs` → OK sulla finestra reale 1.9 (5 schede incluso Confronto, chiusura pulita in 0,7 s, zero errori console).
- **Exe 1.9 in dist-next** (con `SBOBBINA_EXE` puntato a `dist-next`): `test_exe_workspace.py`, `test_exe_v12.py`, `test_exe_organization.py`, `test_exe_diarization.py`, `test_exe_comparison_auto.py`, `test_exe_unclear.py` → OK (questi ultimi due rieseguiti anche sull’ultima build).

### 17.3 Pacchetto 1.9.0 e stato

- Build PyInstaller riuscita e **scambio in `dist` completato** (dopo che l’utente ha chiuso la 1.8): **1 161,1 MB**, **584 file**, **40 screenshot**. `Sbobina.exe` **15 138 789 byte**, FileVersion **1.9.0.0**, SHA-256 `32CE5EA84E665EFE3EF446D6612D081AB54AA4ED9A18D92D2237E4B8DBCBAFD1`.
- Dopo lo scambio: `dist` contiene la 1.9.0 (584 file, 40 screenshot); il vecchio `dist` è in `dist-old-v19` finché non finiscono i controlli, poi viene rimosso. La finestra reale 1.9 è stata verificata con `ui_exe_workspace_flow.cjs` (5 schede, comparsa di Confronto con PDF allegato, export e riascolto funzionanti, chiusura pulita).


## 18. Versione 1.9.1 — trascinamento delle sbobine nei gruppi

- **UI Libreria**: quando esiste almeno un gruppo compare la barra `#libDropGroups` «Trascina una sbobina su un gruppo» con un bersaglio `.lib-drop-target` colorato per ciascun gruppo. Le `.lib-card` sono `draggable="true"`: al passaggio sul bersaglio si accende l'outline tratteggiato; al rilascio la sessione riceve il gruppo in `group_ids` (via PATCH), il conteggio si aggiorna e compare il toast. Un drop ripetuto non duplica. Un clic sul bersaglio imposta il filtro Gruppo; il modal `Organizza sbobina` resta il fallback accessibile/touch.
- **Test**: `ui_library_drag_flow.cjs` → OK (2 card trascinate sullo stesso gruppo, conteggio 2, filtro dal bersaglio, persistenza, drop ripetuto senza duplicati, zero errori console). Lo screenshot è `37-trascina-su-gruppo.png`.
- **Build 1.9.1** in `dist-next` (poi scambiata in `dist`): **1 161,2 MB**, **585 file**, **41 screenshot**. `Sbobina.exe` **15 138 789 byte**, FileVersion **1.9.1.0**, SHA-256 `7E97E28B337C437458D0A8290BD549C239DE0AA490C4FA63CA41B15A9C46242B`.
- **Verifica pacchetto**: dopo lo scambio, sette test exe (workspace, CLI, organizzazione, confronto automatico, tasto «?», domande suggerite, diarizzazione con 3 voci in 48,1 s) e `ui_exe_workspace_flow.cjs` sulla finestra reale → OK (chiusura pulita, zero errori console, 5 schede incl. Confronto).


## 19. Versione 1.10.0 — Piano di ripasso

- **Modulo** `app/study.py`: `StudyStore` in `study_plan.json` (data esame, `done` per id attività); `build_plan` deterministico. Con ≥14 giorni 3 giri (Primo ripasso, Ripasso attivo, Ripasso finale), 5–13 due giri, <5 uno; le attività sono dilazionate sull’arco tra oggi e l’esame (in ritardo se scadute). Ogni attività: id stabile, sessione, titolo, istruzione, scadenza, minuti stimati, punti «?» aperti.
- **API**: `GET /api/study/plan`, `PUT /api/study/exam-date` (data non valida/passata → 400; cambiando data le spunte si azzerano; null cancella), `POST /api/study/done`. **UI**: nuova voce sidebar **Piano di ripasso** (`#/study`), data esame con minimo oggi, riepilogo giorni/progresso, attività raggruppate per giorno, cerchio fatto/da fare, link alla sbobina, conferma per rimuovere la data. Screenshot: `38-piano-di-ripasso.png`.
- **Test**: `test_study_api.py` → OK (20 giorni: 9 attività su 3 sbobine; 5 giorni: 6; 1 giorno: 3; validazioni; cambio data; reset; elimina; `build_plan` deterministico). `ui_study_flow.cjs` → OK (pagina senza data, 9 attività, 0/9, spunta → 1/9, reload, cambio a 5 giorni → 6 e azzeramento, toggle, rimozione data, zero errori).
- **Exe 1.10.0** (dopo lo scambio in `dist`): tutti i test exe passano — workspace, v1.2 CLI, organizzazione, confronto automatico, tasto «?», domande suggerite, **Piano di ripasso** (`test_exe_study.py`: 6 attività, done 1/6, pagina con «Piano di ripasso»), diarizzazione (3 voci in 51,2 s) — più `ui_exe_workspace_flow.cjs` sulla finestra reale (chiusura pulita 0,7 s, zero errori).
- **Pacchetto**: `dist` contiene la 1.10.0: **1 161,5 MB**, **586 file**, **42 screenshot**. `Sbobina.exe` **15 145 450 byte**, FileVersion **1.10.0.0**, SHA-256 `6DC90240B6E345B5D8AA10C78F3493F8005F43BA8110D49AC9E034D637FF00C7`. Dopo i test la finestra di prova è chiusa e i file temporanei sono rimossi.


## 20. Versione 1.11.0 — Esercizi generati e linguaggio obiettivo/scadenza

- **Piano di ripasso**: la formulazione visibile non parla più solo di esame — «Data obiettivo (esame, presentazione, colloquio, consegna di lavoro…)», «Obiettivo», «Quando è la scadenza?». I nomi interni dei campi (`exam_date`) restano invariati.
- **Esercizi**: `app/exercises.py` genera fino a 6 esercizi deterministici dal contenuto (nessun AI): cloze con numero o parola della lezione e 3 distrattori, opzioni mescolate, una domanda aperta con risposta di riferimento quando c’è spazio. `GET /api/sessions/{sid}/exercises?limit=1..12`. Pannello nella vista sessione (dopo Domande suggerite): clic su un’opzione → «Non è questa: riprova» oppure «Esatto!» con la frase della lezione. Screenshot: `39-esercizi.png`.
- **Test**: `test_exercises_api.py` → OK (5 cloze coerenti, opzioni uniche, indice/correct, spiegazioni, determinismo, limiti, 404); `ui_exercises_flow.cjs` → OK (pannello, errore, correzione, feedback, reload, zero errori). `test_exe_exercises.py` → OK nel bundle.
- **Pacchetto 1.11.0**: `dist` aggiornata dopo lo scambio; **1 161,9 MB**, **588 file**, **43 screenshot**. `Sbobina.exe` **15 152 690 byte**, FileVersion **1.11.0.0**, SHA-256 `0EE669FC930DFB899C69CBDC3365AE191D4662B692BF216DA828720B43B35C58`. Nove test exe (workspace, CLI, organizzazione, confronto, ?, suggerimenti, piano, esercizi, diarizzazione con 3 voci in 45,4 s) e `ui_exe_workspace_flow.cjs` → OK. Temporanei rimossi, nessun processo.


## 21. Versione 1.12.0 — Auto-spiegazione

- **UI**: riquadro `#recall` «Auto-spiegazione» **prima dei Punti chiave** nella vista della sbobina: «Senza rileggere, spiega in tre parole quello che hai capito di questa lezione. Poi confronta con i Punti chiave». Textarea (max 2000 caratteri) con conteggio parole in tempo reale, «Salva e confronta con i Punti chiave» (poi «Aggiorna e confronta»), «Cancella». Dopo il salvataggio riporta ai Punti chiave; non blocca la lettura. Resta dopo il reload.
- **Dati/API**: `session.self_explanation = {text, word_count, created_at, updated_at}`; `GET/PUT/DELETE /api/sessions/{sid}/self-explanation` in `app/study.py`/`server.py`. Validazioni: testo non vuoto e ≤2000; aggiornamento conserva `created_at`. Screenshot: `40-auto-spiegazione.png`.
- **Test**: `test_self_explanation_api.py` → OK (iniziale null, salva 5 parole, aggiorna 4, crea/aggiorna timestamp, errori 400, 404, cancella); `ui_self_explanation_flow.cjs` → OK (ordine prima dei Punti chiave, 0 parole → 7, salva, reload, aggiorna, cancella, zero errori); `test_exe_self_explanation.py` → OK nel bundle.
- **Pacchetto 1.12.0**: `dist` aggiornata; **1 162,2 MB**, **589 file**, **44 screenshot**. `Sbobina.exe` **15 153 970 byte**, FileVersion **1.12.0.0**, SHA-256 `D65117870C6B96509102D2256272E60783407E24816F2E2274263935AC9F8BCC`. Dieci test exe (inclusi studio, esercizi, auto-spiegazione, diarizzazione con 3 voci in 47,1 s) e `ui_exe_workspace_flow.cjs` → OK. Temporanei rimossi, nessun processo.


## 22. Versione 1.13.0 — Schema vivo durante la lezione

- **Nuovo modulo** `app/live_schema.py`: da tutti i segmenti live più l’anteprima `interim` ricava **Titoli e passaggi** (frasi spia «Oggi parliamo di…», «Parliamo di…», «Primo punto:…», «Passiamo a…») e **Definizioni** («X è…», «significa…», «consiste in…», «si riferisce a…»), con timestamp. Deduplica, limita a 10+10 e non usa AI.
- **UI**: nuovo pannello `#liveSchemaCard` / «Schema vivo» sopra la trascrizione nella vista Dal vivo; si aggiorna durante la registrazione con polling leggero a `/api/live/{id}/schema` (solo quando cambiano segmenti/interim). Titoli come chip con minuto, definizioni con termine e spiegazione. La bozza non sostituisce lo schema a frecce salvato. Screenshot: `41-schema-vivo.png`.
- **Test**: `test_live_schema.py` → OK (vuoto, titolo/definizioni, crescita, interim, deduplica, «Questa è…» scartata, endpoint, 404); `ui_live_flow.cjs` aggiornato → OK (pannello Schema vivo, «Come funziona la memoria» durante il live, tutto il flusso live/pausa a 1×, zero errori); `test_exe_live_schema.py` → OK (live simulato dentro Sbobina.exe, topic restituito via endpoint).
- **Pacchetto 1.13.0**: `dist` aggiornata; **1 162,5 MB**, **590 file**, **45 screenshot**. `Sbobina.exe` **15 159 259 byte**, FileVersion **1.13.0.0**, SHA-256 `278438EC2A9262E12E0D0AA40A49DFEE16ABEE8624D39068E4C9CCAD0754B2AA`. Undici test exe (incluso Schema vivo, diarizzazione con 3 voci in 45,8 s) e `ui_exe_workspace_flow.cjs` sulla finestra reale → OK. Temporanei rimossi, nessun processo.


## 23. Versione 1.14.0 — Domande curate e contenuti delle 4 lezioni reali

- **Domande curate**: nuovo campo opzionale `session.study_questions`; `suggestions.curated_questions()` le mette in testa a Domande suggerite (badge «domande curate + spunti locali»), con minuto, citazione del segmento e «Aggiungi a ?», poi completa con le euristiche. Segmenti non validi scartati, duplicati ignorati, limite rispettato; senza il campo il comportamento resta quello di prima. API invariata: `GET /api/sessions/{id}/suggestions`.
- **4 lezioni reali aggiornate** (con backup in `data-backup/sessions-pre-metadata`, app chiusa): Lezione di esempio B (materia Cardiologia, 10 tag, 5 domande, auto-spiegazione 46 parole); Lezione di esempio C (Ostetricia e neonatologia, 11 tag, 5 domande, 59 parole); Lezione di esempio D (Neonatologia, 10 tag, 5 domande, 60 parole); Lezione di esempio A (Pediatria, 11 tag, 5 domande, 58 parole). Transcript e Punti da chiarire esistenti non toccati. Script: `scripts/apply_four_lessons_metadata.py`.
- **Test**: `test_curated_questions.py` → OK (precedenza, quote/minuto/segmento, duplicato, segmento invalido, limite, API); `ui_curated_questions_flow.cjs` → OK (badge, prime due curate, minuto, Aggiungi a ?, zero errori); `test_exe_suggestions.py` aggiornato con una domanda curata → OK. Tutti gli 11 test exe 1.14.0 e `ui_exe_workspace_flow.cjs` sulla finestra reale → OK. Screenshot: `42-domande-curate.png`.
- **Pacchetto 1.14.0**: `dist` aggiornata; **1 162,9 MB**, **591 file**, **46 screenshot**. `Sbobina.exe` **15 160 521 byte**, FileVersion **1.14.0.0**, SHA-256 `0D95FA791779BC7BD33CF90D0250E3E6873DA7F45E455902839FC35BD24CF77B`. Temporanei rimossi, nessun processo.
- **Analisi online**: aggiunta la sezione 7 — un LLM esterno via API può generare tag, domande curate (`study_questions`) e auto-spiegazione; costi a token, privacy/consenso, verifica dei segmenti; resta futuro, non implementato. Il task online è aggiornato di conseguenza.


## 24. Versione 1.15.0 — QA tema chiaro/scuro e studio UI/UX

- **Tema**: aggiunti token semantici `--tint-*` (blu domande, giallo punti da chiarire, verde ripasso, caldo esercizi, verde OK, rosso errore) e `--cmp-*` per entrambi i temi. Sostituiti i colori chiari fissi in Domande suggerite, Punti da chiarire, Esercizi, Auto-spiegazione, Schema vivo, Studio, chip interlocutore, stato ascoltato, callout guida e card confronto. Contrasti chiave: chiaro 5,51–15,72:1, scuro 5,47–15,72:1; tutti i testi principali ≥4,5:1 (WCAG AA). Corretto anche il feedback errore degli esercizi (ora rosso token, non verde).
- **UI**: i prompt cloze sono accorciati a ~28 parole attorno alla lacuna (misurato max 30; prima potevano superare 100 parole e riempire mezza schermata). `#recallText` cresce con il testo (max 240px).  
- **Audit visivo**: `ui_theme_audit.cjs` su lezione reale (Lezione di esempio C, 45:15) in chiaro e scuro: nessun errore console; screenshot `43-tema-scuro-domande.png`, `44-tema-chiaro-domande.png`, `45-tema-scuro-ripasso.png`, `46-tema-scuro-esercizi.png`, `47-tema-scuro-punti.png`, `48-tema-chiaro-ripasso.png`, `49-tema-scuro-libreria.png`, `50-tema-scuro-studio.png`. `test_theme_contrast.py` → OK.
- **Studio UI/UX**: [UIUX_STUDIO.md](UIUX_STUDIO.md). Misura: pagina sessione 37.817 px ≈ 38 schermate; Trascrizione a 3.556 px; i blocchi studio occupano 2.535 px. Proposta non implementata: scheda **Studio** con sotto-schede **Ripasso / Domande / Esercizi**, lasciando Sbobina alla trascrizione, con URL condivisibili, contatori, tastiera, mobile e criteri di accettazione.
- **Test**: `test_exercises_api.py` aggiornato (prompt lungo ≤31 parole) → OK; tutti gli 11 test exe 1.15.0 e `ui_exe_workspace_flow.cjs` sulla finestra reale → OK. `test_curated_questions.py` e il flusso live restano verdi dopo le modifiche UI/CSS.
- **Pacchetto 1.15.0**: `dist` aggiornata; **1 165,7 MB**, **600 file**, **54 screenshot**. `Sbobina.exe` **15 161 548 byte**, FileVersion **1.15.0.0**, SHA-256 `FA8DAF07384E11D9A83F01A6FEB07764E5EE24AAE30F77B713EE4068A2381D6F`. Temporanei rimossi, nessun processo.


## 25. Versione 1.16.0 — Trascrizione separata e scheda Studio

- **Nuova architettura**: la scheda **Trascrizione** (`#/session/{id}`) contiene solo player, toolbar (ricerca, modifica, diarizzazione) e trascrizione con «?». I pannelli di studio sono nella nuova scheda di primo livello **Studio** (`#/session/{id}/studio`), con sotto-schede **Ripasso** (Auto-spiegazione + Punti chiave), **Domande** (Punti da chiarire + Domande suggerite), **Esercizi**. Nel tab bar di sessione: Trascrizione, Studio, Documento, PDF, Schema, Confronto (quando presente).
- **Dettagli**: contatori nelle sotto-schede; stati vuoti dedicati; route deep-link (`/studio`, `/studio/ripasso`, `/studio/domande`, `/studio/esercizi`) e reload che mantiene la scheda; link di navigazione con `aria-current`; swipe orizzontale su mobile. La posizione audio veniva persa cambiando rotta: ora è memorizzata e ripristinata (verificato nel test `ui_session_tabs_flow.cjs`). Dopo il «?» nella Trascrizione il toast offre «Apri» verso Studio → Domande.
- **Misure UI**: Trascrizione ora a **594 px** dall’inizio (prima 3.556) e nessun blocco di studio prima del testo; l’altezza totale resta 34.855 px per la lezione da 401 segmenti (annoto per un futuro indice/virtualizzazione). Aggiornato `docs/UIUX_STUDIO.md` da proposta a implementato.
- **Test UI aggiornati**: `ui_session_tabs_flow.cjs` → OK (Trascrizione senza pannelli, Studio Ripasso/Domande/Esercizi, deep link, reload, continuità audio); passano anche `ui_unclear_flow.cjs`, `ui_curated_questions_flow.cjs`, `ui_exercises_flow.cjs`, `ui_self_explanation_flow.cjs`, `ui_suggestions_flow.cjs`, `ui_org_insights_flow.cjs`, `ui_workspace_flow.cjs`, `ui_comparison_flow.cjs` e `ui_theme_audit.cjs` (Trascrizione, Studio e tema scuro/chiaro, max 30 parole nei prompt). `test_theme_contrast.py`, `test_curated_questions.py`, `test_exercises_api.py` OK.
- **Exe 1.16.0**: tutti gli 11 test exe (incluso `test_exe_diarization.py`, 3 voci in 47,8 s) e `ui_exe_workspace_flow.cjs` sulla finestra reale (ora usa Studio per i Punti chiave e Trascrizione per il testo) → OK.
- **Pacchetto 1.16.0**: `dist` aggiornata; **1 166,1 MB**, **602 file**, **56 screenshot**. `Sbobina.exe` **15 161 548 byte**, FileVersion **1.16.0.0**, SHA-256 `236F64EC41516A0D57BF1754CE616469B9751062B3750AE6E0830CF8264D115D`. Temporanei rimossi, nessun processo.


## 26. Versione 1.17.0 — Chat locale con fonti ed Esame simulato

- **Chat ed esami**: nuova voce sidebar `Chat ed esami` con due schede (`#/ask`, `#/exam`). **Chiedi** cerca per parole/frasi nelle trascrizioni (tutte o una sola, limite 5, fino a 10) e restituisce i passaggi con titolo, minuto e link alla sbobina; se non trova dice «Non ho trovato». Nessun modello generativo: `app/chat.py`, `POST /api/chat`.
- **Esame simulato** (`app/exam.py`, `POST /api/exam/generate`): scegli tutte le sbobine o una sola, 5/10/15 domande; genera un misto di cloze a scelta multipla e domande aperte (curate prima, poi suggerite), ruotando tra le sbobine. Dopo **Consegna** punteggio automatico delle chiuse, soluzione/spiegazione e passaggio di riferimento per le aperte; **Nuova simulazione** riparte. Le domande aperte non hanno voto automatico.
- **Tema**: le nuove pagine usano gli stessi token adattivi; verificate in scuro (`ui_chat_exam_flow.cjs`, screenshot `55-chat-tema-scuro.png`, `56-esame-tema-scuro.png`) oltre a `53-chat-fonti.png`, `54-esame-simulato.png`.
- **Test**: `test_chat_exam_api.py` → OK (ricerca, case-insensitive, filtro, vuoto, limite, rotazione fra sessioni, misto, validazioni, determinismo); `ui_chat_exam_flow.cjs` → OK (chat con fonti + filtro + nessun risultato, cronologia, esame 3 chiuse + 2 aperte, consegna, spiegazioni, riferimenti, reset, tema scuro, zero errori); `test_exe_chat_exam.py` → OK nel bundle. Tutti i **12 test exe 1.17.0** e `ui_exe_workspace_flow.cjs` sulla finestra reale → OK.
- **Pacchetto 1.17.0**: `dist` aggiornata; **1 166,7 MB**, **606 file**, **60 screenshot**. `Sbobina.exe` **15 172 159 byte**, FileVersion **1.17.0.0**, SHA-256 `E626E2855322D10A660A3FD96443D1DA57DAF91ADD440220516FEE2E303BCAAC`. Temporanei rimossi, nessun processo.


## 27. Versione 1.18.0 — Pacchetto di studio condiviso offline

- **Condividere**: nuovo pulsante **Condividi pacchetto** nella sessione (accanto a Esporta/Scarica audio) → `GET /api/sessions/{id}/share` restituisce uno ZIP con `manifest.json`, `session.json` (campi consentiti), `audio.wav`, `notes.json`, `schema.json`, `pdf_notes.json`, `source.pdf` se presenti e `LEGGIMI.txt`. Nessun server: è un file da passare via USB/cloud/chat.
- **Importare**: **Libreria → Importa pacchetto condiviso** (`POST /api/share/import`) crea una **nuova** sessione con ID nuovo, etichetta «Sbobina condivisa», sorgente `shared`, `shared_from` e gli stessi dati di studio (trascrizione, materia, tag, Punti da chiarire, Domande curate, Auto-spiegazione, note, schema, PDF, audio). Nessuna sovrascrittura; reimportare lo stesso ZIP crea un altro ID. Toast con «Apri».
- **Sicurezza**: formato/versione/manifest controllati; audio e trascrizione obbligatori; limite 750 MB; si estraggono solo voci note dentro la nuova cartella sessione (voci come `../evil.txt` ignorate). Lo schema viene validato. Il confronto con la dispensa non è incluso nel pacchetto.
- **Test**: `test_share_pack_api.py` → OK (export, contenuti, import, note/schema/PDF/audio, nessuna sovrascrittura, secondo import, ZIP non valido, senza audio, manifest errato, senza trascrizione, voce pericolosa); `ui_share_pack_flow.cjs` → OK (pulsante/download, import dalla Libreria, toast Apri, nuova sessione condivisa, audio e note); `test_exe_share_pack.py` → OK nel bundle. Screenshot: `57-pacchetto-importato.png`, `58-sbobina-condivisa.png`.
- **Pacchetto 1.18.0**: tutti i **13 test exe** e `ui_exe_workspace_flow.cjs` sulla finestra reale → OK; `dist` aggiornata, **1 167,0 MB**, **608 file**, **62 screenshot**. `Sbobina.exe` **15 179 101 byte**, FileVersion **1.18.0.0**, SHA-256 `21A5F18D30E1DB123BB579161447C5F97EDE8F9D45FD316F0505DFFF479328B9`. Temporanei rimossi, nessun processo.


## 28. Versione 1.19.0 — appartenenza ai gruppi più esplicita e README anonimizzato

- **UI Libreria:** ogni card di un gruppo mostra sotto il titolo **«Fa parte del gruppo»** con nome, icona, colore del gruppo e conteggio (es. «Gruppo Esempio · 2 sbobine»), separato dai tag. Con più gruppi compare «Fa parte di N gruppi» e l’elenco; il blocco resta visibile con filtri, ricerca e raggruppamenti. Nella vista **Raggruppa per gruppo** l’intestazione aggiunge «Gruppo» e il conteggio esteso «N sbobine»; anche i gruppi per materia mostrano «N sbobine».
- **README:** eliminati dai testi i nomi e i titoli delle lezioni fornite dall’utente, le date riconducibili e i percorsi che li contenevano; le sezioni ora parlano di «lezioni di esempio» e «dispensa di esempio». Restano invariati i collegamenti generici a funzioni e documentazione. I nomi sono ancora presenti in altri documenti e screenshot del repository: va fatta una pulizia separata se richiesta.
- **Test:** `ui_library_drag_flow.cjs` → OK (dopo il primo drop solo la card aggiunta dichiara «Fa parte del gruppo · 1 sbobina»; dopo il secondo entrambe dicono «2 sbobine»; filtro, reload, drop ripetuto e zero errori). `ui_organization_flow.cjs` → OK. `ui_org_insights_flow.cjs` → OK. Screenshot aggiornato `37-trascina-su-gruppo.png` e altri screenshot dei flussi di organizzazione.
- **Pacchetto 1.19.0 in dist:** tutti i **13 test exe** eseguiti con `SBOBBINA_EXE` verso `dist-next\Sbobina\Sbobina.exe` → OK. `Sbobina.exe` **15 179 101 byte**, FileVersion **1.19.0.0**, SHA-256 `BAB36EAAE5D7164501D82B57CC2707831A538D66CBDC6C772DBEFAD7DE7028EF`, **608 file**, **1 167,1 MB**, **62 screenshot**. Scambio in `dist` completato dopo la chiusura dell’app 1.18 in uso; `ui_exe_workspace_flow.cjs` sulla finestra reale 1.19.0 → OK.


## 29. Versione 1.20.0 — rumore sempre, caricamento in sequenza, Prepara tutto, repository anonimizzato

- **Audio:** tutti i profili attivi (Leggero, Bilanciato, Forte) fanno denoise; il gate non viene più saltato se l’SNR è basso. Predefinito per i nuovi file: **Bilanciato**. Sui 4 nuovi file, campioni di 90 s: SNR +5,1/+7,8/+10,1/+9,4 dB con Bilanciato, +7,6/+11,0/+14,3/+13,0 dB con Forte; con il vecchio Leggero il rumore restava. Test `test_audio_enhance.py` e `ui_audio_enhance_flow.cjs` aggiornati e verdi.
- **Più file in sequenza:** da Nuova sbobina si possono scegliere o trascinare più file. Compare «Sequenza: file X di N · Y in coda», al termine di ognuno parte il successivo, a fine sequenza si apre la Libreria con un riepilogo; il PDF facoltativo vale solo per un caricamento singolo. `ui_batch_flow.cjs` → OK con 3 file (vista 1→2→3, 3 sessioni, audio Bilanciato).
- **Prepara tutto:** pulsante nella scheda Studio e `POST /api/sessions/{id}/prepare`: tag suggeriti se mancanti (non sovrascrive), confronto automatico solo se c’è PDF e non esiste già, conteggi di Punti chiave/domande/esercizi. `test_prepare_api.py` → OK (tag, nessuna sovrascrittura, PDF/confronto); `ui_prepare_all_flow.cjs` → OK. Tutto locale, nessun modello AI.
- **Anonimizzazione:** dal README rimossi nomi, titoli, date e percorsi delle lezioni private. Dal repository pubblico sono stati tolti (restano in locale) appunti, screenshot, esempi e script/test derivati dalle registrazioni; i file di testo rimasti sono stati ripuliti con etichette «Lezione di esempio A–D» / «Docente A–C». Verifica: nessun nome o percorso privato nei file tracciati. Screenshot e appunti non sono più linkati dal README.
- **Altro agente:** aggiunto `AGENTS.md` con comandi CLI/API, flusso completo, regole di sicurezza, mappa dei moduli e verifiche, indipendente da questo assistente. Link dal README.
- **Pacchetto 1.20.0:** `dist` aggiornata; `Sbobina.exe` **15 184 897 byte**, FileVersion **1.20.0.0**, SHA-256 `93A6D6988E7AC672D2D55BC14C63DCA711B3B92A558931DB7205A880DD76D397`, **515 file** (senza screenshot/appunti privati), **1 118,9 MB**. Tutti i **13 test exe** eseguiti con `SBOBBINA_EXE` verso `dist-next` → OK; `ui_exe_workspace_flow.cjs` sulla finestra reale 1.21.0 → OK. Le **4 nuove lezioni** fornite il 19 dicembre sono state trascritte in sequenza da sorgente con Small + Bilanciato (595, 259, 664 e 367 frasi; 5 022, 3 328, 8 420 e 3 621 parole), poi copiate da `data-dev` nella libreria reale e sottoposte a `prepare`: materia, 6 tag scelti, Punti chiave 5, domande suggerite 5/5/5/4, esercizi 6. Nessuna aveva un PDF: confronto `no_pdf`. Tutte registrano `audio_enhance.mode=balanced` e `denoise=true`. La vecchia cartella orfana del caricamento interrotto è rimasta fuori dalla libreria visibile.


## 30. Versione 1.21.0 — cancellare vecchi tratti e scritte, gomma, AI dalla UI

- **Gomma nel Documento:** in modalità Penna c’è **Gomma** (`#docPenEraser`). Passando su un tratto si cancella il tratto colpito (tutto, non un pezzo), anche dopo reload e anche se non è l’ultimo. Restano «Annulla tratto» (ultimo) e «Pulisci penna» (tutti). Il testo non viene toccato.
- **Scritte nel Documento:** nuovo pulsante **Elimina selezione** (`#btnDocDeleteSelection`) accanto a «Pulisci»: cancella il testo o l’immagine selezionati. Se non c’è selezione mostra un messaggio. «Pulisci» rimane la rimozione della formattazione.
- **PDF:** aggiunta **Gomma** (`[data-pdf-tool="eraser"]`) che cancella i tratti sfiorati (penna/evidenziatore) senza toccare le note. La **×** di una nota di testo la elimina singolarmente; «Pulisci pagina» rimuove tratti e note della pagina.
- **AI dalla UI chiarita:** «Prepara tutto» è locale e non chiama un LLM; ora una nota visibile nella scheda Studio lo dice e indica **Esporta → Contesto per AI**. Non esiste un’integrazione/provider/chiave configurata e non è stato aggiunto un pulsante AI automatico: il contesto va portato a un assistente esterno. Documentato in README e verificato con `ui_prepare_all_flow.cjs`.
- **Test:** `ui_workspace_flow.cjs` esteso → OK (gomma su vecchio tratto Documento e PDF, Elimina selezione, × nota, il resto resta, nessun errore console); `ui_prepare_all_flow.cjs` → OK con nota locale/AI; tutti i **14 test exe** sulla build 1.21.0 → OK; `ui_exe_workspace_flow.cjs` sulla finestra reale 1.21.0 → OK.
- **Pacchetto 1.21.0:** `Sbobina.exe` **15 184 897 byte**, FileVersion **1.21.0.0**, SHA-256 `FB617259D432AB48A27672A9C1F222D97A04AEFD91EA34206D6A02BC16D7FBC1`, **515 file**, **1 118,9 MB**, in `dist`.
