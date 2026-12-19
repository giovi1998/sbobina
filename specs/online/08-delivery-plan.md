# 08 — Piano di consegna e gate

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [prodotto](01-product-spec.md), [architettura](02-architecture-spec.md), [API](03-api-spec.md), [qualità](07-quality-rollout-spec.md).

Questo è un piano di lavoro, non un preventivo. Non ci sono date o stime vincolanti finché non sono state chiuse le decisioni D-01…D-04 e non è stato fatto il benchmark dello Slice 0. Le stime vanno chieste al team che implementerà, dopo aver letto queste specifiche.

## 1. Principi di consegna

- **Slice verticali e verificabili.** Ogni fase produce qualcosa che un utente o un test può usare: non “backend al 60%” per mesi.
- **Nessun dato reale nei primi ambienti.** Si usano registrazioni sintetiche o autorizzate esplicitamente; DPA/DPIA prima del pilota con persone esterne.
- **Offline non si tocca per l’online.** Il desktop continua a funzionare senza rete e senza account; eventuali cambi sono additivi e testati.
- **Gate espliciti.** Se un gate non passa, si ferma quella parte e si decide: non si aggira un requisito di privacy con una nota.
- **Una decisione per volta, scritta.** Ogni ADR dice contesto, scelta, alternative, conseguenze e data.

## 2. Work package e responsabilità

Ruoli indicativi, da assegnare; una persona può coprirne più di uno.

| WP | Deliverable | Owner proposto | Dipendenze | Fatto quando |
|---|---|---|---|---|
| WP-0 Product & legal | decisioni D-01…D-09, informativa, DPIA, DPA/subfornitori, criteri pilota | Product + legale/DPO | nessuna | Gate 0 firmato, rischi accettati |
| WP-1 Benchmark STT | confronto 10–20 lezioni autorizzate; qualità, costo/ora, latenza, limiti, regioni | Tech lead + QA | WP-0, budget prove | ADR provider + dati misurati |
| WP-2 Piattaforma | IaC, ambienti, rete, PostgreSQL, object storage, secret manager, backup | DevOps | WP-0 | staging riproducibile, accessi minimi, backup ripristinato |
| WP-3 Core auth | email OTP, token/rotazione, rate limit, audit, delete/export account | Backend | WP-2 | test auth/IDOR/revoca verdi |
| WP-4 Upload & storage | upload firmato, complete, retention, purge, bucket privato | Backend | WP-2 | test upload e purge verdi |
| WP-5 Pipeline job | coda, worker, adattatore provider, lease/retry/cancel, dedup | Backend + DevOps | WP-1, WP-4 | failure/recovery test verdi |
| WP-6 Quota & ledger | piani, periodi, riserve, settle, retry senza doppio addebito, usage API | Backend | WP-3, WP-5 | riconciliazione e test concorrenza verdi |
| WP-7 Sessions & export | segments, metadata, audio firmato, export TXT/SRT/VTT/JSON/MD, delete | Backend | WP-5 | round-trip e tempi corretti |
| WP-8 PWA | flow auth/upload/job/session/usage/account, accessibilità, i18n, tema | Frontend + design | WP-3…WP-7, OpenAPI | E2E e audit accessibilità verdi |
| WP-9 Security & privacy | minacce, consensi, log senza contenuti, DPIA operativa, pen test mirato | Security + DPO | WP-0, WP-2 | gate sicurezza/privacy |
| WP-10 Quality & ops | test strategy, SLO, dashboard, alert, load, runbook, incident | QA + SRE | WP-2…WP-8 | gate 1/2, esercitazione incidente |
| WP-11 Pilot | inviti, supporto, raccolta feedback, report mensile | Product + support | Gate 1 | 10–20 utenti, 100–300 job, decisione Gate 2 |
| WP-12 Payments (S3) | checkout web, webhook firmato, ricevute, rinnovo, recesso | Backend + fiscalista | Gate 2, revisione legale | pagamento sandbox→prod con test |
| WP-13 AI enrichments (S3) | provider LLM scelto, consenso, job credito, output validation | Backend + QA | Gate 2, DPA provider | opt-in testato, costi misurati |
| WP-14 Mobile (S4) | app nativa, registrazione background, upload ripresa, notifiche, cache offline | Mobile | gate S4, API multipart, ADR-004 | test dispositivo reali verdi |
| WP-15 Organizations (S5+) | organizzazioni, ruoli, classi, fatturazione enti | Product + backend | nuovo documento | fuori da questo piano |

## 3. Sequenza e gate

| Gate | Domanda di uscita | Evidenza minima | Chi decide |
|---|---|---|---|
| **Gate 0 — Avvio** | Sappiamo cosa costruire, per chi, con quali dati e costi? | D-01…D-04 decise; benchmark/ordine di grandezza; DPIA iniziale; DPA/provider; piano di test; budget pilota | Product owner + tech lead + privacy |
| **Gate 1 — Ingresso pilota** | Il sistema è sicuro, corretto e misurabile su dati sintetici? | Suite critica verde; OpenAPI congelato per S1; test IDOR/auth/purge; accessibilità PWA; staging load; SLO/dashboard/alert; runbook | Tech lead + QA + security + privacy |
| **Gate 2 — Uscita pilota** | Vale la pena allargare e/o aggiungere pagamenti? | 10–20 utenti, 100–300 job; SLO, success rate, costo/ora, feedback; incidenti/chiusure; decisione prodotto | Product owner con dati |
| **Gate S3 — Pagamenti/AI** | Possiamo incassare/elaborare con LLM senza rischi non accettati? | Revisione legale/fiscale, DPA LLM, consenso, budget, ricevute | Owner + legale |
| **Gate S4 — Mobile nativo** | Il bisogno è reale e sostenibile? | Criteri del documento 05 soddisfatti; API upload riprendibile; budget store | Product owner |
| **Gate S5 — Organizzazioni** | Esiste un cliente istituzionale con requisiti chiari? | Nuovo documento; contratti/DPA; ruoli e fatturazione | Owner |

```mermaid
flowchart LR
  S0[S0\ndecisioni + benchmark] --> S1[S1\ncore + PWA pilota]
  S1 --> P[S1 pilota interno]
  P --> S2[S2\nPWA di studio]
  S2 --> S3[S3\npagamenti + AI opt-in]
  S2 --> S4[S4\nmobile nativa se gate]
  S3 --> S5[S5+ organizzazioni]
  S4 --> S5
```

Le frecce non significano “tutto finito prima di iniziare”: alcune attività (sicurezza, test, accessibilità) sono continue. I pagamenti non sono un prerequisito del pilota a invito; l’AI non è un prerequisito di nulla. La GPU propria (se mai) viene solo dopo un benchmark che dimostri il risparmio.

## 4. Primo incremento consigliato (dopo Gate 0)

Ordine per ridurre rischio, non per numero di schermate:

1. **Benchmark e decisione provider** (WP-1) — senza sapere costo/qualità non si decide nulla.
2. **Scheletro staging WP-2** — bucket privato, DB, coda, secret, una pagina di health; esiste già OpenAPI.
3. **Auth + quota API + upload/job worker** con provider finto: il test end-to-end API da OTP a `done` è il primo vero traguardo.
4. **PWA minima** (OTP, upload, job, sessione) e test E2E di un utente; dopo export, delete, accessibilità.
5. **Sicurezza/costi/SLO**: IDOR, log marker, purge, carico e budget; solo allora inviti.

Non si costruisce prima l’app nativa, il checkout o l’AI generativa: sono i pezzi che dipendono da dati di pilota e da decisioni legali. L’ordine dell’[analisi](../../docs/ANALISI_ONLINE_SERVER_MOBILE.md) resta valido: benchmark → prototipo web → quota/pagamenti web → mobile → GPU solo se serve → AI/API pubblica.

## 5. Criticità, rischi e mitigazioni

| Rischio | Impatto | Probabilità iniziale | Mitigazione nel piano |
|---|---|---|---|
| Il costo STT cresce più del ricavo | alto | media | WP-1, budget/circuit breaker, quote, prezzo da testare, provider scelto su costo/ora reale |
| Trattamento dati di terzi senza base giuridica | alto | media | DPIA, dichiarazione diritti, DPA, niente dati reali prima di Gate 0, consulenza legale |
| La qualità italiana del provider è scarsa | alto | media | benchmark 10–20 lezioni, due modalità, feedback, non aprire il pilota se sotto soglia |
| Cross-tenant / link pubblico per errore | critico | bassa | test IDOR per ogni risorsa, bucket privato, scadenza URL, pen test, log accessi |
| Fallimenti e retry duplicano job/addebiti | alto | media | ledger transazionale, idempotenza DB, unique provider id, reconciliation, test caos |
| Audiocloud retention piena di dati dimenticati | alto | media | job di pulizia, metriche/alert purge, verifica con marker, backup policy coerente |
| App nativa troppo presto | medio | alta | gate S4 e criterio “PWA non basta” documentato |
| Pagamenti/IAP e IVA più complicati del previsto | medio | media | consulente fiscalista, checkout web prima, niente IAP nel pilota |
| Provider esterno cambia prezzi/limiti | medio | media | clausola di uscita, adattatore disaccoppiato, export e migrazione |
| Costi cloud fissi superiori al pilota | medio | media | niente GPU all’inizio, budget mensile, ambiente staging spento quando non serve |
| Supporto e incidenti assorbono tempo | medio | media | runbook, limiti pilota, inviti, documentazione, nessuna promessa di uptime enterprise |
| Offline peggiora per effetto del cloud | alto | bassa | test desktop senza rete come gate, nessuna dipendenza obbligatoria |

## 6. Dipendenze esterne da attivare per tempo

- Legale/DPO/commercialista: informativa, DPIA, DPA, base giuridica, IVA/recesso, eventuale nomina titolare.
- Fornitori: cloud UE, STT (API key e contratto), email transazionale, payment provider (solo S3), LLM (solo S3), supporto/incidenti.
- Dominio e caselle: non usare `sbobina.example` in produzione; registrare il dominio e caselle di sicurezza.
- App store: account Apple/Google e policy (solo S4).
- Budget di prova con lezioni reali: serve l’autorizzazione dei docenti/partecipanti e non deve creare obblighi non voluti.
- Un referente umano per supporto/privacy durante il pilota; senza questo non si apre agli utenti esterni.

## 7. Definition of Ready / Done

**Ready per implementare una slice** quando: decisioni collegate chiuse o esplicitamente sospese; requisiti con ID e criteri di test; OpenAPI aggiornato; rischi privacy/costi valutati; ambiente di test disponibile; feature flag/rollback definito.

**Done per una slice** quando: codice in main con review; CI verde (unit/contract/integration/security); E2E del percorso; test di autorizzazione; OpenAPI/documenti aggiornati; log/metriche senza contenuti; accessibilità verificata; runbook e alert; nessun dato reale nei test; feature flag; demo/feedback registrati; issue di follow-up tracciate.

## 8. Immediate next actions (se il proprietario approva la bozza)

1. Scegliere D-01/D-02/D-04 e confermare il pubblico adulto UE/Italia; nominare un responsabile privacy.
2. Chiedere 3 preventivi/stime al team dopo la lettura di questa cartella; usare il WP come WBS.
3. Lanciare il benchmark STT con 10–20 lezioni autorizzate e un budget massimo; registrare i risultati senza contenuti.
4. Aprire un ADR per stack e provider; preparare DPA/DPIA iniziale.
5. Prima di qualsiasi coding: un test di integrazione con provider finto, quota e idempotenza; l’API è già qui.

Nessuna di queste azioni è già stata fatta: questa bozza non modifica l’app offline, non crea risorse cloud e non invia dati a fornitori. Lo stato del task resta **specifiche create, implementazione non iniziata**.
