# 04 — Specifica del modello dati e della conservazione

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Riferimenti: [architettura](02-architecture-spec.md), [API](03-api-spec.md), [privacy](06-security-privacy-spec.md). Le tabelle sono un modello logico, non DDL definitivo; le migrazioni reali vivranno nel codice.

## 1. Regole comuni

- Tutti i timestamp sono `timestamptz` in UTC; l’API li serializza in ISO 8601 con `Z`.
- Gli ID pubblici sono opachi e non sequenziali (prefissi leggibili: `usr_`, `upl_`, `job_`, `ses_`, `seg_`, `exp_`); nessun ID autoincrementale esposto.
- Ogni riga di contenuto ha `user_id` (o un percorso che lo eredita) e l’accesso applicativo **DEVE** filtrare per il proprietario autenticato. La protezione non può dipendere solo dalla UI.
- Testi: `title` ≤ 200 caratteri; `subject` ≤ 80; ogni tag ≤ 32 caratteri, massimo 20 tag; `segments.text` ≤ 5.000 caratteri per riga; il contenuto non viene mai messo in log.
- In DB i secondi audio sono interi (`duration_seconds`, `start_ms`, `end_ms`); l’API espone i tempi in secondi decimali coerenti con `start`/`end` del desktop, ricavandoli dai millisecondi.
- Le cancellazioni sono **logiche** per il minimo necessario (tombstone/stato) e **fisiche** tramite job di purge; una richiesta “elimina” dalla UI interrompe subito l’accesso. Nessuna cancellazione è dichiarata completata senza un esito verificabile.
- I payload JSON delle funzioni di studio (S3) sono versionati con `schema_version` e validati prima del salvataggio.

## 2. Diagramma entità-relazioni (semplificato)

```mermaid
erDiagram
  USERS ||--o{ AUTH_SESSIONS : has
  USERS ||--o{ OTP_CHALLENGES : requests
  USERS ||--o{ UPLOADS : owns
  USERS ||--o{ JOBS : owns
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ USAGE_PERIODS : has
  USERS ||--o{ USAGE_EVENTS : generates
  USERS ||--o{ CONSENTS : gives
  USERS ||--o{ EXPORTS : requests
  UPLOADS ||--o| JOBS : input
  JOBS ||--o{ JOB_ATTEMPTS : attempts
  JOBS ||--o| SESSIONS : produces
  SESSIONS ||--o{ SEGMENTS : contains
  SESSIONS ||--o{ SESSION_ASSETS : stores
  SESSIONS ||--o{ STUDY_ARTIFACTS : enriches
  SESSIONS ||--o{ SHARE_LINKS : optional
  USERS ||--o{ AUDIT_LOG : action
```

Le entità `SHARE_LINKS`, `STUDY_ARTIFACTS` e `AI_REQUESTS` sono pianificate per fasi successive; non sono nel primo OpenAPI. Non esistono organizzazioni/ruoli nel pilota.

## 3. Entità principali

### `users`

| Campo | Tipo | Note |
|---|---|---|
| `id` | text, PK | `usr_…` |
| `email` | text, unico normalizzato (lowercase/trim) | dato personale; non mostrare nei log |
| `email_verified_at` | timestamptz | valorizzato solo dopo OTP |
| `locale` | text | default `it`; abilità futuro `en` |
| `audio_retention_days` | smallint | 7, 30, 90 o 0 = fino a cancellazione; default 30 |
| `status` | enum | `active`, `deletion_pending`, `deleted` |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | soft delete; purge a parte |
| `last_seen_at` | timestamptz | facoltativo, aggiornato con granularità giornaliera |

### `auth_sessions` / `otp_challenges`

- `auth_sessions`: `id`, `user_id`, `refresh_token_hash` (SHA-256 del token casuale, mai il token in chiaro), `expires_at`, `revoked_at`, `rotated_from`, `user_agent_summary` minimizzato, `created_at`, `last_used_at`, `ip_hash` opzionale. Rotazione del refresh: al primo uso valido si emettono nuovi access+refresh e si revoca il precedente; riuso di un token ruotato = revoca della famiglia e allerta.
- `otp_challenges`: `id`, `email_hash` o email cifrata/limitata, `code_hash` (HMAC con chiave server, non hash semplice), `expires_at` (10 min), `attempt_count` (max 5), `max_attempts`, `consumed_at`, `created_at`, `request_ip_hash`. Non si conserva il codice in chiaro. Scadenza e tentativi vanno verificati in transazione.

### `uploads`

| Campo | Tipo | Note |
|---|---|---|
| `id` | text, PK | `upl_…` |
| `user_id` | FK | proprietario |
| `object_key` | text, unico | nome opaco; nessun path utente |
| `original_filename` | text | facoltativo/mascherato; non nei log |
| `content_type`, `byte_size`, `sha256` | text/int | verificati quanto possibile lato server |
| `status` | enum | `awaiting_upload`, `uploaded`, `consumed`, `expired`, `deleted` |
| `expires_at` | timestamptz | link/upload non completato: 1 h; dopo il complete la scadenza è quella della retention |
| `created_at`, `completed_at` | timestamptz | |

Un upload è utilizzabile solo da `user_id` proprietario; `complete` verifica esistenza, dimensione massima, tipo e (se fornito) hash. Un upload può alimentare al massimo un job di trascrizione riuscito; gli altri job falliti/annullati restano tracciati.

### `jobs` e `job_attempts`

`jobs`: `id`, `user_id`, `upload_id`, `status` (`queued|processing|done|failed|canceled`), `stage`, `progress` 0–100, `quality` (`fast|balanced|accurate`), `language` (`it` nel pilota), `diarization` bool, `attempt_count`, `max_attempts`, `reserved_seconds`, `charged_seconds` nullable, `error_code`, `error_user_message` (messaggio breve, senza contenuto), `provider_code` interno, `created_at`, `started_at`, `finished_at`, `lease_expires_at`, `idempotency_key`. L’API espone `session_id` ricavandolo da `sessions.job_id`; non è una seconda colonna duplicata.

- Vincoli: `CHECK (progress BETWEEN 0 AND 100)`, `UNIQUE (user_id, idempotency_key)` per le creazioni idempotenti, `UNIQUE (provider_job_id)` in `job_attempts` quando non null.
- `job_attempts`: `id`, `job_id`, `attempt_no`, `worker_id` (o hash), `provider`, `provider_job_id`, `status`, `started_at`, `finished_at`, `error_class` (`transient|permanent|provider_misconfigured|budget_exceeded|canceled`), `duration_ms`, contatori di costo. Non contiene trascrizioni.
- Un job `done` DEVE avere una `sessions` associata e segmenti; un job `failed`/`canceled` DEVE avere la riserva rilasciata (o il ledger che lo dimostra).

### `sessions` e `segments`

`sessions`: `id`, `user_id`, `job_id` unico, `title` (default “Sbobina del <data>” o nome file ripulito), `subject` nullable, `tags` text[], `language`, `quality`, `duration_seconds`, `transcript_status` (`ready`), `audio_status` (`available|expired|deleted|not_stored`), `audio_expires_at` nullable, `created_at`, `updated_at`, `deleted_at` nullable.

`segments`: `id`, `session_id`, `ordinal` (univoco per sessione), `start_ms`, `end_ms`, `text`, `speaker_label` nullable (fase diarizzazione), `confidence` nullable (se il provider la fornisce; non usarla come garanzia), `words_json` nullable per evidenziazione temporizzata. Vincoli: `start_ms >= 0`, `end_ms >= start_ms`, `ordinal ≥ 0`; nessun segmento vuoto persistito. L’inserimento in blocco è transazionale con il passaggio a `done`.

### `session_assets`

`id`, `session_id`, `kind` (`original_audio|normalized_audio|waveform|export`), `object_key`, `byte_size`, `sha256` nullable, `content_type`, `expires_at`, `created_at`, `deleted_at`. L’accesso all’oggetto avviene solo tramite URL firmato generato dall’API dopo il controllo di proprietà. La scadenza dell’audio e la retention sono governate dal job di pulizia, non da un timer del client.

### `usage_periods`, `usage_events`, piani

- `plans`: codice, nome, `included_seconds`, prezzo in centesimi, valuta, attivo; modifiche di prezzo non cambiano periodi già aperti.
- `usage_periods`: `id`, `user_id`, `plan_code`, `period_start`, `period_end`, `included_seconds`, `used_seconds`, `reserved_seconds`; univoco per utente e periodo. Aggiornamenti con lock di riga in transazione.
- `usage_events`: append-only: `id`, `user_id`, `job_id` nullable, `kind` (`grant|reserve|settle|release|refund|purchase|expire`), `delta_seconds` (segno coerente), `period_id`, `note` opzionale non sensibile, `created_at`, `idempotency_key` univoca quando presente. Il saldo mostrato deriva dal periodo + ledger riconciliabile.
- `credit_ledger` (S3): stessa disciplina, unità “crediti AI” separati dai secondi audio. Non mescolare crediti e secondi nello stesso saldo.

### `consents`

`id`, `user_id`, `kind` (`terms_privacy|third_party_recording|ai_processing`), `document_version`, `granted_at`, `revoked_at`, `source` (`web|mobile`), `ip_hash` opzionale. L’assenza di consenso `ai_processing` impedisce l’invio a un LLM. La revoca blocca usi futuri; per i trattamenti già avvenuti restano le informazioni di legge.

### `exports`, `study_artifacts`, `ai_requests` (fasi S2/S3)

- `exports`: `id`, `user_id`, `scope` (`session|account`), `session_id` nullable, `status`, `object_key`, `expires_at`, `created_at`, `finished_at`, `error_code`. ZIP temporaneo con link firmato 24 h.
- `study_artifacts`: `id`, `session_id`, `kind` (`keypoints|unclear|suggested_questions|curated_questions|self_explanation|exercises|summary|tags`), `payload` jsonb, `schema_version`, `source` (`heuristic|llm|user`), `model`/`prompt_version` nullable, `created_at`, `accepted_at` nullable. Output verificato prima di salvarlo; niente riferimenti a segmenti inesistenti.
- `ai_requests`: `id`, `user_id`, `session_id`, `provider`, `model_class`, `input_digest` (hash non reversibile), `tokens_in`, `tokens_out`, `cost_micros`, `status`, `created_at`, `finished_at`. Non contiene il prompt/testo completo in chiaro nei log; se necessario per audit, cifrato e con retention breve.

### `audit_log`

Solo eventi amministrativi/sensibili: `id`, `actor_user_id` nullable (supporto), `action` (`delete_account|export_account|support_access|key_rotation|policy_change`), `subject_type`, `subject_id` hash/ID, `request_id`, `ip_hash`, `created_at`, `metadata` limitata. Accesso in lettura ristretto; retention proposta 12 mesi; non inserire audio, trascritti, titoli o email nel campo metadata.

## 4. Classificazione e minimizzazione

| Classe | Esempi | Regola |
|---|---|---|
| Pubblico | pagina prezzi, documentazione | nessun dato utente |
| Interno | metriche aggregate, stato job senza contenuto | accesso ristretto, no contenuti |
| Confidenziale | email, ID utente, titolo/tag, durata, stato | cifratura a riposo, log minimizzati |
| Contenuto dell’utente | audio, trascrizione, note, PDF | accesso solo proprietario/supporto autorizzato; cifratura; nessun training; retention |
| Segreti | chiavi API, token di firma, credenziali DB | secret manager, rotazione, mai nel repository/log/client |

Le registrazioni possono contenere dati personali di terzi e, in contesti particolari, categorie particolari (es. salute). Non si classificano automaticamente come “non sensibili”. Il pilota non deve analizzare il contenuto per profilazione; eventuali dati di salute restano contenuto dell’utente e ricevono la stessa protezione.

## 5. Conservazione proposta (da confermare con D-02/D-04)

| Dato | Default | Note |
|---|---|---|
| Codice OTP | 10 min; record di tentativi 24 h | solo hash; mai loggato |
| Access token | 15 min | memoria del client, non in localStorage per il browser |
| Refresh token | 30 giorni, ruotato; revocato al logout | hash in DB; storage sicuro mobile |
| Upload non completato | 24 h | purge automatico; nessun addebito |
| Audio originale/normalizzato | 30 gg dall’elaborazione (7/30/90/0 per utente) | cancellazione immediata su richiesta; il trascritto resta |
| Trascrizione e studio | finché l’utente cancella la sessione/account | export disponibile prima |
| Export ZIP | 24 h dall’emissione; link firmato 24 h | oggetto cancellato dopo |
| Job/uso/metadati senza contenuto | 90 gg operativi, poi aggregati | per diagnosi e riconciliazione |
| Log/telemetria senza contenuto | 30 gg | 400/401 non includono email/body |
| Backup | 35 gg | finestra di ripristino; dopo purge non ripristinare contenuti eliminati |
| Audit amministrativo | 12 mesi | minimo, senza contenuti |
| Richiesta di cancellazione account | accesso off subito; purge entro 30 gg; backup entro 35 gg | ticket/ID per verifica; obblighi fiscali a parte da validare |

Il job di pulizia DEVE essere idempotente, avere metriche e fallire in modo rumoroso (alert) se non riesce. Un record “deleted” senza oggetto rimosso non è una cancellazione valida.

## 6. Indici, integrità e migrazioni

- Indici minimi: `sessions(user_id, created_at desc)`, `jobs(user_id, created_at desc)`, `jobs(status, created_at)`, `segments(session_id, ordinal)`, `uploads(user_id, expires_at)`, `auth_sessions(user_id)`, `usage_events(user_id, created_at)`.
- Foreign key con `ON DELETE` attentamente scelte: la cancellazione logica non deve cancellare a cascata cose sbagliate; i purge seguono un ordine esplicito (asset → segmenti → sessione → job → upload).
- Ricerca testo: in S2 si può usare PostgreSQL `tsvector`/trigrammi; non inviare il testo a un motore di ricerca esterno senza nuovo consenso. Un indice di ricerca va aggiornato solo per dati non cancellati.
- Migrazioni: una migrazione per PR, testata su dump sintetico, compatibile all’indietro finché un worker vecchio è attivo. Non inserire dati reali in seed.
- Partizionamento/archiviazione: non necessario nel pilota; definire una soglia di volume per rivedere indici e retention.

## 7. Richieste di cancellazione e verifica

Checklist minima (QA, non solo SQL):

1. `DELETE /sessions/{id}` o `DELETE /me`: accesso all’artefatto negato immediatamente; job/reservation coerenti.
2. Il purge elimina DB, oggetti, export, cache; i backup residui sono gestiti dalla retention dichiarata.
3. Log/metriche/dashboard non mostrano contenuto; le metriche aggregate non consentono di risalire all’utente.
4. Il test produce un report firmato con ID richiesta, date, oggetti verificati; nessun screenshot con contenuto reale in repo.
5. Reimportare un export (per l’utente prima della cancellazione) è consentito; dopo la cancellazione non esistono copie vive.
