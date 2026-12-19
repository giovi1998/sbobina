# Sbobina per l'AI — contesto, schemi e CLI

Sbobina prepara un **contesto completo** di ogni lezione per un assistente AI:
trascrizione con tempi, documento modificato dall'utente, testo del PDF e note
prese sul PDF, Punti chiave, materia e tag. Nessun dato lascia il computer
finché sei tu a portare il file a un'AI.

## Dalla finestra

Nel menu **Esporta** di una sbobina ci sono due voci nuove:

- **Schema di studio (MD)** — bozza estrattiva locale: Punti chiave + scaletta con tempi + appunti sul PDF.
  Non richiede un'AI.
- **Contesto per AI (MD)** — file Markdown con le istruzioni per l'AI, i dati della
  lezione, i Punti chiave, la trascrizione, il documento e il PDF (testo e annotazioni).
  È il file da incollare/caricare in un assistente AI per fargli produrre schemi,
  mappe concettuali o domande di autoverifica.

## Da riga di comando (CLI)

Dalla cartella del progetto (con la `.venv`):

```powershell
# elenco delle sbobine (con materia/tag), anche in JSON
.\.venv\Scripts\python.exe -m app.cli list
.\.venv\Scripts\python.exe -m app.cli list --json
.\.venv\Scripts\python.exe -m app.cli list --subject Biologia --tag esame

# contesto per un'AI: l'ultima sbobina o un ID
.\.venv\Scripts\python.exe -m app.cli context --latest --format md --out contesto.md
.\.venv\Scripts\python.exe -m app.cli context 7b2c... --format json --out contesto.json

# bozza di schema di studio in Markdown
.\.venv\Scripts\python.exe -m app.cli schema --latest --out schema.md

# trascrizione da file (stesso motore dell'app) con PDF facoltativo
.\.venv\Scripts\python.exe -m app.cli transcribe lezione.mp4 --pdf slide.pdf `
  --title "Respirazione cellulare" --subject Biologia --tags "esame, capitolo 4" `
  --model small --language it --enhance light --out esito.json --context-out contesto.md
```

Con il pacchetto si può usare anche `Sbobina.exe cli ...` (per esempio
`Sbobina.exe cli context --latest --out contesto.md`). L'exe non ha console:
indica sempre `--out` per il risultato; senza `--out` l'output finisce nel log.

I comandi accettano anche `--latest` o il prefisso univoco dell'ID.
`--enhance` sceglie il miglioramento audio: `off`, `light` (default, solo volume), `balanced` (riduce il rumore), `strong`.
In assenza dell'opzione vale l'impostazione «Migliora l'audio dei file» dell'app.

## API HTTP (server locale su 127.0.0.1)

| Metodo e percorso | Cosa fa |
|---|---|
| `GET /api/sessions` | elenco sbobine; parametri `q`, `subject`, `tag`; restituisce anche `facets` (materie/tag con conteggi) |
| `PATCH /api/sessions/{id}` | aggiorna `title`, `subject`, `tags` (lista o stringa separata da virgole) |
| `GET /api/sessions/{id}/keypoints` | Punti chiave automatici: `index`, `segments`, `start`, `end`, `text`, `score`, `reasons` |
| `POST /api/sessions/{id}/prepare` | Prepara tutto in locale: tag suggeriti se mancanti, confronto automatico se c’è un PDF e manca, conteggi di studio (nessun LLM) |
| `GET /api/sessions/{id}/context` | contesto in JSON; `?format=md` Markdown pronto per l'AI; `?format=outline` bozza di schema |
| `GET /api/sessions/{id}/audio/download` | scarica il WAV della sessione (audio migliorato se `audio_enhance` è attivo, altrimenti l'audio semplice) come allegato |
| `GET /api/sessions/{id}/schema` | schema a frecce della sessione (modello JSON editabile) oppure `{"schema": null}` |
| `GET /api/sessions/{id}/schema.json` | scarica il modello puro `schema.json` (allegato); da qui `scripts/render_schema.py` rigenera lo stesso SVG |
| `PUT /api/sessions/{id}/schema` | salva il modello dello schema (`{"schema": {...}}`); risposta con modello normalizzato |
| `GET /api/sessions/{id}/schema.svg` | SVG dello schema; `GET /api/sessions/{id}/export?fmt=svg` (o `fmt=html`) scarica lo schema o la Sbobina completa (schema + Punti chiave + trascrizione) |
| `GET /api/sessions/{id}/comparison` | dati del confronto audio↔dispensa (aggiunte, differenze, solo dispensa, conferme, elenco file) oppure `{"comparison": null}` |
| `GET /api/sessions/{id}/comparison/file/{chiave}` | scarica un file del confronto (es. `dispensa_annotata`, `bundle_zip`, `report_html`); `?inline=1` per aprirlo nel browser |
| `GET /api/sessions/{id}/diarization` | stato del riconoscimento interlocutori: `available`, `running` (con `progress`), `done` (con `speaker_count`) o `error` |
| `POST /api/sessions/{id}/diarize` | avvia in background il riconoscimento degli interlocutori; le frasi ricevono `speaker` 0,1,… e la sessione `diarization` |
| `POST /api/sessions/{id}/pdf` | allega un PDF (multipart, campo `file`) |
| `POST /api/chat` | ricerca locale nelle trascrizioni con fonti (titolo, minuto); nessun modello AI |
| `POST /api/exam/generate` | simulazione d’esame locale mista (cloze + domande aperte), filtro per sessione |
| `GET /api/sessions/{id}/share` | scarica il pacchetto condiviso ZIP (audio, testo, note, schema, PDF) |
| `POST /api/share/import` | importa un pacchetto condiviso come nuova sessione |
| `POST /api/files/transcribe` | avvia una trascrizione (multipart `file`, facoltativo `pdf`) |

Esempio minimo con PowerShell (server avviato dall'app o con `--no-window`):

```powershell
$base = 'http://127.0.0.1:8765'
$id = (Get-Content .\data\session-id.txt -ErrorAction SilentlyContinue)  # oppure copia l'ID da /api/sessions
Invoke-WebRequest "$base/api/sessions/$id/context?format=md" -OutFile contesto.md
```

## Contenuto del contesto

```json
{
  "app": "Sbobina", "version": "1.20.0",
  "session": {"id": "...", "title": "...", "subject": "...", "tags": ["..."], "duration": 51.46, "language": "it"},
  "instructions": "Sei un assistente di studio. ...",
  "keypoints": [{"index": 3, "segments": [3, 4], "start": 20.7, "end": 26.6, "text": "...", "reasons": ["ricorda"]}],
  "transcript": {"text": "...", "with_timestamps": "...", "segments": [{"index": 0, "start": 0.0, "end": 6.4, "text": "..."}]},
  "document": {"html": "...", "text": "...", "strokes_count": 1},
  "pdf": {"name": "slide.pdf", "page_count": 3, "pages": [{"page": 1, "text": "..."}], "annotations": {"1": ["..."]}}
}
```

Le istruzioni incluse chiedono all'AI: schema ad albero/mappa concettuale, riassunto
per punti, definizioni/formule/date, domande di autoverifica. Puoi modificarle nel
testo che passi all'assistente.

La lingua di lavoro è per ora solo **l'italiano** (`language` = `it`); l'app rifiuta
altre lingue. La scelta del modello per i file ha tre card in Impostazioni:
**Veloce (Base)**, **Bilanciato (Small)**, **Qualità (Medium)**.

## Skill riusabile

Una skill pronta per agenti che leggono file è in
[`docs/skills/sbobina-context/SKILL.md`](skills/sbobina-context/SKILL.md).
Descrive come scegliere una sbobina, esportarne il contesto e produrre uno schema
senza inventare contenuti.

## Punti chiave automatici

Il riconoscimento è **locale ed euristico**: cerca parole spia italiane nelle
frasi (per esempio «ricorda», «importante», «fondamentale», «per l'esame»,
«tenete presente», «soprattutto», «in sintesi», «si definisce», «formula»).
Le frasi sono ricostruite dai timestamp delle parole (non pezzetti di segmento) e
ordinate per forza; i primi 5 diventano i **Punti chiave**. Non è un giudizio
del modello: possono esserci falsi positivi/negativi; il pulsante non sostituisce
la lettura. I Punti chiave compaiono nel riquadro della Trascrizione (clic per
riascoltare la frase), nelle frasi evidenziate e nel documento generato.
