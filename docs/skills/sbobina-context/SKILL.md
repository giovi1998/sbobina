---
name: sbobina-context
description: Usa le sbobine locali di Sbobina (trascrizione + documento + PDF annotato) per produrre uno schema di studio, una mappa concettuale o domande di autoverifica. Da usare quando si chiede di studiare, riassumere o fare schemi da una sbobina salvata in Sbobina.
---

# Sbobina — contesto di studio per l'AI

Sbobina è un'app Windows locale: ogni lezione è una **sessione** con trascrizione
con tempi, documento modificabile, eventuale PDF annotato e Punti chiave.

## 1. Trova la sessione

Dalla cartella del progetto:

```powershell
.\.venv\Scripts\python.exe -m app.cli list --json
```

Ogni voce ha `id`, `title`, `subject`, `tags`, `duration`, `excerpt`.
Filtra con `--subject` / `--tag`. Se l'utente dice «l'ultima lezione», usa
`--latest` negli altri comandi. In alternativa usa l'API locale su
`http://127.0.0.1:8765` (vedi `docs/AI_USAGE.md`).

## 2. Esporta il contesto

```powershell
.\.venv\Scripts\python.exe -m app.cli context <id> --format md --out .\contesto.md
```

oppure, con il pacchetto: `Sbobina.exe cli context <id> --out contesto.md`.
Il file contiene: dati della lezione (materia, tag, lingua, durata), istruzioni,
Punti chiave con timestamps, trascrizione con tempi, documento dell'utente, testo
e annotazioni del PDF. Per dati strutturati usa `--format json`.

## 3. Produci lo schema

Leggi il file e rispondi **in italiano** con:

1. una **mappa concettuale** ad albero in Markdown (titolo → rami → sotto-punti);
2. un **riassunto** in punti (massimo 8);
3. **definizioni, formule e date** da ricordare;
4. **5 domande di autoverifica** con la risposta in una riga.

Regole: usa solo le informazioni del contesto; cita i tempi `[mm:ss]` delle frasi
importanti; separa i fatti dalle tue inferenze; se il PDF è una scansione senza
testo o manca qualcosa, dillo invece di inventare. Non modificare i file della
sessione: scrivi un nuovo file Markdown, per esempio `schema-<id>.md`.

Il comando `schema` di Sbobina dà già una **bozza estrattiva** (punti chiave +
scaletta) senza usare un'AI: puoi usarla come base e rifinirla.

## 4. Consegna

Rispondi all'utente con lo schema in Markdown e indica il file salvato.
Se utile, ricorda che i Punti chiave automatici sono euristici (parole spia) e
che per modificarli si usa il documento di Sbobina.
