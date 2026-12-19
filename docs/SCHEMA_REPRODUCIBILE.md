# Schema a frecce riproducibile

## In una frase

Lo schema **non è un’immagine disegnata a mano**: è un modello JSON (`schema.json`) e il server lo trasforma in SVG con una funzione deterministica (`app/schemas.py::render_svg`). Lo stesso JSON → lo stesso SVG. Il JSON si può scaricare, correggere, reimportare e riusare.

Questo vale per le quattro lezioni di esempio ([docs/appunti/schemi/](appunti/schemi/index.html)) e per ogni sessione in cui importi un sorgente dalla scheda **Schema**.

## I tre pezzi

1. **Sorgente**: `sessions/<id>/schema.json` (nella cartella della sessione) — per le lezioni di esempio copia in `docs/appunti/schemi/*.json`.
   Contiene:
   - `nodes`: riquadri (posizione, larghezza, titolo, righe, colore, font);
   - `edges`: frecce (punti, etichetta);
   - `texts`: testi liberi;
   - `ops`: ordine di disegno;
   - `title`, `subtitle`, `year`, `w`, `h`, `footer_text`.
2. **Renderer**: `app/schemas.py` — `normalize_model` valida, `render_svg` produce l’SVG. Nessuna rete, nessun modello, nessuna casualità.
3. **Procedura**: `scripts/make_appunti_schemi.py` (generatore iniziale dei quattro schemi), `scripts/seed_schemi_sessioni.py` (li porta nelle sessioni reali), `scripts/render_schema.py` (rigenera uno SVG da un JSON).

## Nell’app (senza comandi)

Scheda **Schema** di una lezione con schema:

- **Scarica sorgente JSON** → salva `schema.json` (il sorgente).
- **Importa JSON** → carica un `schema.json` (anche modificato altrove o preso da un’altra lezione) e il server rigenera subito l’SVG. Sovrascrive lo schema della sessione.
- **Modifica schema** → modifica titoli, righe, etichette; **Salva schema** aggiorna il JSON e rigenera l’SVG.
- **Scarica SVG** / **Sbobina completa (HTML)** → esportano il risultato.

Il file valido deve avere almeno `nodes` in forma di lista. La funzione `normalize_model` rifiuta numeri fuori intervallo, testi troppo lunghi, indici non validi.

## Verifica di riproducibilità già eseguita

Dopo aver allineato i file SVG al renderer della app (stesso testo, stessi nodi, stessa disposizione), il SHA-256 calcolato dal JSON con `render_schema.py` coincide con il file `.svg` salvato:

| Schema | JSON (sha256, primo 16) | SVG (sha256, primo 16) |
|---|---|---|
| Lezione di esempio A | `87991a99f0e84f93` | `2ff4e45b19ee62c4` |
| Lezione di esempio B | `2ab0c89aa207b288` | `f147fa10aa70a20f` |
| Lezione di esempio C | `cb6cfbaa0110c354` | `92173ecef3283491` |
| Lezione di esempio D | `952d022b980c761a` | `316bb1f2e3537c8f` |

Rigenerare per esempio il quarto:

```powershell
.\.venv\Scripts\python.exe scripts\render_schema.py `
  docs\appunti\schemi\04_esempio_d.json `
  docs\appunti\schemi\04_esempio_d.svg
```

## Ricreare uno schema da zero con DeepSeek Harness / API

L’app resta **locale e offline**: non salva chiavi API e non chiama DeepSeek da sola. La generazione si fa una volta con l’Harness (o con le API DeepSeek, modello testuale compatibile OpenAI) e il **risultato** viene salvato in JSON: da lì la riproduzione è deterministica e verificabile.

1. Esporta la trascrizione (`Esporta → Markdown`) o usa `context?format=md`.
2. Passa all’assistente (DeepSeek Harness / API) il testo e questo prompt:

```text
Sei un assistente didattico italiano. Dal testo della lezione produci UN SOLO oggetto JSON valido,
senza markdown e senza commenti, per uno schema a frecce (mappa concettuale).

Schema del JSON:
{
  "title": "titolo breve",
  "subtitle": "docente · tipo di lezione",
  "year": "data di esempio",
  "w": 1560, "h": 1100,
  "nodes": [
    {"x": 40, "y": 110, "w": 480, "h": 150, "title": "Titolo",
     "lines": ["riga uno", "riga due"], "kind": "plain|accent|warm|green|blue|grey|dark",
     "title_size": 16, "body_size": 13.5, "center": false, "title_serif": false}
  ],
  "edges": [
    {"points": [[x1,y1],[x2,y2]], "color": "#8d7a5b", "width": 3,
     "dashed": false, "label": "", "label_pos": null, "label_color": null}
  ],
  "texts": [
    {"x": 40, "y": 40, "value": "testo", "size": 14, "color": "#6f6555",
     "weight": "400", "anchor": "start", "italic": false, "family": "'Segoe UI', Arial, sans-serif"}
  ],
  "ops": [["node",0],["edge",0]],
  "footer_text": "Fonte: trascrizione automatica · verifica i dettagli"
}

Regole:
- massimo 25 nodi, massimo 30 frecce; posizioni dentro la pagina (0..w, 0..h);
- i riquadri non devono sovrapporsi; frecce brevi, etichette solo se utili;
- contenuti fedeli alla lezione, niente invenzioni; errori di trascrizione: segnala "da verificare";
- il layout deve stare in 1560 × ~1100 (o 1560 × 1300 se serve); font 12–16, titoli 14–25;
- i nodi sono l'ordine di "ops" per disegnare archi e testi; restituisci l'oggetto completo.
```

3. Salva la risposta in un file `.json`.
4. Nella scheda **Schema** premi **Importa JSON** (oppure in PowerShell: chiama `PUT /api/sessions/<id>/schema` con `{"schema": <oggetto>}`). L’app valida e genera l’SVG.
5. Controlla l’anteprima, aggiusta i testi con **Modifica schema**, salva. Se vuoi confrontare la riproduzione: **Scarica sorgente JSON** e usa `render_schema.py`.

### Perché è riproducibile

- la **risposta del modello** (la parte creativa) è conservata nel JSON, non rigenerata a ogni avvio;
- il **rendering** è codice puro, senza dipendenze da rete o di tempo;
- il modello **dichiara** posizioni, testi e frecce, quindi lo stesso file produce lo stesso SVG su un’altra macchina;
- le operazioni di modifica e importazione dall’app riscrivono solo il JSON e rigenerano l’SVG dal JSON.

Limite dichiarato: la qualità didattica dello schema generato da un altro modello dipende dal modello e dal transcript; il codice garantisce la **riproducibilità tecnica**, non la correttezza clinica. Controlla sempre numeri, nomi e citazioni.
