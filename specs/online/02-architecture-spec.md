# 02 — Specifica di architettura

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [prodotto](01-product-spec.md), [API](03-api-spec.md), [dati](04-data-model-spec.md), [sicurezza](06-security-privacy-spec.md), [qualità](07-quality-rollout-spec.md).

## 1. Vincoli e decisioni architetturali

- **A-01 Deselezionabile.** Il servizio online è un deploy separato. Nessuna richiesta del desktop offline deve dipendere da esso; il desktop non deve esporre la sua API locale a Internet.
- **A-02 Un solo contratto pubblico.** PWA e app nativa parlano con lo stesso API `/v1`; nessuna logica di business critica vive solo nel client.
- **A-03 Elaborazione asincrona.** Upload → coda → worker → provider di trascrizione. Le richieste HTTP non restano aperte per la durata della trascrizione.
- **A-04 Dati in UE.** Per il pilota storage, database, code, log e backup restano in una regione UE; i subfornitori sono elencati e contrattualizzati prima di dati reali (D-02).
- **A-05 Nessun contenuto nei log.** ID, durate, conteggi e codici errore possono essere registrati; audio, testo, titoli, tag, email e nomi file non devono comparire in log, metriche o trace.
- **A-06 Idempotenza end-to-end.** Retry di upload, creazione job, webhook del provider e notifiche non devono duplicare job, addebiti o righe di trascrizione.
- **A-07 Economia misurabile.** Ogni job registra costo stimato/consuntivato per provider e secondi audio, così il prezzo non è una scommessa.
- **A-08 Nessun lock-in.** I dati sono esportabili in formati aperti; il database e l’object storage devono essere sostituibili senza riscrivere il prodotto.

La tabella seguente è una **proposta di riferimento**, non un vincolo di fornitore. Ogni cambio va motivato in un ADR.

| Area | Baseline proposta | Perché |
|---|---|---|
| API | Python 3.12+, FastAPI, Pydantic; OpenAPI generato/controllato in CI | riuso delle competenze e dei modelli del progetto locale; contratto tipizzato |
| Web/PWA | TypeScript, framework web con build statica; host su CDN/o hosting statico | prima esperienza web, installabile, stessa UI per desktop e telefono |
| Database | PostgreSQL gestito, UTC, migrazioni versionate | transazioni per quote, indici, full-text opzionale |
| Coda | coda gestita o Redis/SQS compatibile; worker separati | retry, visibilità, scalabilità indipendente |
| Object storage | S3-compatible nella UE, URL firmati, versioning/cifratura gestiti | upload diretti, audio fuori dal DB |
| Worker | processi/container dedicati, minor privilegio, lease e heartbeat | isolamento dall’API e dai segreti |
| Identità | email OTP; access token breve + refresh ruotato | meno password da gestire; OAuth in seguito |
| Pagamenti | checkout web (fornitore da scegliere) | niente commissione store nel pilota |
| Notifiche | email transazionale e opzionalmente Web Push | consenso separato, nessun canale obbligatorio |
| Deploy | container/immagine immutabile, IaC, ambienti dev/staging/prod separati | riproducibilità e rollback |

## 2. Vista dei componenti

```mermaid
flowchart LR
  subgraph Clienti
    P[PWA / browser]
    M[App nativa\nfase S4]
    D[Sbobina desktop offline\nnessuna dipendenza]
  end
  subgraph Piattaforma["Piattaforma cloud (UE, pilota)"]
    EDGE[CDN + WAF / reverse proxy]
    API[API /v1\nFastAPI]
    AUTH[Autenticazione\nemail OTP + token]
    DB[(PostgreSQL)]
    OBJ[(Object storage\nupload, audio, export)]
    Q[[Coda job]]
    W[Worker di trascrizione]
    WAI[Worker AI / studi\nfase S3, feature flag]
    NOT[Email / push]
    ANA[Log, metriche, trace\nsenza contenuti]
  end
  TP[Provider trascrizione\nAPI esterna, D-01]
  LLM[Provider LLM\nsolo con consenso, S3]
  P -->|HTTPS| EDGE
  M -->|HTTPS| EDGE
  EDGE --> API
  API --> AUTH
  API --> DB
  API -->|URL firmati| OBJ
  API --> Q
  Q --> W
  Q --> WAI
  W --> OBJ
  W --> TP
  W --> DB
  WAI --> LLM
  WAI --> DB
  API --> NOT
  API --> ANA
  W --> ANA
  D -. pacchetto .zip / export .- P
  P -->|PUT diretto firmato| OBJ
```

Il desktop non compare come chiamante: può solo scambiare file esportati/importati (fase successiva), restando pienamente funzionante senza la piattaforma.

### Responsabilità

| Componente | Fa | Non fa |
|---|---|---|
| CDN/WAF | TLS, limiti volumetrici, caching asset statici, protezione base | non prende decisioni di quota o autorizzazione |
| API | autenticazione, autorizzazione per riga, validazione, quote, CRUD, URL firmati | non scarica/trascrive l’audio nella richiesta HTTP |
| Auth | OTP, token, sessioni, revoca | non conserva password; non manda contenuti a analytics |
| Worker | normalizza audio, chiama il provider, salva segmenti, riconcilia quote | non serve richieste utente; non ha permessi ampi sul DB |
| Object storage | conserva originali, normalizzati temporanei, export | non è pubblico e non elenca oggetti a utenti |
| Coda | distribuisce job, visibilità, retry | non contiene il testo della trascrizione |
| Provider esterno | trascrizione (e, se attivato, elaborazione LLM) | non riceve più dati del necessario; non è usato per training |
| Osservabilità | log strutturati, metriche, avvisi, costi | non registra audio/testo/titoli/email |

## 3. Flusso principale: upload → job → sessione

```mermaid
sequenceDiagram
  autonumber
  participant C as PWA
  participant A as API
  participant O as Object storage
  participant Q as Coda
  participant W as Worker
  participant P as Provider STT
  participant D as DB

  C->>A: POST /v1/uploads (nome, byte, tipo)
  A->>D: crea upload (scadenza 1 h)
  A-->>C: upload_id + URL PUT firmato (15 min)
  C->>O: PUT audio (HTTPS, nessuna credenziale cloud)
  C->>A: POST /v1/uploads/{id}/complete
  A->>O: verifica dimensione/hash/oggetto
  A-->>C: upload pronto
  C->>A: POST /v1/jobs {upload_id, qualità}
  A->>D: verifica quota, riserva secondi, crea job
  A->>Q: accoda job_id
  A-->>C: 202 queued
  W->>Q: preleva job (lease)
  W->>O: scarica l'upload
  W->>W: normalizza (ffmpeg, 16 kHz mono WAV)
  W->>P: submit con richiesta minima
  P-->>W: job provider id
  loop polling provider (backoff)
    W->>P: stato/risultato
  end
  P-->>W: segmenti + durata
  W->>O: salva audio normalizzato (secondo retention)
  W->>D: transazione: sessione, segmenti, job done, quota
  C->>A: GET /v1/jobs/{id} (polling o SSE)
  A-->>C: done + session_id
  C->>A: GET /v1/sessions/{id}
  A-->>C: trascrizione + URL audio firmato
```

**Regole del flusso**

1. La creazione del job richiede un upload posseduto dall’utente e `complete`. Un upload non verificato non parte.
2. La quota si **riserva** in transazione prima di accodare; il job non può essere accodato se la riserva fallisce. Alla fine si conguaglia la durata reale; sui job falliti/annullati la riserva si rilascia.
3. Il worker deve essere idempotente: se riceve due volte lo stesso `job_id`, non crea due sessioni/addebiti. L’unicità di `(job_id, attempt_no)` e di `provider_job_id` è un vincolo DB.
4. Una transizione `processing → done` avviene in un’unica transazione DB con segmenti; nessuno stato `done` senza trascrizione persistita. Un eventuale crash dopo il provider ma prima del commit viene recuperato dallo stesso job/provider id, non da un nuovo addebito.
5. L’audio normalizzato serve per riproduzione e coerenza; l’originale può essere rimosso secondo la retention, ma il trascritto resta.
6. Per `done` il polling è il canale obbligatorio di aggiornamento; SSE/webhook aggiuntivi non sono un requisito del primo taglio.

## 4. Macchina a stati del job

```mermaid
stateDiagram-v2
  [*] --> queued: job creato + quota riservata
  queued --> processing: lease del worker
  queued --> canceled: cancello prima dell'avvio
  processing --> done: trascrizione salvata + quota conguagliata
  processing --> failed: errore definitivo
  processing --> canceled: annullamento best-effort
  processing --> queued: lease scaduto (retry)
  failed --> queued: retry esplicito (stesso job_id)
  done --> [*]
  failed --> [*]
  canceled --> [*]
```

| Stato | Significato | Azioni possibili |
|---|---|---|
| `queued` | Accettato, in attesa di worker | cancel; cancellare upload prima dell’avvio |
| `processing` | Worker legato con lease; `stage` e `progress` aggiornati | cancel (best effort); lettura stato |
| `done` | Segmenti persistiti e quota conguagliata | leggere/esportare/cancellare la sessione |
| `failed` | Errore definitivo; quota rilasciata | leggere codice errore, retry esplicito con lo stesso upload |
| `canceled` | Annullato; nessun addebito | nessuno (si può creare un nuovo job) |

**Regole di esecuzione**

- Lease del worker con heartbeat ogni 30 s; scadenza di default 5 min. Un job `processing` con lease scaduto torna in coda solo se il provider non ha già prodotto un risultato associato.
- Retry automatici massimi: 3 tentativi per errori transitori del provider/rete, con backoff esponenziale e jitter. Errori di input (formato/durata/lingua) non si ritentano.
- Timeout massimo job: configurabile per durata, non oltre 6 ore; oltre, `failed` con codice `JOB_TIMEOUT`.
- Cancellazione: marca `canceled` in DB e tenta il cancel al provider; se il provider non lo supporta, il risultato viene scartato e non addebita. Il job non torna `done`.
- `progress` è una stima (0–100) e non un contratto preciso: il client non deve usarlo per calcoli di fatturazione.
- Il `stage` è uno di `queued`, `downloading`, `normalizing`, `transcribing`, `diarizing`, `finalizing`; il client mostra un testo semplice.
- La durata dell’audio per il conguaglio è quella misurata dal server dopo normalizzazione, non l’eventuale metadato del client.

## 5. Quote, consumo e concorrenza

- Unità di misura: **secondi audio** interi, arrotondati per eccesso solo al secondo. I minuti di piano sono configurazione, non unità di misura.
- `usage_periods` contiene `included_seconds`, `used_seconds`, `reserved_seconds`; la riserva usa una riga in transazione con lock e controlla il saldo.
- Al termine: `reserved−=stima`, `used+=durata_reale`; un eventuale eccesso di riserva viene rilasciato. Il ledger append-only registra `reserve`, `settle`, `release`, `grant`, `refund` senza contenuti.
- I job falliti o annullati non consumano; il costo del fornitore viene comunque registrato in metriche di costo interno.
- Limite di concorrenza per utente (proposta: 2 job attivi nel pilota), rate limit per IP/utente (vedi API). Il limite globale protegge il budget.
- Il worker non decide da solo il prezzo: legge i secondi e scrive il consumo. Cambiamenti di piano/prezzo richiedono migrazione/ledger, non update retroattivi.
- Se un pagamento fallisce: il piano scade al termine del periodo pagato, i dati restano leggibili; si può esportare o cancellare. Nessun blocco dell’accesso ai dati per mancato rinnovo.

## 6. Storage, sicurezza dei dati e ciclo di vita

| Tipo | Luogo | Cifratura | Ciclo di vita |
|---|---|---|---|
| Upload originale | bucket UE, prefisso per utente | TLS in transito; server-side at rest | cancellato subito su richiesta; altrimenti secondo retention (default 30 gg dall’elaborazione) |
| Audio normalizzato (WAV/Opus) | bucket UE | at rest | stessa retention; il trascritto non dipende da esso |
| Trascrizione e segmenti | PostgreSQL | at rest + backup cifrati | finché utente/sessione non cancella |
| Export ZIP | bucket temporaneo | at rest | link firmato 24 h, oggetto cancellato dopo 24 h |
| Log/telemetria | piattaforma log UE | at rest | 30 giorni, senza contenuto |
| Backup DB | snapshot cifrati UE | KMS | 35 giorni per il pilota; il ripristino viene testato |
| Chiavi/provider secret | secret manager | KMS/HSM | ruotate; nessuna chiave nel client o repository |

- Chiavi oggetto opache (UUID/nanoid); l’oggetto non è raggiungibile senza URL firmato. Il prefisso e i metadati non contengono email/nome file originale se non strettamente necessario.
- URL firmati: upload 15 min, playback 10 min, export 24 h. Nessuna lista pubblica del bucket.
- Il DB è la fonte di verità sullo stato. Gli oggetti orfani vengono trovati da un job di riconciliazione (dry-run in staging; delete solo dopo verifica).
- La cancellazione account è un job con stato e audit: accesso bloccato subito; purge DB/oggetti/export; backup residui entro 35 giorni. Vedi [06-security-privacy-spec.md](06-security-privacy-spec.md).
- Nessun contenuto viene indicizzato da motori esterni; nessun analytics di testo/titoli.

## 7. Provider di trascrizione: contratto e resilienza

L’integrazione passa da un adattatore con le stesse operazioni concettuali per ogni fornitore:

```text
submit(audio_url_firmato, lingua, qualità, diarizzazione) -> provider_job_id
poll(provider_job_id) -> {status, segments?, duration?, language?, error?}
cancel(provider_job_id) -> ok | non_supportato
```

- L’adattatore non deve esporre la URL firmata nei log. Si preferisce upload diretto del file al provider o una URL firmata con TTL minimo e uso singolo.
- Il provider riceve solo l’audio/il testo necessari; nessuna email, nome utente o cronologia.
- Contratto: DPA, regione UE, nessun training sui dati, retention breve e configurabile; se manca uno di questi requisiti non si usa con dati reali.
- Errori classificati: `transient` (rete, 429, 5xx), `permanent` (input non valido), `provider_misconfigured` (chiave/quota), `budget_exceeded`. Solo i transient si ritentano.
- Budget: limite giornaliero/mensile configurabile; superato, i nuovi job restano in coda o sono respinti con messaggio chiaro, mai costi illimitati.
- Benchmark S0: qualità italiana (errori su nomi/numeri), costo/ora, latenza, limiti, residenza, clausole; si scelgono due provider se il costo lo consente e si implementa fallback solo se testato. Un fallback non deve duplicare l’addebito.

## 8. AI generativa e studi (S3, dietro feature flag)

- Un job di arricchimento è separato dal job di trascrizione; richiede consenso esplicito e (se attivo) credito dedicato. Non si esegue automaticamente dopo la trascrizione senza opt-in.
- Input: solo i segmenti necessari (ad esempio la trascrizione, non l’audio) e la lingua. Output JSON validato; i riferimenti a segmenti devono esistere; se non validi, il risultato viene scartato o rielaborato secondo un limite di tentativi.
- Salvare provenienza (modello/fornitore/classe, data, prompt version) e consentire all’utente di accettare/modificare o tornare alla versione euristica. Niente “luogo comune” presentato come contenuto della lezione: le domande curate devono citare un segmento reale.
- Un annullamento AI deve fermare l’addebito e non salvare output parziali come definitivi.
- L’addestramento sui dati è vietato per contratto; l’accesso umano del provider deve essere limitato al minimo previsto dal DPA.
- Questo blocco non deve essere disponibile o necessario per usare trascrizione, studio offline o export.

## 9. Ambienti, deploy e configurazione

| Ambiente | Dati | Scopo |
|---|---|---|
| `dev` | solo sintetici; mai copie di produzione | sviluppo locale/container |
| `staging` | sintetici anonimizzati; provider in sandbox o budget basso | test E2E, carico, migrazioni |
| `prod` | utenti del pilota | servizio reale, accesso limitato |

- Configurazione tramite variabili/secret manager; `.env` mai committato. Chiavi diverse per ambiente, rotazione documentata.
- Build riproducibili e immagini firmate/digest; migrazioni database versionate, compatibili “expand→migrate→contract”.
- Feature flag per: diarizzazione, AI enrichments, pagamenti, PWA install prompt, app nativa. Flag auditati; un flag non può cancellare dati.
- Deploy: rollback immagine precedente e reverse migration compatibile. Il worker e l’API possono essere rilasciati separatamente; non cambiare schema in modo incompatibile allo stesso tempo.
- Backup: PostgreSQL PITR/se quotidiano cifrato; object storage versioning per la retention; ripristino di prova almeno trimestrale. Obiettivi pilota: RPO ≤24 h, RTO ≤8 h, da confermare con D-02.
- Ambienti separati anche per code, bucket, chiavi e email di test (nessuna email reale in staging).

## 10. Riconciliazione, guasti e manutenzione

| Situazione | Rilevamento | Risposta |
|---|---|---|
| Provider lento/giù | timeout/poll, error rate, queue age | retry con backoff; messaggio “stiamo riprovando”; nessun nuovo addebito |
| Worker morto a metà | lease scaduto | un altro worker riprende; provider id/idempotenza evitano duplicati |
| Job bloccato in coda | dashboard coda >SLO | alert; pausa nuovi job per budget; diagnosi |
| Upload non completato | oggetto mancante/abbandonato | uploads scadono; purge dopo 24 h; nessun job/addebito |
| Risultato provider duplicato | unique provider_job_id | scarta duplicato, non riscrive segmenti né ledger |
| Cancellazione fallita | job di purge in errore | retry con backoff, alert, verifica manuale con ticket; mai “cancellato” senza prova |
| Esaurimento quota provider | error code, budget metric | circuit breaker e pausa job; alert; nessun addebito utente |
| Backup/ripristino | test trimestrale | ripristinare in staging, verificare integrità senza contenuti reali |

## 11. Interoperabilità con il desktop (non MVP)

- Nessuna API locale del desktop viene esposta online. Nessun desktop deve essere raggiungibile per avviare l’online.
- Futura importazione di un `sbobina-share` ZIP o export JSON: validare schema/versione, non eseguire HTML/JS, non fidarsi di percorsi o id del pacchetto; creare nuova entità. Il comportamento esistente di `app/share.py` (id nuovo, whitelist dei campi, limiti) è il riferimento concettuale, non un permesso a pubblicare dati locali.
- Un’eventuale sincronizzazione bidirezionale richiede versionamento/merge e la risoluzione dei conflitti: non introdurla come “upload automatico” senza un documento dedicato.

## 12. ADR minimi da produrre in S0

1. `ADR-001` — stack API/database/queue e fornitori cloud, con motivazione costi/competenze.
2. `ADR-002` — provider di trascrizione scelto dopo benchmark + piano fallback.
3. `ADR-003` — autenticazione: OTP email, token e storage lato browser/mobile.
4. `ADR-004` — strategia PWA e trigger per app nativa; framework scelto solo se si attiva S4.
5. `ADR-005` — conservazione, regione e cifratura; DPA/subfornitori approvati.
6. `ADR-006` — provider LLM, prompt/validation e costi (solo se si attiva S3).
