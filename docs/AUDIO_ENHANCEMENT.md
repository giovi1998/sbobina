# Miglioramento audio e prova dei modelli sulle lezioni fornite

Data delle misure: data di esempio · macchina: Intel i7-8565U (4 core / 8 thread), 7,9 GB RAM, CPU int8.
Dati grezzi completi: [`docs/benchmark_models.json`](benchmark_models.json) · script: `scripts/benchmark_models.py`.

## 1. Com'erano le registrazioni

Le quattro lezioni (video MP4, traccia AAC mono) sono registrate in aula, con voce lontana e rumore di fondo.
Misure sul file intero dopo la decodifica a 16 kHz:

| Lezione | Durata | Picco | RMS | Parlato (frame attivi) | Fondo (p10) | Frame quasi silenziosi |
|---|---:|---:|---:|---:|---:|---:|
| Lezione di esempio A | 45,6 min | −0,7 dBFS | −31,6 dBFS | −27,3 dBFS (p90) | −50,6 dBFS | 11,3 % |
| Lezione di esempio B | 43,5 min | −0,5 dBFS | −28,7 dBFS | −25,3 dBFS (p90) | −40,8 dBFS | 1,2 % |
| Lezione di esempio C | 45,3 min | −0,8 dBFS | −30,0 dBFS | −26,6 dBFS (p90) | −41,8 dBFS | 1,8 % |
| Lezione di esempio D | 40,9 min | −0,4 dBFS | −30,1 dBFS | −27,0 dBFS (p90) | −41,8 dBFS | 2,5 % |

Nessun clipping. Il parlato è **molto basso** (RMS −29…−32 dBFS) e il fondo è a −41 dB con punte fino a −51.

## 2. Cosa fa «Migliora l'audio dei file»

Tutto in numpy, in locale, prima della trascrizione. La lunghezza temporale non cambia: i timestamp restano allineati.

1. **Rimozione DC** e **passa-alto morbido** sotto ~110 Hz (ronzio, vibrazioni, room rumble) dentro la STFT.
2. **Riduzione del rumore**: stima dello spettro di rumore dai frame più silenziosi (20° percentile) e *spectral gating*
   a 512 punti / hop 160 (25 ms, 10 ms) con smoothing frequenza-tempo, soglia e pavimento regolabili.
3. **Normalizzazione del volume**: porta il livello RMS del parlato a −22 dBFS circa **solo alzando** i file pianissimi
   (fino a +10/12/15 dB secondo il profilo), senza abbassare quelli già forti.
4. **Limitatore morbido**: oltre 0,9 comprime con tanh verso 1,0 (nessun clipping duro).

| Profilo | Riduzione rumore | Guadagno max | Cosa cambia | Consigliato |
|---|---|---:|---|---|
| **Spento** | no | — | audio decodificato identico | per chi vuole il segnale originale |
| **Leggero** | sì, lieve (soglia 1,0 ×, pavimento 0,45) | +10 dB | rumore attenuato, voce naturale | il più prudente per la trascrizione |
| **Bilanciato** (predefinito) | sì (soglia 1,5 ×, pavimento 0,28) | +12 dB | pulizia rumore equilibrata | registrazioni d'aula rumorose |
| **Forte** | sì, più aggressivo (2,2 ×) | +15 dB | pulizia decisa, voce più asciutta | ascolto, con cautela |

Dopo un file trascinato con miglioramento attivo, la sessione mostra in alto **«Audio migliorato · Leggero/Bilanciato/Forte»**
(con i numeri in tooltip) e salva i dati in `session.json → audio_enhance` (`before`/`after`, `snr_gain_db`, `gain_db`).

## 3. Prova dei modelli

Due estratti di 45 secondi: **Docente B, Lezione di esempio B** al minuto 20:00 e **Docente A, Lezione di esempio A** al minuto 15:00.
Stessa app, `language=it`, `vad_filter=True`, `beam_size=5`, timestamp parola per parola; audio non modificato.
`WER` = percentuale di parole diverse dal modello più grande disponibile (Medium), usato come riferimento (non è una verità assoluta).

| Modello | Carico | Esempio B 45 s | Velocità | Conf. media | Parole <0,5 | WER vs Medium | Pianto 45 s | Velocità | Conf. media | Parole <0,5 | WER vs Medium |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Tiny | 0,5 s | 13,2 s | 3,4× | 0,494 | 54,0 % | 86,9 % | 9,4 s | 4,8× | 0,479 | 58,0 % | 76,7 % |
| Base | 0,9 s | 6,4 s | 7,0× | 0,647 | 29,1 % | 50,0 % | 5,9 s | 7,6× | 0,594 | 39,0 % | 58,9 % |
| **Small** | 2,4 s | 22,3 s | **2,0×** | **0,798** | **11,9 %** | **16,7 %** | 15,7 s | 2,9× | 0,769 | 19,1 % | 34,2 % |
| Medium | 8,0 s | 53,7 s | 0,84× | 0,871 | 4,8 % | 0 | 50,5 s | 0,89× | 0,805 | 12,2 % | 0 |

- **Tiny** è inutilizzabile su queste registrazioni: confusione semantica continua (conf. media 0,48–0,49, oltre metà parole sotto 0,5).
- **Base** è veloce ma sbaglia gravemente termini medici e sintassi (WER 50–59 % vs Medium).
- **Small** è il compromesso: WER residuo 17–34 %, confidenza 0,77–0,80, **2–2,9× tempo reale** su questi estratti.
- **Medium** è il più accurato (conf. 0,81–0,87, WER di riferimento), ma costa ~2,4× Small (0,84–0,89× tempo reale → ~3 ore per tutte e quattro).
- **Small batched** (batch 8, 30 s): 8,0 s = **3,74×**, conf. 0,795, ma WER 28,6 % vs Small sequenziale. Più veloce; non usato per le sbobine finali per non cambiare il defaut dell'app.

**Scelta per le sbobine:** **Small** con timestamp parola per parola per tutte e quattro, profilo audio **Leggero**.
Medium resta l'opzione massima qualità (scaricalo dalla Impostazioni/File di cache) quando non c'è fretta.
In Impostazioni le tre card **Veloce (Base)**, **Bilanciato (Small)** e **Qualità (Medium)** rendono la scelta immediata;
il menu completo con Tiny/Base/Small/Medium resta sotto. Per ora la lingua è solo l'italiano.

## 4. Il miglioramento audio aiuta la trascrizione?

Stesso estratto da 30 s del Esempio B, modello Small, una sola variabile per volta:

| Profilo | Tempo | Conf. media | Parole <0,5 | WER vs grezzo | Guadagno SNR |
|---|---:|---:|---:|---:|---:|
| Spento | 21,4 s | 0,798 | 12,2 % | 0 | 0 dB |
| Leggero (volume) | 14,8 s | **0,799** | 12,2 % | 10,2 % | ≈0 dB (non riduce rumore) |
| Bilanciato | 20,7 s | 0,777 | 12,2 % | 16,3 % | **+4,8 dB** |
| Forte | 22,5 s | 0,767 | 14,9 % | 22,4 % | **+7,4 dB** |

Lettura onesta:
- **La riduzione del rumore funziona per l'ascolto**: il rapporto parlato/fondo migliora di +4,8 dB (Bilanciato) e +7,4 dB (Forte),
  e il gate recupera anche parole prima storpiate («sistema merdoso» → «sistema nervoso»).
  Su 30 s però la confidenza media cala un po' (0,798 → 0,777) e più parole scendono sotto 0,5: la pulizia può togliere
  dettagli utili a Whisper. **Da usare quando il rumore dà fastidio all'ascolto, non come garanzia di trascrizione migliore.**
- **La normalizzazione del volume («Leggero») è la scelta sicura**: alza il parlato di ~6 dB (target −22,5 dBFS) senza toccare
  il timbro; confidenza praticamente uguale (0,799 vs 0,798) e corregge casi come «nervoso» al posto di «merdoso».
  Per questo è il default.
- **Forte** è il più aggressivo (+7,4 dB): da provare solo su registrazioni davvero rovinate.

Le confidenze sono la probabilità media delle parole restituita da Whisper, non una garanzia di correttezza; il WER vs Medium
misura la *distanza* dal modello di riferimento, non l'errore assoluto. I campioni sono due estratti di 45 s (e 30 s per l'audio):
sono indicativi, non sostituiscono una trascrizione intera né una valutazione umana parola per parola.

## 5. Come usarlo

- **Impostazioni → Ascolto e trascrizione → «Migliora l'audio dei file»**: Spento / Leggero (consigliato) / Bilanciato / Forte.
  L'impostazione sta in `settings.json` (`audio_enhance`) e vale per i prossimi file caricati (non per il live).
- **Scarica audio migliorato**: nella sessione il pulsante scarica il WAV elaborato (`GET /api/sessions/{id}/audio/download`,
  `Content-Disposition` con «audio migliorato.wav»); il WAV è lo stesso usato per riascolto e trascrizione.
- **Da CLI**: `python -m app.cli transcribe lezione.mp4 --enhance balanced --out esito.json` (oppure `off`, `light`, `strong`).
- **API**: `PATCH /api/settings` con `{"audio_enhance": "balanced"}`; in `GET /api/sessions/{id}` compare `audio_enhance`.
- **Test**: `scripts/test_audio_enhance.py` (funzioni, preset, impostazioni, job, WAV salvato).
- **Nemici del parlato**: tutti i profili attivi riducono il rumore ma possono cambiare leggermente il timbro.
  Se noti artefatti, scegli **Leggero**; se il rumore resta, prova **Forte**.
