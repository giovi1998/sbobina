# Sbobina Online — specifiche di prodotto, architettura e API

**Stato: bozza 0.1 per revisione — 19 dicembre 2026. Non implementato.**

Questa cartella traduce l’[analisi online, server, mobile, costi e pagamenti](../../docs/ANALISI_ONLINE_SERVER_MOBILE.md) in specifiche verificabili per il task **Online server + API + mobile implementation**. Non è un preventivo, non è un impegno di rilascio e non contiene segreti o domini reali: `api.sbobina.example` è un segnaposto.

> **La regola che non si tocca.** Sbobina desktop resta offline, gratuita e senza account. Audio, trascrizioni, libreria e impostazioni restano sul PC. Il cloud è un servizio **facoltativo e separato**, scelto esplicitamente dall’utente. Nessuna funzione offline deve richiedere il cloud o essere degradata se l’online non è raggiungibile. Queste specifiche non autorizzano l’invio di dati reali a fornitori esterni.

## Come leggere questa bozza

I verbi **DEVE**, **DOVREBBE** e **PUÒ** sono normativi (come in RFC 2119); le tabelle di priorità usano **M** (must), **S** (should) e **C** (could). Gli ID (`PRD-…`, `SEC-…`, `QA-…`) valgono come riferimenti incrociati.

Il perimetro assunto per la prima bozza, da confermare:

- pubblico iniziale: studenti universitari e professionisti in Italia/UE; il pilota non include minori, scuole o organizzazioni;
- interfaccia e trascrizione in italiano per il pilota, con struttura i18n pronta;
- **PWA prima**, app nativa solo se il pilota dimostra il bisogno (registrazione in background, notifiche, store);
- trascrizione con provider API esterno nella prima fase, GPU propria solo dopo un benchmark;
- AI generativa (tag, domande curate, auto-spiegazione, riassunti, esercizi) **separata, opt-in e a consumo**; le euristiche locali restano il fallback gratuito;
- nessuna sincronizzazione automatica desktop↔cloud nel MVP; il pacchetto condiviso offline già esistente resta un formato separato.

## Documenti

| Documento | Domanda a cui risponde | Stato |
|---|---|---|
| [01-product-spec.md](01-product-spec.md) | Cosa costruiamo, per chi, con quali requisiti e criteri di accettazione? | Bozza |
| [02-architecture-spec.md](02-architecture-spec.md) | Quali componenti, flussi, code, storage e responsabilità? | Bozza |
| [03-api-spec.md](03-api-spec.md) | Quali endpoint, payload, errori, idempotenza e versioning? | Bozza |
| [openapi.yaml](openapi.yaml) | Contratto macchina-leggibile del primo taglio API `/v1`. | Bozza |
| [04-data-model-spec.md](04-data-model-spec.md) | Quali entità, vincoli, classificazione e conservazione dei dati? | Bozza |
| [05-mobile-spec.md](05-mobile-spec.md) | Cosa deve fare PWA, quando serve un’app nativa e come funziona offline? | Bozza |
| [06-security-privacy-spec.md](06-security-privacy-spec.md) | Come proteggere audio, trascritti, account, consensi e fornitori? | Bozza |
| [07-quality-rollout-spec.md](07-quality-rollout-spec.md) | Come testare, misurare, osservare e rilasciare in sicurezza? | Bozza |
| [08-delivery-plan.md](08-delivery-plan.md) | In che ordine si costruisce, con quali gate e dipendenze? | Bozza |

## Decisioni da confermare prima dell’implementazione

Le proposte qui sotto sono il default della bozza, non decisioni già prese. Ogni decisione accettata DOVREBBE diventare un ADR (Architecture Decision Record) datato in questa cartella.

| ID | Decisione | Default proposto | Blocca |
|---|---|---|---|
| D-01 | Fornitore della trascrizione nella prima fase | API esterna scelta con benchmark su 10–20 lezioni reali autorizzate; niente GPU fissa all’inizio | Slice 1 |
| D-02 | Regione e fornitori cloud | Dati e backup in UE; subfornitori dichiarati; DPA prima di dati reali | Slice 1 |
| D-03 | Identità | Email OTP nel pilota; Google/Apple valutati dopo; niente password | Slice 1 |
| D-04 | Conservazione audio di default | 30 giorni dall’elaborazione, modificabile (7/30/90 o fino a cancellazione); trascritto finché l’utente non lo cancella | Slice 1 |
| D-05 | Prezzi e quote | Ipotesi dell’analisi (es. 30 min gratis, Cloud Base €4,99/mese con ~5 h, Pro €9,99 con ~15 h) da validare; nel pilota quota manuale/invito | Slice 3 |
| D-06 | Mobile | PWA installabile prima; app nativa solo dopo i criteri del documento 05 | Slice 4 |
| D-07 | AI generativa | Spenta di default, consenso per singola funzione, quota/crediti separati, nessun training sui dati | Slice 3 |
| D-08 | Team, aziende, istituti | Fuori dal primo perimetro; richiedono ruoli, fatturazione e DPA dedicati | Dopo il pilota |
| D-09 | Registrazioni con voci di terzi | Avviso e dichiarazione di aver diritto/consenso prima del primo upload; conservare la versione accettata | Slice 1 |
| D-10 | Nome dominio, titolare del trattamento, prezzi finali | Da decidere con commercialista/legale; negli esempi si usa `api.sbobina.example` | Gate 0 |

## Non obiettivi di questa bozza

- Implementare il server, la PWA, l’app mobile o i pagamenti.
- Scegliere in modo vincolante un fornitore, un listino o una base giuridica senza dati e revisione legale.
- Promettere che i costi o i limiti dell’analisi restino validi: vanno rimisurati.
- Sostituire l’app desktop o trasformarla in un prodotto account-only.

## Punto di partenza già esistente

L’app desktop leggibile in questo repository è la versione **1.18.0**. Il pacchetto condiviso offline (`sbobina-share`, ZIP con audio, trascrizione, note, schema e PDF) e le esportazioni TXT/SRT/VTT/MD/JSON possono essere riferimenti di interoperabilità, ma **non sono** l’API online. Il server dovrà definire formati propri e testabili; l’eventuale import/export tra desktop e cloud è una fase successiva.

## Come si modifica

Aprire una issue/PR con: decisione proposta, alternativa scartata, impatto su sicurezza/costi e criteri di verifica. Cambiamenti incompatibili all’API richiedono una nuova versione (`/v2`) o una procedura di deprecazione; nessuna modifica silenziosa al contratto già pubblicato.
