# Sbobina online — analisi server, API, mobile, costi e pagamenti

> Analisi per decidere, **non implementazione**. Stato al 19 dicembre 2026.
> I prezzi cambiano: le cifre qui sono ordini di grandezza verificati sulle pagine
> pubbliche elencate in fondo, non un preventivo.

> **Specifiche derivate (bozza, non implementate):** [specs/online/README.md](../specs/online/README.md) — prodotto, architettura, API/OpenAPI, dati, PWA/mobile, sicurezza, qualità e piano di consegna.

## 0. Premessa: non solo esami

Hai ragione: chiamarlo «data dell'esame» dà per scontato il contesto universitario.
Lo stesso piano vale per una presentazione, un colloquio, una consegna di lavoro,
una certificazione o un trasferimento. La formulazione da usare è **obiettivo /
scadenza** (es. «Data obiettivo»), non solo «esame».

## 1. Modello consigliato: local-first con cloud facoltativo

- L'app **desktop offline resta com'è e gratuita**: è il motivo di fiducia e il
  vantaggio differenziale (nessun audio esce dal PC).
- Il cloud si aggiunge come opzione per **mobile**, modelli Whisper più grandi e
  chi non ha un PC potente. Non deve sostituire il funzionamento offline.
- Il percorso minimo è: **Web/PWA → backend API → pagamenti → app nativa solo se
  il PWA non basta** (es. registrazione in background).
- Le funzioni AI costose (chat, riassunti, esami simulati) vanno **a parte**:
  quota dedicata, crediti o chiave dell'utente. Non vanno incluse senza limiti in
  un abbonamento da pochi euro.

## 2. Architettura minima da mettere a preventivo

1. **Client**
   - PWA/responsive per upload, trascrizione, studio, export; buona parte della
     UI esistente è riusabile.
   - App nativa (React Native/Flutter) in un secondo momento: coda upload,
     registrazione offline, notifica a fine job, download per uso offline.
2. **API**
   - Autenticazione (email OTP / Google / Apple), profilo, piano e quota.
   - Upload diretto a object storage con URL firmato; limite durata e dimensione.
   - `POST /v1/jobs` (file, lingua, modello, diarizzazione), `GET /v1/jobs/{id}`,
     webhook o SSE per lo stato; `GET /v1/sessions/{id}`, export.
   - Idempotenza, retry, rate limit, log minimi, nessun contenuto nei log.
3. **Elaborazione**
   - Coda + worker (es. Redis/Arq, Celery o coda cloud) e database (PostgreSQL).
   - Primissima fase: **API di trascrizione esterna** (nessun server GPU).
   - Seconda fase: GPU con faster-whisper large-v3 (batch, VAD, int8) quando il
     volume mensile giustifica il costo fisso; modello scelto per qualità.
   - Diarizzazione: in cloud costa CPU anche con sherpa; offrirla come opzione.
4. **Dati e sicurezza**
   - Audio in object storage UE, crittografia a riposo, link firmati a scadenza.
   - Cancellazione automatica dell'audio grezzo dopo X giorni (scelta utente),
     export e cancellazione account; registro consensi.
   - GDPR: base giuridica, informativa, DPA con i fornitori, nomi di persone
     reali potenzialmente presenti in registrazioni di studio o lavoro.
5. **Mobile**
   - PWA prima; app store solo se necessaria. Se si vende un abbonamento digitale
     dentro l'app, Apple/Google trattengono la loro commissione (in genere
     15–30%): va messo nel prezzo.

## 3. Costi unitari (indicativi)

Una lezione di 45 min = 0,75 ore di audio.

| Strada | Prezzo pubblico | Costo 45 min | Note |
|---|---:|---:|---|
| Groq Whisper large-v3-turbo | $0,04/ora | ≈ $0,03 | Il più economico tra gli API guardati; verifica limiti/qualità |
| OpenAI gpt-4o-transcribe | ≈ $0,006/min (≈ $0,36/ora) | ≈ $0,27 | Prezzo da rassegna, non solo pagina ufficiale |
| Deepgram Flux multil. | $0,0078/min | ≈ $0,35 | Prezzi «pay as you go» |
| GPU noleggiata | esempio ~$0,6–3/ora | da misurare | Con 24/7 si paga anche quando non ci sono job |

Altre voci:

- **Storage**: 45 min in WAV ≈ 80 MB; in MP3/Opus ≈ 8–24 MB. 1.000 lezioni
  diventano 8–24 GB, cioè pochi euro/mese su object storage (ordine di grandezza).
- **Database, dominio, email, log**: decine di euro/mese per il pilota.
- **GPU fissa**: una RTX 4090 noleggiata 24/7 sta nell'ordine di $400/mese;
  una A100 80GB circa $2,7/ora. Il costo per ora di audio dipende dal throughput
  reale: va misurato con un benchmark large-v3 sul fornitore scelto.
- **AI generativa** (chat, esercizi, esami simulati): costo a token, separato e
  difficile da stimare senza prompt e volumi reali. Per ora le funzioni
  euristiche locali (punti chiave, domande suggerite, confronto) non hanno costo.

**Conto d'esempio**: 1.000 utenti × 5 ore di audio/mese = 5.000 ore.
Groq costerebbe ~$200/mese; OpenAI ~$1.800/mese; Deepgram ~$1.950/mese.
Con 20 ore/mese a testa le cifre quadruplicano. Per questo la scelta API vs GPU
va fatta sui minuti reali, non sui listini.

## 4. Prezzi e pagamenti: ipotesi da validare

- **Desktop locale**: gratuito, illimitato (nessun costo variabile).
- **Cloud gratuito**: assaggio limitato (es. 30 minuti al mese), non minuti
  illimitati.
- **Abbonamenti di esempio**: Cloud Base €4,99/mese con ~5 ore incluse;
  Pro €9,99/mese con ~15 ore e priorità; crediti extra / pacchetti da 5 ore per
  chi carica poco. Sono ipotesi da testare, non prezzi decisi.
- **Team/corsi**: posti aggiuntivi e fatturazione annuale; possibile P.IVA.
- **Pagamenti**:
  - web: Stripe/PayPal/Paddle. Stripe SEE indicativamente 1,5% + €0,25 per
    carta europea, quindi ~€0,40 su un abbonamento da €9,99;
  - Paddle/Lemon Squeezy come merchant of record possono semplificare IVA
    globale, ma prendono una percentuale maggiore; da confrontare;
  - store: Apple Developer $99/anno, Google Play $25 una volta, più commissioni
    su acquisti in-app; per il primo rilascio conviene vendere sul web;
  - IVA, fatture, diritto di recesso e rimborsi: da verificare con un commercialista.
- **Controlli anti-abuso**: verifica email, quota mensile, limite per file,
  coda e limite di job concorrenti, eventuale pagamento anticipato per i crediti.
  Senza questi, un uso massiccio può costare più dell'abbonamento.

## 5. Rischi e decisioni da prendere prima di implementare

1. **Target**: studenti universitari, professionisti, team o aziende? Cambia
   messaggio, prezzo massimo e requisiti di privacy.
2. **Dove**: solo UE/Italia? O globale? Governa hosting, IVA e lingua.
3. **GDPR e fiducia**: il valore attuale è «tutto sul tuo PC». Se l'audio va sul
   server va detto chiaramente, con tempi di cancellazione e consenso.
4. **Modello**: API esterna subito (veloce, costo variabile) oppure GPU propria
   (costo fisso, più complessità). Consiglio: partire da API e spostarsi a GPU
   solo con numeri alla mano.
5. **Mobile**: PWA subito; app nativa solo se servono registrazione in background,
   notifiche e presenza negli store.
6. **Pagamenti**: iniziare con carta web e crediti; IAP solo se indispensabile.

## 6. Ordine consigliato per il futuro (non ora)

1. Analisi e benchmark dei costi con 10–20 lezioni reali e un fornitore API.
2. Prototipo web/PWA con account + upload + coda + una API di trascrizione.
3. Pagina piani/quota e pagamento web (Stripe sandbox), export e cancellazione.
4. App mobile sul bisogno reale emerso dal pilota.
5. Eventuale GPU propria per large-v3 e diarizzazione, se il volume la ripaga.
6. Solo dopo: AI generativa a consumo e API pubblica per sviluppatori.

## 7. Modello esterno per tag, domande e auto-spiegazione

- Con un **LLM via API** (OpenAI, DeepSeek, Anthropic o un modello aperto più grande) si possono generare automaticamente: **tag** tematici, **domande curate** collegate ai passaggi della trascrizione (`study_questions`) e una **auto-spiegazione** semplice in stile studente. Lo stesso modello può produrre riassunti o esercizi, ma qui il focus è il contenuto di studio.
- Nel prototipo attuale i contenuti delle 4 lezioni reali sono stati preparati a mano leggendo il transcript; in produzione servirebbe un job dopo la trascrizione (o su richiesta) che invia il testo al modello con istruzioni di output JSON e poi **verifica che ogni domanda citi un segmento valido**. Le euristiche locali restano il fallback gratuito.
- **Costo**: a token, separato da Whisper. Una lezione di 40–45 minuti ha circa 8.000–12.000 parole; contare input + risposta e prova su un lotto reale prima di fissare il prezzo. È una voce in più rispetto a $0,03–0,35 per la sola trascrizione. I modelli locali più grandi spostano il costo su GPU/hardware.
- **Privacy**: il transcript, non solo l'audio, uscirebbe dal PC verso il fornitore del modello. Serve consenso, DPA, regione UE e conservazione breve; in alternativa un modello locale o la modalità offline rimangono senza invio. Va detto chiaramente perché oggi il valore di Sbobina è «tutto sul tuo PC».
- **Stato**: l'inserimento delle domande curate è già supportato dal campo `study_questions` e dal pannello; la generazione automatica tramite modello esterno appartiene al futuro online, non è implementata ora.

## Fonti consultate (19 dicembre 2026)

- [Groq — Whisper Large v3 Turbo, $0,04/ora](https://console.groq.com/docs/model/whisper-large-v3-turbo)
- [OpenAI API pricing](https://openai.com/api/pricing/) e [rassegna prezzi Whisper 2026](https://www.cekura.ai/blogs/whisper-api-pricing)
- [Deepgram pricing](https://deepgram.com/pricing)
- [AssemblyAI pricing](https://www.assemblyai.com/pricing)
- [Modal GPU pricing (A100/H100)](https://www.aquanode.io/modal-pricing)
- [GPU Economy — storico prezzi RTX 4090](https://gpueconomy.com/gpu/rtx-4090/history)
- [Stripe Italia — prezzi](https://stripe.com/it/pricing) e [commissioni carte SEE](https://sellfy.com/it/strumenti/calcolatore-commissioni-stripe/)
- [Costi App Store / Google Play](https://appinstitute.com/app-store-fees/)
