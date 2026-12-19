"""Test v1.15: contrasto dei token tema e pannelli senza colori chiari fissi."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = (ROOT / "app" / "static" / "app.css").read_text(encoding="utf-8")


def block(pattern: str) -> str:
    m = re.search(pattern, CSS, re.S)
    if not m:
        raise AssertionError("blocco CSS mancante: " + pattern)
    return m.group(1)


def lum(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    cs = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    cs = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in cs]
    return 0.2126 * cs[0] + 0.7152 * cs[1] + 0.0722 * cs[2]


def ratio(a: str, b: str) -> float:
    l1, l2 = sorted([lum(a), lum(b)], reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


def main() -> int:
    light = block(r":root\s*\{([^}]+)\}")
    dark = block(r'\[data-theme="dark"\]\s*\{([^}]+)\}')
    pairs = [("tint-blue-fg", "tint-blue-chip"), ("tint-yellow-fg", "tint-yellow-chip"),
             ("tint-ok-fg", "tint-ok"), ("tint-error-fg", "tint-error"),
             ("ink", "surface"), ("muted", "surface")]
    for theme, tokens in (("light", light), ("dark", dark)):
        for fg, bg in pairs:
            m1 = re.search(rf"--{re.escape(fg)}:\s*(#[0-9a-fA-F]{{6}})", tokens)
            m2 = re.search(rf"--{re.escape(bg)}:\s*(#[0-9a-fA-F]{{6}})", tokens)
            assert m1 and m2, (theme, fg, bg)
            r = ratio(m1.group(1), m2.group(1))
            print(f"  {theme:5} {fg}/{bg}: {r:.2f}:1")
            assert r >= 4.5, (theme, fg, bg, r)
    expected = {
        ".suggestions": "var(--tint-blue)",
        ".unclear": "var(--tint-yellow)",
        ".study-unclear": "var(--tint-yellow-chip)",
        ".exercises": "var(--tint-warm)",
        ".recall": "var(--tint-green)",
        ".live-schema-card": "var(--tint-warm)",
        ".sugg-tag": "var(--tint-blue-chip)",
        ".exercise-option.is-wrong": "var(--tint-error)",
        ".exercise.is-correct .exercise-option.is-correct": "var(--tint-ok)",
    }
    for selector, token in expected.items():
        m = re.search(re.escape(selector) + r"\s*\{([^}]+)\}", CSS)
        assert m and token in m.group(1), (selector, token)
    print("THEME CONTRAST/TOKENS: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
