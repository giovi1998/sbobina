# Studio UI/UX e schede di sessione — Sbobina 1.16–1.19

Data: 19 dicembre 2026. Perimetro: vista sessione, tema chiaro/scuro, densità
della pagina, gerarchia fra trascrizione e strumenti di studio.
Le misure sono state fatte su una lezione reale di 45:15 con 401 segmenti
(Lezione di esempio C), viewport 1440×1000.

## 1. Sintesi

La UI ha un’identità forte e leggibile. Il problema non era la mancanza di
contenuti ma **la loro sovrapposizione in un’unica colonna**: Auto-spiegazione,
Punti chiave, Punti da chiarire, Domande suggerite, Esercizi e Trascrizione
avevano lo stesso peso visivo e la trascrizione cominciava molto in basso.

Con la versione **1.16.0** la scheda **Trascrizione** contiene solo il lettore
audio, la trascrizione, ricerca, il tasto «?» e correzione. Tutto il resto è
nella nuova scheda di primo livello **Studio**, con tre sotto-schede:
**Ripasso**, **Domande**, **Esercizi**. Il tema scuro, corretto nella 1.15.0, è
stato verificato anche sui nuovi percorsi.

## 2. Metodo

- Revisione euristica (Nielsen) e controllo WCAG del contrasto.
- Misure DOM reali prima e dopo, non stime.
- Screenshot di tema chiaro e scuro prima/dopo.
- Test UI dedicato `ui_session_tabs_flow.cjs`, più i flussi storici aggiornati.

## 3. Evidenze misurate prima/dopo

Schermo utile `#main` = 1000 px; sessione reale da 401 segmenti.

| Voce | Prima (v1.15) | Dopo (v1.16) |
|---|---:|---:|
| Area scorrevole della pagina sessione | 37.817 px | 34.855 px |
| Posizione iniziale della trascrizione | 3.556 px (≈3,5 schermate) | **594 px (entro la prima schermata)** |
| Blocchi di studio prima della trascrizione | 5 | **0** |
| Pannelli visibili nella scheda Trascrizione | tutti | solo trascrizione + player |

La trascrizione resta lunghissima (34.151 px) perché questa lezione ha 401
segmenti in una sola lista: le schede non nascondono quel problema. Per quello
serviranno un indice/salto a argomento o una lista virtualizzata (fuori da questo
turno).

## 4. Cosa funziona bene

- Gerarchia tipografica Fraunces/Manrope e palette carta-giallo riconoscibile.
- Il lettore audio resta in alto; **la posizione e la riproduzione si conservano
  cambiando scheda** (Trascrizione ↔ Studio), verificato nel test.
- Le tre sotto-schede hanno contatori: Ripasso (n. Punti chiave), Domande (n.
  punti aperti + n. Domande suggerite), Esercizi (n. esercizi).
- Etichette chiare, stati vuoti dedicati, niente pannelli bianchi.
- La ricerca e il tasto «?» restano dove servono, nella Trascrizione. Dopo un «?»
  il toast offre **Apri** per andare direttamente a Studio → Domande.
- I colori semantici (blu domande, giallo punti da chiarire, verde ripasso,
  caldo esercizi) distinguono i blocchi.

## 5. Cosa è stato cambiato nella UI

### 5.1 Tema chiaro/scuro (1.15)

- Token semantici `--tint-*` per blu, giallo, verde, caldo, OK, errore, chiari e
  scuri; `--cmp-*` per il confronto. Sostituiti i colori chiari fissi in Domande
  suggerite, Punti da chiarire, Esercizi, Auto-spiegazione, Schema vivo, chip
  interlocutore, stato ascoltato, guida e card confronto.
- Feedback esercizi: verde per corretto, rosso per errato (prima restava verde).
- Contrasti misurati: 5,76–15,72:1 (chiaro), 5,47–14,08:1 (scuro) per le coppie
  principali; tutte ≥4,5:1 (WCAG AA).
- Screenshot aggiornati: `43`–`50`.

### 5.2 Densità e leggibilità (1.15 → 1.16)

- I prompt degli esercizi sono estratti di ~28 parole attorno alla lacuna
  (misurato massimo 30; prima potevano superare 100 parole).
- La textarea dell’Auto-spiegazione cresce col contenuto (max 240 px).
- **Nuova scheda Studio**: vedi §6.
- **Ritorno alla Trascrizione** da qualunque scheda di studio; la scheda attiva
  resta nell’URL e sopravvive al reload.
- **Un problema noto**: il tasto «?» non mostra più il pannello nella stessa
  schermata (per scelta: la trascrizione resta solo trascrizione). Il toast
  «Apri» porta a Studio → Domande; il badge e la frase marcata restano visibili.
  Se si vuole, si può rendere automatico il passaggio dopo un «?».

### 5.3 Chat ed Esame simulato (1.17)

- La nuova voce sidebar **Chat ed esami** usa due schede coerenti (**Chiedi** / **Esame simulato**) e gli stessi token semantici. Verificato in tema scuro: sfondo `rgb(21,19,15)`, bolle `rgb(30,28,23)`, testo `rgb(240,233,218)`; screenshot `55-chat-tema-scuro.png`, `56-esame-tema-scuro.png`.
- Nella Chat il risultato è un elenco di fonti (sbobina, minuto, testo) con link alla sbobina: non è un modello generativo e lo dice. Nell’esame la domanda chiusa ha radio e correzione; l’aperta ha textarea e passaggio di riferimento rivelato dopo la consegna.
- Non ci sono nuove pagine dense: ogni scheda mostra un solo compito (chiedere o sostenere la simulazione).

## 6. Informazione e schede

### Struttura reale

```
Titolo + metadati + lettore audio (visibile in entrambe le schede)
[ Trascrizione ] [ Studio ] [ Documento ] [ PDF ] [ Schema ] [ Confronto* ]
                     └─ dentro Studio: [ Ripasso ] [ Domande ] [ Esercizi ]

Trascrizione   → toolbar, ricerca, Modifica trascrizione, Riconosci chi parla,
                 trascrizione con «?» e evidenziazione punti chiave
Studio/Ripasso → Auto-spiegazione + Punti chiave
Studio/Domande → Punti da chiarire + Domande suggerite
Studio/Esercizi→ esercizi generati
```

`*` Confronto compare solo se esiste confronto/PDF, come prima.

### Route e comportamento

- `/session/{id}` → Trascrizione (predefinita).
- `/session/{id}/studio` o `/studio/ripasso` → Ripasso.
- `/session/{id}/studio/domande` → Domande.
- `/session/{id}/studio/esercizi` → Esercizi.
- Link diretti condivisibili, reload e back/forward funzionano; una sotto-scheda
  sconosciuta ricade su Ripasso.
- Le sotto-schede sono normali link di navigazione (`nav` + `aria-current`),
  quindi funzionano con Tab/Invio senza JS aggiuntivo; su schermo stretto la riga
  scorre orizzontalmente invece di andare a capo.
- I dati sono gli stessi di prima: nessun cambiamento al backend, a
  `study_questions`, a `unclear_points`, `self_explanation` o `schema`.
- Esiste un solo `#transcript` e un solo player per vista: gli ID non sono
  duplicati.
- Eccezione voluta: l’audit tema fatto in questo turno fotografa le sezioni con
  la sessione reale; il test automatico di struttura è `ui_session_tabs_flow.cjs`.

### Cosa non fare (rimane valido)

- Non chiudere tutto in accordion chiusi di default.
- Non aggiungere una terza fila di tab.
- Non perdere i deep link esistenti Documento/PDF/Schema/Confronto.
- Non duplicare i contenuti in più schede.

## 7. Criteri di accettazione — esito

1. Aprendo una sessione la prima schermata mostra titolo, audio e inizio
   trascrizione → **sì**, trascrizione a 594 px.
2. Tutti i pannelli di studio raggiungibili in 1 tab → **sì**.
3. URL condivisibile e reload ripristinano la scheda → **sì**, testato.
4. Contatori e stati vuoti corretti, nessun ID duplicato → **sì**.
5. Tastiera, chiaro/scuro, desktop → **sì**; mobile 375 px non testato con
   dispositivo reale (solo overflow orizzontale previsto).
6. I flussi esistenti restano invariati e testati → **sì** (test aggiornati).
7. Trascrizione da ~3.556 px a ≤ 1 schermata nella scheda dedicata → **sì** (594).

## 8. Limiti e prossimi passi

- Una sola lezione misurata (la più lunga e piena).
- La trascrizione in una pagina resta 34k px: servono indice per argomento o
  virtualizzazione; la scheda Schema vivo/dettagliata aiuta già a orientarsi.
- Mobile e tablet non sono stati testati su hardware reale.
- Non è stata fatta una ricerca utenti esterna: è una revisione interna.
- Prossimi passi proposti: indice interno della trascrizione, salto ai capitoli,
  collasso della toolbar su schermi piccoli, eventualmente un “torna all’ultimo
  punto” quando si cambia scheda (oggi la posizione audio sì, lo scroll no).

## Appendice — contrasti dei token (WCAG)

| Coppia | Chiaro | Scuro |
|---|---:|---:|
| Badge blu (testo/sfondo) | 5,76:1 | 7,54:1 |
| Badge giallo | 6,16:1 | 9,43:1 |
| Feedback verde | 7,32:1 | 9,52:1 |
| Feedback errore | 7,66:1 | 9,35:1 |
| Inchiostro/superficie | 15,72:1 | 14,08:1 |
| Testo attenuato/superficie | 5,51:1 | 5,47:1 |

Tutti superano il rapporto 4,5:1 richiesto per il testo normale.

## Nota 1.19.0 — l’appartenenza al gruppo si legge sulla card

- Prima il gruppo era un chip tra i tag, visivamente simile a una materia o a
  un’etichetta: due sbobine dello stesso gruppo non si riconoscevano subito.
- Ora sotto il titolo compare **FA PARTE DEL GRUPPO** con il nome del gruppo,
  l’icona della cartella e il conteggio **· N sbobine** (per esempio
  `Gruppo Esempio B · 2 sbobine`). Se una sbobina appartiene a più gruppi sono
  mostrati tutti con la dicitura «Fa parte di N gruppi». Il blocco è separato
  dai tag e resta visibile in qualsiasi filtro o raggruppamento.
- Nella vista **Raggruppa per gruppo** l’intestazione aggiunge l’etichetta
  «Gruppo» e il conteggio esteso «N sbobine»; nell’intestazione per materia
  il conteggio diventa anch’esso «N sbobine».
- Verifica: `ui_library_drag_flow.cjs` controlla che, aggiungendo due sbobine
  allo stesso gruppo, entrambe dichiarino «Fa parte del gruppo», il nome e
  «2 sbobine»; poi filtra, ricarica e ripete il drop. Screenshot aggiornato:
  `37-trascina-su-gruppo.png`. Il nuovo blocco usa i token già misurati
  (`--surface-3`, `--ink`, `--muted`, `--group-color`), quindi non introduce
  nuovi colori di testo.
