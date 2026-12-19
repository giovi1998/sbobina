# 06 — Sicurezza, privacy e conformità

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [prodotto](01-product-spec.md), [architettura](02-architecture-spec.md), [dati](04-data-model-spec.md), [API](03-api-spec.md).

> Questo documento è un requisito tecnico/organizzativo, **non un parere legale**. Prima di trattare dati reali servono revisione legale/DPA, DPIA e decisioni sul titolare del trattamento. Le citazioni normative vanno verificate con un professionista.

## 1. Asset e modelli di minaccia

| Asset | Perché è critico | Minacce principali |
|---|---|---|
| Audio e trascrizioni | contengono lezioni, voci di terzi, possibili dati personali o di salute | accesso cross-tenant, link pubblico, log, backup dimenticati, fornitore esterno |
| Token e segreti | accesso all’account e ai dati | XSS, token in localStorage/log, phishing OTP, riuso refresh, chiavi nel repo |
| Email/identità | dato personale, enumerazione account | OTP spam, credential stuffing (senza password), riga DB esposta |
| Quote/ledger | abuso economico | doppio addebito, concorrenza, bypass del limite, job senza riserva |
| Pipeline/job | disponibilità e integrità | retry duplicati, worker compromesso, input non validato, provider avvelenato |
| Amministrazione/supporto | accesso ampio | insider, chiavi condivise, sessioni di supporto senza audit |
| Fornitori (STT, LLM, cloud) | trasferimento a terzi | subfornitore senza DPA, training sui dati, regione extra-UE, retention indefinita |

Il modello assume **Internet ostile** e **un client compromesso**: ogni richiesta si autorizza e valida lato server. Il desktop offline non è parte del perimetro di autenticazione online.

## 2. Autenticazione, sessioni, autorizzazione

- **SEC-AUTH-01** Accesso solo email OTP nel pilota; codici 6 cifre, 10 minuti, massimo 5 tentativi, monouso. Hash/HMAC del codice, confronto a tempo costante; nessun codice/OTP nei log.
- **SEC-AUTH-02** Rate limit per email e IP, risposta uniforme su `/auth/otp/request` (anti-enumerazione). Alert su picchi anomali. Blocco temporaneo progressivo, non permanente senza spiegazione.
- **SEC-AUTH-03** Access token ≤15 min; refresh 30 giorni, casuale, ruotato; hash in DB; revoca e logout. Riuso del refresh → revoca della famiglia e notifica di sicurezza.
- **SEC-AUTH-04** Autorizzazione **per oggetto** su ogni endpoint: `user_id` dal token, mai dal corpo/query; un ID altrui dà `404`; test automatici IDOR per job, upload, sessione, export, audio. Admin/supporto solo con ruolo dedicato, MFA, ticket e audit.
- **SEC-AUTH-05** Web: cookie di refresh `HttpOnly; Secure; SameSite=Strict` (o storage sicuro equivalente), access token in memoria; protezione CSRF per le richieste con cookie; CORS con origini esplicite. App: Keychain/Keystore. Nessun token in URL, log, analytics o repository.
- **SEC-AUTH-06** Le modifiche sensibili (cancellazione account, export, cambio email) richiedono sessione valida e conferma all’email verificata; registrare l’evento nell’audit senza contenuto.
- **SEC-AUTH-07** Non esiste impersonazione libera. Un supporto che accede a contenuti deve essere autorizzato dall’utente, con ticket, durata breve e audit; di default non può leggere trascritti.

## 3. Cifratura, rete, storage

- **SEC-CRY-01** TLS 1.2+ (preferire 1.3) su tutti gli endpoint e gli storage; HSTS; certificati gestiti; nessun HTTP in chiaro (eccetto redirect). Nessuna eccezione per il traffico interno tra servizi senza mutuo TLS/rete isolata.
- **SEC-CRY-02** Cifratura a riposo con chiavi gestite dal cloud/KMS per DB, backup, oggetti e storage temporaneo. Segregare le chiavi per ambiente, non committarle, ruotarle documentando.
- **SEC-CRY-03** URL firmati brevi e singolo scopo: upload 15 min, playback 10 min, export 24 h; nessun listing pubblico del bucket; link no-store
  e nessun contenuto in query string. Log del CDN senza query/fragment.
- **SEC-CRY-04** I segreti stanno in un secret manager; il repository contiene solo esempi vuoti. Rotazione periodica e immediata in caso di sospetto. Provider key non condivise fra ambienti.
- **SEC-CRY-05** I backup sono cifrati e testati in ripristino; l’accesso è limitato. Le esportazioni temporanee scadono e vengono cancellate (24 h).

## 4. Privacy by design

- **SEC-PRI-01** **Consenso informato e granulare.** Informativa chiara con: dati trattati, provider e luoghi, finalità, retention, diritti, come cancellare. Base giuridica e informativa da validare con legale/DPO (non decise da questo documento).
- **SEC-PRI-02** **Registrazioni di terzi.** Prima del primo upload/registrazione, dichiarazione esplicita dell’utente di avere titolo/consenso; avviso su voci identificabili e dati sensibili. Consenso versionato con data e provenienza. Se manca, l’online non parte (il desktop resta libero).
- **SEC-PRI-03** **Minimizzazione.** Si raccolgono solo email, preferenze necessarie, audio, trascrizione, metadati tecnici. Niente rubrica, posizione, pubblicità, profiling, fingerprinting o SDK di analytics di terze parti nel pilota. Metriche di prodotto aggregate/minime.
- **SEC-PRI-04** **Retention attuabile.** Audio default 30 gg (7/30/90/0), trascritto fino a cancellazione, log 30 gg, backup 35 gg; l’utente vede la data e può cancellare prima. Il purge è verificato e non è solo un flag.
- **SEC-PRI-05** **Diritti.** Accesso, rettifica, export, cancellazione, opposizione/limitazione e portabilità gestiti via UI e processo documentato; risposta entro i termini di legge, con conferma e identità verificata. Il titolare/DPO decide il processo formale.
- **SEC-PRI-06** **Nessun training.** I contenuti non vengono usati per addestrare modelli né per pubblicità; per i fornitori sono richiesti contratti che lo escludano e retention breve. Eventuali eccezioni richiedono consenso specifico e nuovo documento.
- **SEC-PRI-07** **Accesso umano.** Nessuno legge le trascrizioni per controlli di qualità o supporto senza consenso/ticket; le metriche di qualità usano contenuti sintetici o autorizzati esplicitamente e non vengono salvate nei repository.
- **SEC-PRI-08** **Trasparenza.** Una pagina di stato/dettaglio dice se e dove l’audio è stato inviato (provider/regione) e per quanto resta; l’utente può cancellarlo. Un consenso revocato ferma i trattamenti futuri.

### DPIA e basi giuridiche (da fare prima del pilota)

- Redigere/aggiornare la **DPIA** per trascrizione audio e possibile trattamento di categorie particolari; includere rischi per terzi registrati, minori esclusi dal pilota, trasferimenti, LLM e misure.
- Stilare registro dei trattamenti, nomi/titolare, DPA con ogni fornitore (cloud, STT, email, pagamenti, supporto), elenco subfornitori, regioni di elaborazione e backup.
- Valutare la **base giuridica** dello specifico trattamento e il ruolo del titolare; non basta un “consenso” generico per tutto.
- Verificare obblighi su registrazione di conversazioni e consenso dei partecipanti in Italia/UE; l’app fornisce avvisi ma non garantisce la liceità dell’uso da parte dell’utente.
- Valutare notifica di violazione dati (GDPR: di norma 72 ore) e procedura; nominare un referente interno per la sicurezza.
- Per i pagamenti servono termini, ricevute, IVA, diritto di recesso, rimborsi; documenti separati da questo testo.

## 5. AI generativa (S3)

- **SEC-AI-01** Opt-in separato per finalità (tag/domande/auto-spiegazione/riassunto/esercizi); default off; si può usare l’app senza. La revoca ferma i nuovi invii.
- **SEC-AI-02** Inviare solo i segmenti necessari, non audio/email/identificatori. Indicare nel pannello quale provider/regione e che il testo **esce** dal server; niente “solo locale” ambiguo.
- **SEC-AI-03** Contratto con il provider: niente training, retention breve/zero se disponibile, DPA/regione, subfornitori dichiarati. Se non è possibile, non si attiva con dati reali.
- **SEC-AI-04** Output JSON validato; riferimenti ai segmenti devono esistere; niente diagnosi/consigli legali o clinici automatici. L’output è una proposta etichettata, modificabile e non un fatto verificato.
- **SEC-AI-05** Logging: nessun prompt/testo in chiaro; `input_digest` non reversibile, token/costo misurati. Retention output secondo la sessione; nessun training.
- **SEC-AI-06** Budget massimo e circuit breaker per provider/utente; errore o crediti finiti non devono mai bloccare la lettura offline o le funzioni non-AI.
- **SEC-AI-07** Se si usa un modello locale, i requisiti di questa sezione si applicano solo ai dati che escono; niente mistificazione sul tipo di elaborazione.

## 6. Sicurezza applicativa

- Validazione/encoding di input, header di sicurezza, CSP senza `unsafe-eval` in produzione, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` minimale. Nessun HTML dell’utente renderizzato come markup attivo; sanitizzare titoli/tag e esportazioni.
- Upload: verifica MIME per magic bytes **e** decodifica ffmpeg in sandbox; limiti dimensione/durata; rifiuto di archivi/documenti arbitrari (l’upload audio non è un archivio ZIP); nessuna esecuzione di metadati. File temporanei con nome casuale e permessi minimi.
- Worker: container non-root, filesystem read-only per quanto possibile, rete in uscita allowlist verso provider/DB/coda, nessun accesso alla rete pubblica in ingresso. Segreti iniettati a runtime e non stampati.
- SSRF: nessun URL fornito dall’utente scaricato dal server. Solo oggetti in bucket e provider con endpoint configurati.
- Iniezione SQL: query parametrizzate; ORM/validazione; test. XSS: React/Vue escaping di default, CSP; niente `dangerouslySetInnerHTML` su contenuto non fidato.
- Dipendenze: lock file, Dependabot/Renovate, secret scanning, SAST e software composition analysis in CI; bloccare segreti e dipendenze critiche. SBOM per release.
- Infrastruttura: rete privata per DB/coda/worker, security group minimi, accesso amministrativo con MFA/SSO, niente SSH con password, log di audit, patch regolari. Segregazione dev/staging/prod.
- Abuso: rate limit, quota, max job concorrenti, blocco upload di file enormi/durata eccessiva, verifica hash/timeouts; nessuna rilevazione biometrica del contenuto.
- La gestione del supporto non può scaricare audio/trascrizioni senza procedura; screenshot di debug con dati reali vietati nel repo/ticket.

## 7. Osservabilità senza contenuti

- Log JSON con request_id, route normalizzata, status, durata, ID opachi; **mai** body, query con segreti, email, titolo, nome file, trascrizione, audio, token.
- IP: non necessario per la funzionalità; se serve anti-abuso, hash con chiave e retention breve. Preferire contatori aggregati.
- Metriche: job avviati/riusciti/falliti, coda, latenze, costi per provider, errori auth, uso quota; nessun testo/time-stamp di contenuto che permetta di ricostruire una lezione.
- Trace distribuito con sampling; attributi limitati a ID e route. Nessun trace di payload.
- Alert: aumento error rate OTP, fail rate job, coda in ritardo, budget provider, errori purge, accessi amministrativi anomali. Runbook con contatto interno.

## 8. Incidenti, fornitori e continuità

- Procedura incident response: rilevare, contenere, valutare dati coinvolti, notificare responsabile/legale, informare utenti se richiesto, correggere, fare post-mortem senza contenuto nei documenti pubblici. Conservare evidenza con accesso ristretto.
- Notifica violazione a autorità e interessati nei termini applicabili (GDPR di norma 72 ore per l’autorità) è responsabilità del titolare; questo documento fornisce il supporto tecnico.
- Valutazione fornitori: DPA, subfornitori, regione, sicurezza, uptime, certificazioni, clausole no-training, limiti di responsabilità, exit strategy e cancellazione a fine contratto.
- Continuità: RPO/RTO del pilota (24 h/8 h) da confermare; ripristini di prova trimestrali; non ripristinare dati eliminati dopo la finestra di backup; documentare esito.
- Fine rapporto con un fornitore: export/eliminazione dei dati, migrazione provider STT validata da test, rotazione chiavi; nessun dato reale in ambienti di test.
- Una data breach o accesso cross-tenant sospetto blocca il lancio; non si “aggiusta dopo”.

## 9. Criteri di accettazione sicurezza (gate)

- [ ] Nessun test IDOR fallito su job, sessioni, upload, export, audio; accesso anonimo respinto.
- [ ] Nessun segreto nel repository (anche storia Git) né nei log; secret scanning attivo.
- [ ] Ricerca log/metriche su testo/audio/titolo/email → zero risultati nei test.
- [ ] Refresh ruotato/revocato; riuso revoca la famiglia; logout efficace; token non in localStorage.
- [ ] Rate limit OTP/upload/job operativi; flusso di abuso segnalato e bloccato.
- [ ] Upload malevolo/corrotto/oversize rifiutato senza crash; URL scaduto non utilizzabile; bucket non pubblico.
- [ ] Purge audio/sessione/account testato con verifica su DB+oggetti+export+cache; backup residui entro la finestra dichiarata.
- [ ] Consensi versionati (informativa, terzi, AI) e revoca efficaci; niente AI senza opt-in.
- [ ] DPA/DPIA/subfornitori/regione approvati prima di dati reali; piano incident response approvato.
- [ ] Dipendenze/segreti: nessun blocco critico o alto non mitigato prima della release pubblica.
