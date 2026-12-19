"""Test v0.1 delle specifiche online (documentazione, non implementazione).

Verifica: YAML/OpenAPI struttura, $ref risolvibili, operationId unici, rotte
attese, link relativi, status di bozza e assenza di percorsi locali/segreti.
Non sostituisce un validatore OpenAPI completo, ma blocca gli errori comuni in CI.
"""
from __future__ import annotations

import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SPEC = ROOT / "specs" / "online"
EXPECTED_OPERATIONS = {
    ("get", "/health"), ("post", "/auth/otp/request"), ("post", "/auth/otp/verify"),
    ("post", "/auth/refresh"), ("post", "/auth/logout"), ("get", "/me"),
    ("patch", "/me"), ("delete", "/me"), ("get", "/me/usage"), ("post", "/me/export"),
    ("get", "/me/exports/{exportId}"),
    ("post", "/uploads"), ("post", "/uploads/{uploadId}/complete"),
    ("get", "/jobs"), ("post", "/jobs"), ("get", "/jobs/{jobId}"),
    ("post", "/jobs/{jobId}/cancel"), ("post", "/jobs/{jobId}/retry"),
    ("get", "/sessions"), ("get", "/sessions/{sessionId}"), ("patch", "/sessions/{sessionId}"),
    ("delete", "/sessions/{sessionId}"), ("get", "/sessions/{sessionId}/export"),
    ("get", "/sessions/{sessionId}/audio-url"),
}
HTTP_METHODS = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}


def resolve_ref(doc: dict, ref: str):
    if not ref.startswith("#/"):
        raise ValueError(f"riferimento esterno non ammesso: {ref}")
    cur = doc
    for part in ref[2:].split("/"):
        cur = cur[part]
    return cur


def main() -> int:
    errors: list[str] = []
    md_files = sorted(SPEC.glob("*.md"))
    assert md_files, "mancano i documenti"
    for p in md_files:
        t = p.read_text(encoding="utf-8")
        if "non implementat" not in t.lower():
            errors.append(f"{p.name}: manca lo stato non implementato")
        for target in re.findall(r"\[[^\]]+\]\(([^)]+)\)", t):
            target = target.split("#")[0]
            if not target or target.startswith(("http://", "https://", "mailto:")):
                continue
            if not (p.parent / target).resolve().exists():
                errors.append(f"{p.name}: link relativo rotto: {target}")
        if re.search(r"C:\\\\?Users\\\\?Giovanni", t):
            errors.append(f"{p.name}: percorso locale personale nel testo")
        if re.search(r"(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_|BEGIN [A-Z ]*PRIVATE KEY)", t):
            errors.append(f"{p.name}: possibile segreto nel testo")

    doc = yaml.safe_load((SPEC / "openapi.yaml").read_text(encoding="utf-8"))
    assert doc["openapi"] == "3.0.3"
    assert doc["info"]["version"] == "0.1.0-draft"
    assert "segnaposto" in doc["servers"][0]["description"].lower()
    if doc["servers"][0]["url"] != "https://api.sbobina.example/v1":
        errors.append("server URL segnaposto inatteso")
    if "bearerAuth" not in doc["components"]["securitySchemes"]:
        errors.append("manca bearerAuth")

    operations = set()
    operation_ids = set()
    allowed_ops = {"tags", "summary", "description", "operationId", "parameters", "requestBody",
                   "responses", "security", "servers", "callbacks", "deprecated", "externalDocs"}
    for path, item in doc["paths"].items():
        for method, op in item.items():
            if method not in HTTP_METHODS:
                continue
            operations.add((method, path))
            bad = set(op) - allowed_ops
            if bad:
                errors.append(f"{method.upper()} {path}: campi non validi {sorted(bad)}")
            for need in ("operationId", "tags", "summary", "responses"):
                if not op.get(need):
                    errors.append(f"{method.upper()} {path}: manca {need}")
            oid = op.get("operationId")
            if oid in operation_ids:
                errors.append(f"operationId duplicato: {oid}")
            operation_ids.add(oid)
            if not op.get("responses"):
                errors.append(f"{method.upper()} {path}: nessuna risposta")
        unknown = set(item) - HTTP_METHODS - {"summary", "description", "parameters", "servers"}
        if unknown:
            errors.append(f"path {path}: chiavi inattese {sorted(unknown)}")
    if operations != EXPECTED_OPERATIONS:
        errors.append(f"operazioni mancanti: {sorted(EXPECTED_OPERATIONS - operations)}; extra: {sorted(operations - EXPECTED_OPERATIONS)}")

    refs: set[str] = set()
    def walk(node, where=""):
        if isinstance(node, dict):
            for key, value in node.items():
                if key == "$ref":
                    try:
                        resolve_ref(doc, value)
                        refs.add(value)
                    except Exception as exc:  # noqa: BLE001
                        errors.append(f"{where}: $ref non risolvibile {value} ({exc})")
                walk(value, where + "/" + str(key))
        elif isinstance(node, list):
            for i, value in enumerate(node):
                walk(value, where + "/" + str(i))
    walk(doc)
    for need in ("#/components/schemas/Problem", "#/components/schemas/Job", "#/components/schemas/Session",
                 "#/components/schemas/UploadGrant", "#/components/schemas/Usage"):
        if need not in refs:
            errors.append(f"schema atteso non riferito: {need}")

    # Garanzie di contratto del primo taglio.
    for method, path in (("post", "/jobs"), ("post", "/me/export")):
        params = doc["paths"][path][method].get("parameters", [])
        keys = [resolve_ref(doc, p["$ref"]).get("name") for p in params if "$ref" in p]
        if "Idempotency-Key" not in keys:
            errors.append(f"{method.upper()} {path}: manca Idempotency-Key")
    job_ops = doc["paths"]["/jobs"]["post"]["responses"]
    for code in ("202", "402", "409", "429"):
        if code not in job_ops:
            errors.append(f"POST /jobs: manca risposta {code}")
    for path in ("/auth/otp/request", "/auth/otp/verify", "/auth/refresh", "/auth/logout", "/health"):
        for method, op in doc["paths"][path].items():
            if method in HTTP_METHODS and op.get("security") != []:
                errors.append(f"{method.upper()} {path}: dovrebbe essere pubblico (security: [])")

    if errors:
        print("ONLINE SPECS: ERRORI")
        for e in errors:
            print(" -", e)
        return 1
    print(f"ONLINE SPECS: OK — {len(md_files)} documenti, {len(operations)} operazioni, {len(refs)} riferimenti, link validi, stato bozza")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
