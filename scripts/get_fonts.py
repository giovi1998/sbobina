import urllib.request, re, pathlib
ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
url = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Manrope:wght@400;500;600;700;800&display=swap"
try:
    req=urllib.request.Request(url, headers={"User-Agent":ua})
    css=urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
    print("css len", len(css), "blocks", css.count("@font-face"))
    out=pathlib.Path("app/static/fonts"); out.mkdir(parents=True, exist_ok=True)
    blocks=re.findall(r"/\* ([^*]+) \*/\s*(@font-face\s*\{[^}]+\})", css)
    print("families found", sorted(set(b[1].split("font-family:")[1].split(";")[0].strip() for b in blocks)))
    local=[]
    for subset, block in blocks:
        if subset.strip() not in ("latin", "latin-ext"): continue
        fam=re.search(r"font-family:\s*'([^']+)'", block).group(1)
        style=re.search(r"font-style:\s*([^;]+);", block).group(1).strip()
        weight=re.search(r"font-weight:\s*([^;]+);", block).group(1).strip()
        src=re.search(r"url\((https://[^)]+)\)", block).group(1)
        fn=f"{fam.lower()}-{subset}-{weight.replace(' ','_')}-{len(local)}.woff2"
        dest=out/fn
        urllib.request.urlretrieve(src, dest)
        block2=block.replace(src, "fonts/"+fn)
        local.append(block2)
        print(fn, dest.stat().st_size, "weight", weight)
    pathlib.Path("app/static/fonts/fonts.css").write_text("\n".join(local)+"\n", encoding="utf-8")
except Exception as e:
    print("FONT DOWNLOAD ERROR", repr(e)[:500])
