# 03 — Specifica API `/v1`

**Sbobina Online — bozza 0.1 — 19 dicembre 2026 — non implementato**

Contratto macchina-leggibile: [openapi.yaml](openapi.yaml) (OpenAPI 3.0.3, versione API `0.1.0-draft`). In caso di divergenza nella bozza, **questo documento e l’OpenAPI vanno corretti insieme**; non sono una fonte di verità sul servizio (non esiste ancora).

Base URL di esempio: `https://api.sbobina.example/v1` (dominio fittizio). Tutti i JSON sono UTF-8; le date sono ISO 8601 UTC (`2026-12-19T10:41:00Z`); i tempi dei segmenti sono secondi decimali dall’inizio dell’audio; le durate di piano sono **secondi interi**.

## 1. Autenticazione

- Accesso passwordless via email OTP. `POST /auth/otp/request` non dice mai se l’email è registrata: risponde `202` con lo stesso corpo anche se si applicano limiti di invio.
- Il codice è monouso, 6 cifre, scade in 10 minuti; massimo 5 tentativi registrati lato server. Il confronto è a tempo costante (hash/HMAC lato server, mai codice in chiaro nei log).
- `POST /auth/otp/verify` restituisce un **access token** breve (15 min) e un **refresh token** ruotato (30 giorni, valore casuale ad alta entropia). Il refresh token non è un JWT leggibile: il server conserva solo l’hash.
- Le API protette usano `Authorization: Bearer <access_token>`. Il refresh avviene con il corpo `{refresh_token}`. In un browser il refresh token DOVREBBE stare in un cookie `HttpOnly; Secure; SameSite=Strict` (o storage sicuro equivalente); in app nativa nel Keychain/Keystore. **Mai** `localStorage`, log o URL.
- Logout revoca la sessione corrente; “disconnetti tutto” (estensione UI) revoca tutte le sessioni. Riuso di un refresh già ruotato revoca l’intera famiglia e richiede nuovo accesso.
- `GET /me`, `PATCH /me`, `DELETE /me`, `/me/usage`, `/me/export…` richiedono un utente autenticato e verificato.

## 2. Formato errori, pagine, limiti

Errori: `application/problem+json` (Problem Details, RFC 9457) con:

```json
{
  "type": "https://api.sbobina.example/problems/quota-exceeded",
  "title": "Quota non sufficiente",
  "status": 402,
  "detail": "Servono 100 secondi in più per questa lezione.",
  "code": "QUOTA_EXCEEDED",
  "request_id": "req_01J…",
  "retry_after_seconds": 0
}
```

- `code` è stabile e machine-readable; `detail` è testo localizzabile per l’utente e non rivela esistenza di risorse altrui. Non includere mai trascritti, audio, email o stack trace in `detail`; `request_id` consente il supporto.
- Elenco iniziale codici: `VALIDATION_FAILED` (422), `UNAUTHENTICATED` (401), `AUTH_INVALID_CODE` (401/429), `FORBIDDEN` (403), `NOT_FOUND` (404), `UPLOAD_NOT_COMPLETE` (409), `UPLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA` (415), `QUOTA_EXCEEDED` (402), `JOB_NOT_CANCELABLE` (409), `AUDIO_DELETED` (410), `RATE_LIMITED` (429), `IDEMPOTENCY_CONFLICT` (409), `INTERNAL` (500), `SERVICE_UNAVAILABLE` (503). Un provider non disponibile si traduce in un errore del job, non in un 500 che espone dettagli interni.
- Paginazione a cursore: `limit` 1–100 (default 20), `cursor` opaco; risposta `{items: [...], next_cursor: null}`. I cursori non scadono segretamente; il client non li interpreta. Non usare `offset` per liste mutate.
- `Idempotency-Key` (header, fino a 80 caratteri, UUID/ULID consigliato) su `POST /jobs` e `POST /me/export`; è legata a utente+rotta+corpo per 24 h. Stessa chiave, stesso corpo → stessa risposta; stessa chiave, corpo diverso → `409 IDEMPOTENCY_CONFLICT`.
- Gli aggiornamenti di sessione accettano `If-Match` opzionale con l’`ETag` ricevuto; conflitto → `412 PRECONDITION_FAILED`. In assenza, non usare last-write-wins per testi lunghi senza versionamento.
- Rate limit: 429 con `Retry-After` e header `RateLimit-Limit/Remaining/Reset` ove possibile. Limiti proposti: OTP 5 richieste/10 min per email e 20/10 min per IP; verifica 10 tentativi/15 min; job 10/ora per utente e 2 job concorrenti; upload 10/ora; API generale 300 richieste/min per utente. Configurabili; nessun limite silenziosamente illimitato.
- Richieste parallele: i `POST` con effetti collaterali devono usare idempotenza; gli aggiornamenti conflittuali rispondono 409/412, non sovrascrivono.

## 3. Endpoint del primo taglio

Tutti i path seguono il base URL `/v1`. La tabella riassume; la fonte completa è l’OpenAPI.

| Metodo e path | Scopo | Auth |
|---|---|---|
| `GET /health` | stato minimo del servizio; nessun dato utente | no |
| `POST /auth/otp/request` | richiesta codice OTP | no |
| `POST /auth/otp/verify` | verifica OTP, emette coppia token | no |
| `POST /auth/refresh` | ruota i token | no (refresh valido) |
| `POST /auth/logout` | revoca la sessione | no (refresh valido) |
| `GET /me` | profilo e preferenze | sì |
| `PATCH /me` | lingua, retention audio | sì |
| `DELETE /me` | richiesta cancellazione account | sì |
| `GET /me/usage` | piano, quota, saldo | sì |
| `POST /me/export` | avvia export account ZIP | sì |
| `GET /me/exports/{exportId}` | stato/URL firmato dell’export | sì |
| `POST /uploads` | crea upload e restituisce URL PUT firmato | sì |
| `POST /uploads/{uploadId}/complete` | verifica il file caricato | sì |
| `POST /jobs` | crea job di trascrizione (riserva quota) | sì |
| `GET /jobs` | elenco job paginato | sì |
| `GET /jobs/{jobId}` | stato, fase, avanzamento | sì |
| `POST /jobs/{jobId}/cancel` | annulla (best effort se processing) | sì |
| `POST /jobs/{jobId}/retry` | ritenta un job fallito senza nuovo addebito | sì |
| `GET /sessions` | elenco sbobine | sì |
| `GET /sessions/{sessionId}` | sbobina completa di segmenti | sì |
| `PATCH /sessions/{sessionId}` | rinomina, materia, tag | sì |
| `DELETE /sessions/{sessionId}` | cancella sbobina e contenuti | sì |
| `GET /sessions/{sessionId}/export?format=` | download TXT/SRT/VTT/JSON/MD | sì |
| `GET /sessions/{sessionId}/audio-url` | URL temporaneo per l’audio | sì |

### 3.1 Dettagli e semantica

- **Upload.** `POST /uploads` restituisce `upload_id`, un `put_url` di breve durata e un metodo `PUT` (nessun token nel query string). Il client invia i byte direttamente all’object storage, poi chiama `complete`. `complete` verifica dimensione, tipo (magic/MIME) e hash se dichiarato; un upload può diventare `consumed` una sola volta. Gli upload incompleti scadono e vengono ripuliti.
- **Job.** `POST /jobs` prende `{upload_id, quality, language, diarization}` e restituisce `202` con un job in `queued`. `quality` ∈ `fast|balanced|accurate`, default `balanced`; `language` `it` nel pilota; `diarization` default false (può essere respinto con errore se il flag non è attivo). La risposta include solo quello che serve alla UI; i dettagli interni del provider non sono esposti.
- **Avanzamento.** `GET /jobs/{jobId}` è il percorso obbligatorio: stato, `stage`, `progress` 0–100, `error {code,message,retryable}` se fallito, `session_id` se completato. Polling iniziale 1–2 s con backoff fino a 10 s; `Retry-After` se presente. SSE è una comodità futura (fase 2), non un requisito del primo taglio.
- **Annullamento.** `POST /jobs/{jobId}/cancel` su `queued` garantisce `canceled`; su `processing` è best effort e può restare `processing` per poco. Rispondere 409 `JOB_NOT_CANCELABLE` solo se il job è già `done`. Un cancel eseguito non addebita.
- **Retry.** `POST /jobs/{jobId}/retry` è valido solo per `failed` con errore ritentabile; riusa lo stesso upload e lo stesso `job_id`; conserva la stessa quota riservata. Non si duplica il ledger. Il client non crea un nuovo job per nascondere un doppio addebito.
- **Sessions.** `GET /sessions` restituisce solo `SessionSummary` (niente segmenti) ed è paginato. `GET /sessions/{id}` restituisce `segments[]` ordinati per `ordinal`, con `start`/`end` in secondi decimali. `PATCH` modifica solo titolo, materia e tag; per il testo della trascrizione la modifica è una funzione S2 e avrà un contratto dedicato.
- **Export.** `GET /sessions/{id}/export` produce un download immediato per una sessione; `format` ∈ `txt|srt|vtt|json|md` (default `txt`). Per `application/zip` o più sessioni si usa l’export account asincrono. Il link dello ZIP scade; l’oggetto temporaneo viene cancellato dopo 24 h. I file di sessione devono avere lo stesso nome sicuro anche con titoli contenenti `/`, `\\` o caratteri di controllo (sanificazione lato server).
- **Uso.** `GET /me/usage` restituisce piano, periodo, secondi inclusi/usati/riservati/disponibili e data di rinnovo; non include contenuti. `POST /jobs` riserva la durata stimata/dichiarata e, se il saldo non basta, risponde `402 QUOTA_EXCEEDED` con `available_seconds` e `required_seconds` (campi numerici aggiunti al Problem per questo codice).
- **Profilo.** `PATCH /me` accetta `audio_retention_days` ∈ `{7,30,90,0}` (0 = fino a cancellazione). Il cambio vale per le elaborazioni successive; la cancellazione dell’audio già scaduto non può essere annullata da un cambio di preferenza.
- **Account.** `DELETE /me` risponde `202 {request_id, deletion_scheduled_for, purge_by}`; l’accesso è negato subito, l’email di conferma viene inviata all’indirizzo verificato. L’export va richiesto prima: dopo la cancellazione non si può più scaricare.
- **CORS e metodi.** Solo origini esplicite del dominio PWA; nessun wildcard con credenziali; nessun metodo `TRACE`. Tutti gli endpoint hanno timeout e limiti di dimensione del corpo.
- **Versionamento.** `/v1` è stabile per modifiche additive. Un campo nuovo è opzionale per i client; non cambiare tipi/enumerazioni in modo incompatibile. Deprecazione con header `Deprecation`/`Sunset` e almeno 90 giorni di preavviso per v1; i client devono ignorare campi sconosciuti.
- **Dati personali.** Le risposte d’errore non rivelano esistenza di risorse altrui: `404` anche per ID di un altro utente. Nessuna richiesta con contenuto nei query string. `request_id` è l’unico riferimento per il supporto.

## 4. Esempi del flusso

### Upload e job

```http
POST /v1/uploads
Authorization: Bearer …
Content-Type: application/json

{"filename":"lezione.m4a","byte_size":18422016,"content_type":"audio/mp4"}
```

```json
{
  "upload_id": "upl_01J…",
  "put_url": "https://storage.sbobina.example/…signature…",
  "method": "PUT",
  "expires_at": "2026-12-19T10:55:00Z"
}
```

Dopo il `PUT` diretto:

```http
POST /v1/uploads/upl_01J…/complete
Authorization: Bearer …

{"sha256":"<64 hex opzionale>"}
```

```http
POST /v1/jobs
Authorization: Bearer …
Idempotency-Key: 7b4c2f0e-….
Content-Type: application/json

{"upload_id":"upl_01J…","quality":"balanced","language":"it","diarization":false}
```

```json
{
  "id": "job_01J…", "upload_id": "upl_01J…", "status": "queued",
  "stage": "queued", "progress": 0, "quality": "balanced",
  "language": "it", "diarization": false, "retry_count": 0,
  "created_at": "2026-12-19T10:41:00Z", "session_id": null
}
```

### Completamento

```json
{
  "id": "job_01J…", "status": "done", "stage": "finalizing", "progress": 100,
  "session_id": "ses_01J…", "charged_seconds": 2700, "finished_at": "2026-12-19T10:50:00Z"
}
```

`GET /sessions/ses_01J…` restituisce i metadati e `segments`; `audio-url` restituisce `{url, expires_at}`. Dopo la scadenza della retention il trascritto è ancora lì ma l’audio risponde `410 AUDIO_DELETED`.

## 5. Superfici pianificate ma fuori dall’OpenAPI 0.1

Queste rotte non sono nel contratto obbligatorio del primo taglio e non vanno inventate nel client senza una versione aggiornata:

- **Pagamenti**: `GET /billing/plans`, `POST /billing/checkout-sessions`, `POST /billing/portal`, webhook firmato del fornitore; importi in centesimi, idempotenza obbligatoria, ricevute. Si aggiungono in S3 dopo revisione legale/fiscale.
- **AI generativa**: `POST /sessions/{id}/enrichments` con `kind` e consenso; restituisce un job/credito separato. L’input completo non va mai in query string; output validato contro i segmenti.
- **Condivisione**: link pubblici a scadenza o esportazioni condivise richiedono un documento su privacy/abusi; non sono nel MVP.
- **Sync desktop**: un’eventuale API di upload da pacchetto deve essere separata dall’API locale e validare come input non fidato; non è in questo contratto.
- **Eventi**: `GET /jobs/{id}/events` SSE e webhook di notifica sono opzionali in S2; polling resta il fallback.

## 6. Test del contratto

- Ogni endpoint dell’OpenAPI deve avere almeno: validazione riuscita, validazione fallita, 401 senza token, 404 per ID altrui, 409/402 per gli stati speciali, rate limit 429 (test mirato), idempotenza dove prevista.
- Test automatizzati di schema (risposta conforme), esempi e `$ref` risolvibili; `openapi.yaml` va validato in CI e non può cambiare senza aggiornare questo documento e i test.
- Contract test verso l’implementazione; i test dell’app non dipendono da un server reale. I test usano dati sintetici e un provider finto.
- Non includere token, email, audio o trascrizioni nei fixture pubblici. I segreti vengono da un secret manager; il repository contiene solo `*.example`.
