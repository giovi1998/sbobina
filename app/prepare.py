"""Preparazione locale di una sbobina in un colpo solo.

Non inventa contenuti con un LLM: applica i passi deterministici già presenti
nell'app (tag suggeriti se mancano; confronto automatico se c'è un PDF e non
esiste già un confronto) e riporta quanti Punti chiave/domande/esercizi sono
disponibili. Non sovrascrive tag o confronti esistenti.
"""
from __future__ import annotations

from . import comparison_auto, comparisons, exercises, insights, suggestions, tagging


class PrepareError(RuntimeError):
    pass


def prepare_session(store, sid: str) -> dict:
    session = store.get(sid)
    if session is None:
        raise PrepareError("Sbobina non trovata")
    tags_added: list[str] = []
    if not session.get("tags"):
        candidates = tagging.suggest_tags(session)
        if candidates:
            updated = store.update_details(sid, {"tags": candidates})
            if updated is not None:
                session = updated
            tags_added = list(candidates)

    # Non tocca un confronto già presente (manuale o automatico).
    comparison_status = "no_pdf"
    comparison_error = ""
    if session.get("pdf"):
        existing = comparisons.load_data(store, sid)
        if existing:
            comparison_status = "existing"
        else:
            try:
                comparison_auto.generate(store, sid)
                comparison_status = "generated"
                refreshed = store.get(sid)
                if refreshed is not None:
                    session = refreshed
            except comparison_auto.ComparisonAutoError as exc:
                comparison_status = "error"
                comparison_error = str(exc)

    keypoints = insights.key_points(session)
    suggested = suggestions.suggest(session, comparisons.load_data(store, sid), limit=6)
    exercise_list = exercises.generate_exercises(session, limit=6)
    return {
        "session_id": sid,
        "tags_added": tags_added,
        "tags": session.get("tags") or [],
        "comparison": comparison_status,
        "comparison_error": comparison_error or None,
        "counts": {
            "keypoints": len(keypoints),
            "suggestions": len(suggested),
            "exercises": len(exercise_list),
        },
        "note": "Preparazione locale: tag euristici (modificabili), confronto automatico se c’è un PDF, esercizi e spunti generati dal testo. Nessun modello AI.",
    }
