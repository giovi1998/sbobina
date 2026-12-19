# 07 — Qualità, osservabilità e rilascio

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [prodotto](01-product-spec.md), [architettura](02-architecture-spec.md), [API](03-api-spec.md), [sicurezza](06-security-privacy-spec.md), [piano](08-delivery-plan.md).

## 1. Obiettivi di qualità

1. Un utente nuovo completa il primo job senza aiuto e capisce cosa sta succedendo.
2. Nessun job addebita due volte, nessuna quota si consuma in silenzio, nessuna cancellazione è dichiarata senza prova.
3. I contenuti restano del proprietario e non finiscono in log, analisi o fornitori non autorizzati.
4. Un errore di rete o un provider lento non perde l’upload né crea lavoro doppio.
5. Il pilota costa quanto previsto e si può fermare con un interruttore senza rompere il desktop offline.

## 2. Strategia di test

| Livello | Cosa copre | Strumenti/prova | Blocco |
|---|---|---|---|
| Unit | funzioni pure: quote, stato job, formato tempi, validazione, retention | test automatici, mock tempo | ogni PR |
| Contratto API | richieste/risposte conformi a OpenAPI; errori/ID; idempotenza | schema validator + contract test; client generato | ogni PR |
| Integrazione | DB+coda+storage con provider finto; lease, retry, crash, webhook duplicati | container/localstack-like, test transazionali | ogni merge |
| Autorizzazione | accessi incrociati, IDOR, ruoli, anonimo; URL firmati | suite dedicata per ogni risorsa | gate |
| E2E web/PWA | OTP → upload → job → lettura → export → delete | Playwright su staging; browser matrix | prima release e regressioni |
| E2E mobile | registrazione background, crash/restart, rete persa | dispositivi reali/emulatori; device farm | gate S4 |
| Privacy/privacy-by-design | log/metriche senza contenuti, consensi, purge | script che semina marker univoci e cerca nei log/metriche; test cancellazione | gate |
| Carico | upload concorrenti, coda, provider lento, quota | k6/Locust o simile; dati sintetici | prima del pilota |
| Sicurezza | OWASP ASVS baseline, dipendenze, segreti, fuzzing upload | SAST/secret scan, pentest mirato, test manuale | gate pubblico |
| Accessibilità | WCAG 2.2 AA flusso principale; screen reader; zoom; tastiera | audit automatico + manuale; non solo axe | gate PWA |
| Compatibilità | browser/OS/dispositivi; audio codec | matrice supportata + dati reali autorizzati | gate |

I test usano **solo dati sintetici** o lezioni autorizzate esplicitamente e non committano audio/trascrizioni reali. Il desktop offline ha già la sua suite; i nuovi test online non devono toccarla, e va aggiunto un test che confermi il funzionamento desktop a rete spenta.

### Matrice minima di accettazione

Per ogni requisito funzionale M del documento 01 deve esistere almeno un test automatico o manuale tracciato; per le funzioni di pagamento/AI (S3) il gate è più avanti. I test critici da non rimuovere:

- doppio `POST /jobs` con stessa `Idempotency-Key` → un job, un addebito; corpo diverso → 409;
- quota insufficiente → 402, nessun upload/job addebitato; job fallito/annullato → riserva rilasciata;
- crash worker tra provider e commit → recupero senza duplicati; job bloccato → lease e retry;
- IDOR su job/sessione/export/audio/usage → 404, nessun dato; anonimo → 401;
- upload scaduto/oversize/formato errato/firmato riutilizzato dopo scadenza → rifiuto; bucket privato;
- export/delete/retention job con verifica di DB, storage ed export; time zone/durate ai confini;
- refresh ruotato/riuso/logout; OTP tentativi/scadenza/enumerazione;
- PWA completa flusso incluso errore rete; screen reader/tastiera; 200% zoom; contrasto;
- desktop senza rete continua a funzionare (non regressione).

## 3. Benchmark del provider di trascrizione (S0)

Input: **10–20 lezioni reali autorizzate**, italiano, durata tipica 40–45 minuti se possibile, con diversità di rumore e accento. Nessun dato di terzi non autorizzato nei fogli di risultato.

Per ogni provider/modalità misurare:

- qualità: errori su nomi propri, numeri/dosi, termini medici, punteggiatura; campione manuale con griglia condivisa e doppia revisione, non solo WER automatico;
- costo effettivo per ora audio e per job, comprensivo di retry e storage;
- latenza: mediiana/p95 dal submit a `done`, throttle e limiti;
- stabilità: tasso errori, limiti di richieste, capacità massima, comportamento su file lunghi;
- conformità: UE, DPA, niente training, retention, subfornitori, supporto, lock-in/export.

Criterio di passaggio: qualità accettabile su nomi/numeri (revisione umana), costo per job all’interno del piano, nessun blocco contrattuale/regolatorio, integrazione simulata con test di retry/timeout. La scelta è ADR-002; non si fa benchmark usando l’account personale o dati reali senza autorizzazione.

## 4. SLO e indicatori del pilota

Target iniziali, da ricalibrare con i dati:

| Indicatore | Definizione | Target pilota |
|---|---|---|
| Disponibilità API | richieste non-5xx su minuti validi, esclusi client error | ≥99,5% mensile |
| Success rate job | `done`/(`done`+`failed`) esclusi cancellati/validazione | ≥97% |
| Queue wait | p95 attesa tra `queued` e `processing` a carico concordato | ≤60 s (da verificare) |
| Tempo totale | p95 da upload completato a `done` | ≤0,5× durata + 2 min alle condizioni concordate |
| Aggiornamento stato | intervallo massimo aggiornamento progress durante processing | ≤10 s osservato in UI |
| Errori 5xx | per endpoint, tasso e picchi | alert sopra soglia; nessun picco dovuto a input utente |
| Purge | job di cancellazione eseguiti entro il termine dichiarato | 100% nei test; ≥99,5% nel pilota, alert sul resto |
| Costo | costo per ora audio / ricavo per ora | margine positivo a piano, misurato per provider |
| Accessibilità | blocchi critici/gravi WCAG | zero aperti per il flusso principale |

Gli SLO non devono essere “greenwashing”: dashboard e alert includono anche errori di provider, code e cancellazioni. Error budget esaurito → si fermano nuove funzionalità e si riduce il carico/pilota.

## 5. Osservabilità e allarmi

- **Log**: strutturati JSON, correlati da `request_id`; campi consentiti: timestamp, livello, servizio, route normalizzata, status, durata, `job_id`, `session_id`, `attempt`, `error_class`. Nessun body/query/titolo/email/token. Mascheramento preventivo, test con marker univoci che devono *non* comparire.
- **Metriche**: richieste per route/status, latenza p50/p95/p99, upload correnti, lunghezza coda, età job più vecchio, success/retry/failure per provider, costo stimato per ora, quota exceeded, OTP/refresh error, audit accessi. Dashboard con pannello “costo provider vs minuti venduti”.
- **Trace**: sampling, span su API/worker/provider; attributi solo ID/route esito/durata. Nessun payload.
- **Alert**: (a) error rate 5xx o job failure sopra soglia per 5 min; (b) coda oltre 10 min o età job >15 min; (c) quota provider/budget >80%, 100% → circuit breaker; (d) purge failed o ritardo; (e) accesso admin anomalo/login falliti; (f) errori certificati/TLS; (g) storage su quota 80%/95%. Canale on-call per il pilota e runbook.
- **Runbook minimi**: provider down, worker bloccato, coda satura, budget finito, purge fallito, credenziale sospetta/esposta, ripristino backup, richiesta cancellazione urgente. Ognuno con owner e tempo di risposta.
- Conservazione log 30 giorni (o meno), nessun contenuto; una copia di debug con contenuto richiede consenso, accesso ristretto e scadenza.

## 6. Sicurezza economica e anti-abuso

- Budget massimo per provider (giorno/mese) e circuit breaker automatico: superato, nuovi job in attesa o errore “servizio temporaneamente saturo”, mai costo infinito.
- Cost per job registrato; alert se il costo medio per ora cresce >30% settimana su settimana o se un utente supera X job/h.
- Quota in transazione + ledger append-only; riconciliazione notturna (job done ↔ ledger ↔ provider usage) con report delle differenze; differenze >0,1% bloccano nuove release e si indagano.
- Rate limit, verifica email, massimo 2 job attivi per utente, limite 3 h/file; nessun bypass per client che si dichiara “beta”.
- Campagna promozionale/crediti solo con regole chiare e scadenza; nessun credito illimitato; un errore di sistema non regala crediti in modo incontrollato.
- Spese infra (GPU/egress/LLM) sotto monitoraggio; se il volume non giustifica GPU propria si resta su API.

## 7. Rilascio progressivo

```mermaid
flowchart LR
  G0[Gate 0: decisioni + benchmark] --> DEV[sviluppo S1 in staging\nsolo dati sintetici]
  DEV --> G1[Gate 1: test/security/privacy OK]
  G1 --> PIL[Pilota interno 10–20 utenti\ninviti e quota manuale]
  PIL --> G2[Gate 2: SLO + costi + feedback]
  G2 --> BETA[PWA S2/S3 più ampia\npagamenti web]
  BETA --> G4{Gate S4 mobile}
  G4 -- no --> PWA[continua PWA]
  G4 -- sì --> MOB[TestFlight/Play internal\n20–50 utenti]
```

1. **Gate 0** — D-01…D-04 decise, DPIA/DPA iniziale, benchmark e budget. Nessun dato reale prima.
2. **Gate 1** — suite critica verde, OpenAPI stabile, purge testato, resa accessibile PWA, log senza contenuti, costi misurati su staging, pen test mirato sugli IDOR.
3. **Pilota interno** — invitation-only, quota manuale, supporto diretto; prima 10–20 utenti e 100–300 job; niente marketing pubblico. Se >5% job falliscono o un incidente privacy si ferma.
4. **Gate 2** — metriche di prodotto/SLO, costi, feedback; si decide se aprire beta e se attivare pagamenti. Feature flag per AI, diarizzazione, pagamenti; kill switch per provider e per singola feature.
5. **S3** — pagamenti web/AI solo dopo revisione legale/fiscale; rollout percentuale con opt-in; monitoraggio costi; niente AI per default.
6. **S4 mobile** — solo dopo gate documentato; test su dispositivi reali; crash/restart/rete persa. Rollout store graduale.

### Criteri di rollback

- Un deploy che aumenta error rate/retry in modo anomalo viene annullato (immagine precedente, feature flag off).
- Un purge non confermato o accesso cross-tenant sospetto: si ferma il traffico, si isola il dato, si notifica l’incidente secondo procedura; non si cancella l’evidenza.
- Rollback non deve ripristinare raw audio eliminato per retention (i backup sono separati e si seguono le regole): si torna a una versione funzionante senza propaganda di “recupero” di dati cancellati.
- Il servizio online può essere spento: il desktop offline e i dati già esportati restano utilizzabili. Comunicazione chiara almeno 30 giorni prima di una chiusura programmata, con export disponibile.

## 8. Reportistica e “definition of done”

Ogni funzionalità online è pronta quando: requisito con ID; contratto API aggiornato/testato; test unit/integration/E2E; test autorizzazione e privacy; metriche/log; runbook se altera stato; documentazione utente; accessibilità; feature flag e rollback; nessun contenuto di test reale nel repository.

Report pilota mensile (senza contenuti): account attivi, job per durata/fascia, tasso successo, tempi, costo provider e per utente, quota rifiutata, cancellazioni, incidenti, reclami privacy, accessibilità, feedback qualitativo aggregato. Non usare screenshot di utenti reali senza consenso scritto.
