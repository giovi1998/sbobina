"""Tag locali suggeriti dalla trascrizione (nessun modello AI).

L'estrattore prende parole e bigrammi ricorrenti, scarta stopword e nomi di
persone che compaiono nel titolo, e restituisce pochi tag leggibili. È un
suggerimento euristico: l'utente può sempre corrigerlo.
"""
from __future__ import annotations

import re
import unicodedata
from collections import Counter

_WORD = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿ]{4,}")
_STOP = set("""
a ad al alla alle allo anche che chi ci come con contro cui da dal dalla dalle dallo dei del della delle dello di e ed gli i il in io la le lei lo loro ma me mi ne negli nella nelle nello noi non o gli ho hai ha abbiamo avete hanno sei siamo siete sono sia stato stata stati state su sul sulla sulle suo sua loro tra fra tre tu un una uno vi voi vostra vostro questo questa questi queste quello quella quelli quelle cosa dove quando quanto quale quali perché piu molto poco ogni stesso stessa stessi stesse essere stato stata avere ancora dopo prima senza dentro fuori sopra sotto durante verso circa oltre fino
altrimenti allora quindi dunque infatti cioe cioè esempio esempi parte prima seconda seconda terza ultimo ultima cosa cose fare fatto viene vengono essere avere altro altra altri altre tutto tutta tutti tutte sempre mai solo soltanto proprio questa questo questi queste quello quella quelli quelle
lezione lezioni professore professoressa docente docenti dottore dottoressa signora signore studenti studente ragazzo ragazzi oggi domani ieri anno anni volta volte modo modi punto punti caso casi fine inizio
perche pero percio cosi cioe dico dice diciamo detto detta dire diciamo nostro nostra nostri nostre vostro vostra vostri vostre magari voglio vuole vogliamo vogliono momento invece comunque niente nulla qualcosa qualche qualcuno ognuno ciascuno
bene buono buona buoni buone male meglio peggio tanto tanta tanti tante quanto quanta quanti quante questo questa questi queste quello quella quelli quelle stesso stessa stessi stesse medesimo medesima
fare fatto faccio fanno facciamo facciamo dice fate fate dovete deve devono dobbiamo dovremmo posso possono possiamo potrebbe potrebbero vedere vedo vede vediamo vedete guarda guardate senti sentite
parlare parlo parla parliamo parlato dicevo diceva diciamo avevo aveva avevano abbiamo avete hanno sono siamo siete stato stata stati state essere avere anche ancora sempre mai solo soltanto proprio
forse probabilmente praticamente sostanzialmente effettivamente semplicemente chiaramente ovviamente naturalmente evidentemente possibilmente
minuto minuti ora ore secondo seconda terza ultimo ultima parte parti
esempio esempi volta volte tipo genere specie insieme livello motivo ragione problema problemi cosa cose
""".split())


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return s.lower()


def _words(text: str) -> list[str]:
    out: list[str] = []
    for raw in _WORD.findall(_norm(text)):
        if raw in _STOP or len(raw) < 4:
            continue
        out.append(raw)
    return out


def suggest_tags(session: dict, limit: int = 6) -> list[str]:
    """Restituisce fino a ``limit`` tag (parole o bigrammi frequenti)."""
    if not isinstance(session, dict):
        return []
    limit = max(1, min(int(limit or 6), 12))
    title_terms = set(_words(session.get("title") or ""))

    all_words: list[str] = []
    for seg in session.get("segments") or []:
        all_words.extend(_words(str(seg.get("text") or "")))
    single = Counter(all_words)
    # Unigrammi ricorrenti (almeno due occorrenze, non solo una volta).
    candidates: dict[str, float] = {w: float(n) for w, n in single.items() if n >= 2}
    # I termini del titolo (spesso il tema della lezione) hanno priorità.
    for w in title_terms:
        if w in single:
            candidates[w] = candidates.get(w, 0.0) + max(8.0, single[w] * 1.5)
    # Bigrammi adiacenti nella stessa frase (peso maggiore: sono più specifici).
    bigrams: Counter[tuple[str, str]] = Counter()
    for seg in session.get("segments") or []:
        ws = _words(str(seg.get("text") or ""))
        for a, b in zip(ws, ws[1:]):
            if a != b:
                bigrams[(a, b)] += 1
    for pair, n in bigrams.items():
        if n >= 2:
            candidates[" ".join(pair)] = 1.6 + 2.4 * n
    # Evita di riempire l'elenco con parziali dello stesso bigramma.
    ranked = sorted(candidates.items(), key=lambda kv: (-kv[1], kv[0]))
    out: list[str] = []
    for tag, _score in ranked:
        tag = tag.strip()
        if not tag or tag in out:
            continue
        if any(tag != x and (tag in x or x in tag) for x in out):
            continue
        out.append(tag[:32])
        if len(out) >= limit:
            break
    return out
