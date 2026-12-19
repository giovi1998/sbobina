# AGENTS.md — operare su Sbobina senza un assistente dedicato

Questo file descrive come un altro agente (o una persona) può usare e sviluppare Sbobina senza dipendere da questa conversazione. Sbobina è un'app **locale Windows**: non serve alcun servizio AI per trascrivere, studiare, confrontare o creare il pacchetto. L'AI esterna è solo un uso facoltativo del **Contesto per AI** esportato.

## Regole di sicurezza

1. **Non pubblicare dati reali.** Utilizza `SBOBBINATRICE_DATA` puntando a `data-test/<nome>` per le prove; non committare `data-backup/`, `data-test/`, `data-dev/`, `models/`, `dist/`, `*.log`, `docs/appunti/`, `docs/screenshots/`, `docs/confronti/` o file derivati da registrazioni private. Sono nel `.gitignore` intenzionalmente.
2. **Non modificare la libreria reale** (`%LOCALAPPDATA%\Sbobbinatrice`) durante test o prove. Per lavori su dati reali: backup prima, app chiusa, una copia in `data-backup/` e comandi espliciti.
3. **Nessuna dipendenza obbligatoria da un LLM.** Trascrizione, Punti chiave, domande suggerite, esercizi, confronto automatico e `Prepara tutto` sono locali. Non inviare audio/trascrizioni a servizi esterni senza consenso esplicito.
4. **Segreti e contenuti nei log:** non loggare testo, titoli, email, audio o token. I test usano audio sintetico in `testdata/`.

## Avvio locale (sviluppo)

Windows, PowerShell, Python 3.12+. Se `.venv` non c'è, creala e installa i requisiti come in README → Sviluppo. Serve FFmpeg/PyAV e i modelli in `models/` (esclusi dal repo; vedi README).

```powershell
.\.venv\Scripts\python.exe -m app.main                 # finestra app + server locale
.\.venv\Scripts\python.exe -m app.main --no-window --port 8765   # solo server
.\.venv\Scripts\python.exe -m app.cli list --json      # libreria
```

Dati: `%LOCALAPPDATA%\Sbobbinatrice\sessions\<id>\` (`audio.wav`, `session.json`, `notes.json`, `schema.json`…). Override: `$env:SBOBBINATRICE_DATA='C:\...\data-test\x'` (test) e `$env:SBOBBINATRICE_MODELS='...\models'` per i modelli in sviluppo. Il pacchetto installato è `dist\Sbobina\Sbobina.exe` (build doc in README).

## Flusso operativo completo

### 1. Una o più trascrizioni

Dall'interfaccia: **Nuova sbobina** accetta anche più file (selettore o trascinamento); la coda li trascrive uno alla volta e mostra «Sequenza: file X di N». Finita la sequenza apre la Libreria con le nuove sbobine. L'audio migliorato predefinito è **Bilanciato** (denoise attivo); puoi scegliere `Leggero`/`Forte`/`Spento` in Impostazioni.

Da terminale, per un file alla volta (CLI locale, salva nella libreria reale):

```powershell
.\.venv\Scripts\python.exe -m app.cli transcribe "C:\...\lezione.mp4" `
  --model small --enhance balanced --title "Titolo" --out ".\data-test\esito.json"
```

Per una sequenza automatizzata, esegui il comando per ogni file in un ciclo PowerShell; non lanciare due trascrizioni contemporaneamente nella stessa libreria. Annota i `session_id` restituiti. Con il pacchetto: `Sbobina.exe cli transcribe ... --out esito.json` (l'exe a finestra non ha console: usa sempre `--out`).

### 2. Leggere il contesto per proporre contenuti di studio

```powershell
.\.venv\Scripts\python.exe -m app.cli context <session-id> --format json --out contesto.json
# oppure Markdown: --format md
```

Il contesto contiene titolo, materia, tag, Punti chiave, trascrizione con tempi, documento, PDF e metadati. Un agente può leggere quel file e proporre:

- `subject` e `tags` (lista di stringhe, ≤20 tag, ≤32 caratteri ciascuno);
- `study_questions` (JSON nella sessione: `{text, seg, kind_label, quote}` con `seg` indice valido della trascrizione);
- un'`self_explanation` breve via API.

Per applicare materia/tag: `PATCH /api/sessions/<id>` con `{"subject": "...", "tags": ["..."]}`. La self-explanation si salva con `PUT /api/sessions/<id>/self-explanation` e `{"text":"..."}`. Per le domande curate, oggi il campo `study_questions` si imposta nel `session.json` (app chiusa dopo backup; oppure usa l'API locale interna se aggiunta); verifica che ogni `seg` esista.

### 3. Preparazione locale in un colpo solo

Dalla scheda **Studio** premi **Prepara tutto**, oppure via API:

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8765/api/sessions/<id>/prepare"
```

L'endpoint (`app/prepare.py`): aggiunge **tag suggeriti** solo se la sbobina non ha già tag; crea il **confronto automatico** solo se c'è un PDF e non esiste confronto (non sovrascrive quello manuale); riporta i conteggi di Punti chiave, domande e esercizi. Non chiama un LLM. I tag sono euristici e si possono modificare con «Modifica».

Le altre letture sono già pronte nella scheda Studio e via API:
`/api/sessions/<id>/keypoints`, `/suggestions?limit=1..12`, `/exercises?limit=1..12`, `/context`, `/comparison`; il confronto automatico si genera con `POST /api/sessions/<id>/comparison/generate` (solo con PDF). Chat locale: `POST /api/chat`; esame: `POST /api/exam/generate`.

### 4. Verificare il risultato

```powershell
.\.venv\Scripts\python.exe scripts\test_audio_enhance.py
.\.venv\Scripts\python.exe scripts\test_prepare_api.py
# UI (serve server di test e Chromium con remote debugging; vedi intestazioni script):
node scripts\ui_batch_flow.cjs
node scripts\ui_prepare_all_flow.cjs
.\.venv\Scripts\python.exe scripts\test_exe_workspace.py  # con dist aggiornata
```

Un altro agente può eseguire questi test **senza** questo assistente. Per la suite completa: README → Test automatici e `scripts/`; i test che richiedono dati privati non sono nel repo pubblico. Non modificare `data-backup/`: è il punto di ripristino delle quattro lezioni storiche.

## Mappa rapida

| Cosa | Dove |
|---|---|
| API HTTP | `app/server.py` (`GET /api/health`; server locale) |
| CLI | `app/cli.py` (`list`, `context`, `schema`, `transcribe`) |
| Libreria e formati | `app/store.py`, `app/exports.py`, `app/share.py` |
| Studio locale | `app/insights.py`, `suggestions.py`, `exercises.py`, `study.py`, `tagging.py`, `prepare.py` |
| Confronto PDF | `app/comparison_auto.py`, `comparisons.py` |
| Miglioramento audio | `app/audio.py` (`_ENHANCE_PRESETS`: tutti i profili attivi hanno denoise; default `balanced`) |
| UI | `app/static/app.js`, `app.css`, `index.html` |
| Specifiche online (non implementate) | `specs/online/README.md` e `openapi.yaml` |

## Cosa «non c'è» (importante)

- Non esiste un server online, un account, un upload cloud o un job in background su Internet: quelle sono solo specifiche in `specs/online/`. Sbobina **è** il servizio locale.
- Non esiste un LLM integrato: le funzioni marcate «locali/euristiche» non usano modelli generativi. Un altro agente può usare il contesto esportato per generare contenuti, con consenso e senza pubblicare i dati.
- Il live registra un solo microfono e non ha una coda parallela: la coda multipla è per i file caricati da **Nuova sbobina**.
- Nella copia pubblica del repository non sono inclusi dati personali, audio, dispense, appunti, screenshot delle lezioni reali, modelli o build. I tuoi file locali restano nella cartella dati.
