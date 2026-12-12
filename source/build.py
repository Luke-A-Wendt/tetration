"""Assemble the report and compile TeX to semantic native MathML.

From the repository root, run:

    npm install --prefix source
    python3 source/build.py

Each published page works without either build dependency.
"""
from __future__ import annotations
import html
import json
from pathlib import Path
import re
import tempfile
import subprocess
import unicodedata

# Match markup as tokens so TeX examples in code, scripts and attributes survive.
TOKENS = re.compile(
    r"<!--.*?-->|"
    r"<(?P<opaque>script|style|textarea|code|pre|math|svg|title)\b[^>]*>.*?</(?P=opaque)\s*>|"
    r"<(?:[A-Za-z!/?])(?:[^'\"<>]|'[^']*'|\"[^\"]*\")*>|"
    r"\\\((?P<inline>.*?)\\\)|\\\[(?P<display>.*?)\\\]",
    re.I | re.S,
)
RENDERER = r"""
import katex from "katex";
const {renderToString}=katex;
if(katex.version!=="0.16.47") throw Error("Build requires katex@0.16.47. Run npm install --prefix source.");
const source=[];
for await(const chunk of process.stdin) source.push(chunk);
const formulas=JSON.parse(Buffer.concat(source).toString("utf8"));
const markup=formulas.map(([tex, displayMode])=>{
  try { return renderToString(tex,{displayMode,output:"mathml",throwOnError:true,trust:false,strict:"ignore"}); }
  catch(error) { throw Error(tex+"\n"+error.message); }
});
process.stdout.write(JSON.stringify(markup));
"""

DOUBLE_STRUCK = dict(zip("CHNPQRZ", "ℂℍℕℙℚℝℤ"))
VARIANTS = {"double-struck":"DOUBLE-STRUCK", "bold":"BOLD", "bold-italic":"BOLD ITALIC",
            "fraktur":"FRAKTUR", "script":"SCRIPT", "sans-serif":"SANS-SERIF",
            "monospace":"MONOSPACE"}
LETTER_EXCEPTIONS = {
    "script":dict(zip("BEFHILMRego","ℬℰℱℋℐℒℳℛℯℊℴ")),
    "fraktur":dict(zip("CHIRZ","ℭℌℑℜℨ")),
    "double-struck":DOUBLE_STRUCK,
}

def variant_letter(ch, variant):
    found = LETTER_EXCEPTIONS.get(variant, {}).get(ch)
    if found:
        return found
    if not ch.isascii() or not ch.isalpha():
        return ch
    case = "CAPITAL" if ch.isupper() else "SMALL"
    try:
        return unicodedata.lookup(f"MATHEMATICAL {VARIANTS[variant]} {case} {ch.upper()}")
    except KeyError:
        return ch

def normalize_variants(match):
    variant, letters = match.groups()
    if variant not in VARIANTS:
        return match[0]
    return '<mi mathvariant="normal">' + ''.join(variant_letter(ch,variant) for ch in letters) + '</mi>'

def typeset(raw, source_dir):
    tokens = list(TOKENS.finditer(raw))
    formulas, matches = [], []
    for match in tokens:
        if match.lastgroup not in {"inline", "display"}:
            continue
        formulas.append((html.unescape(match[match.lastgroup]).strip(), match.lastgroup=="display"))
        matches.append(match)
    if not formulas:
        raise ValueError("No TeX delimiters found in the input")
    result = subprocess.run(["node", "--input-type=module", "-e", RENDERER], cwd=source_dir,
                            input=json.dumps(formulas), text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr[-4000:])
    parts, begin = [], 0
    for match, markup, (_, display) in zip(matches, json.loads(result.stdout), formulas):
        # The math contains KaTeX's <semantics> and a source TeX <annotation>.
        math = markup.removeprefix('<span class="katex">').removesuffix('</span>')
        math = re.sub(r'<mi mathvariant="([^"]+)">([a-zA-Z]+)</mi>', normalize_variants, math)
        kind = "display" if display else "inline"
        parts.extend([raw[begin:match.start()],f'<span class="report-math report-math-{kind}">{math}</span>'])
        begin = match.end()
    parts.append(raw[begin:])
    out = "".join(parts)
    if 'href="assets/math/typesetting.css"' not in out:
        out, replaced = re.subn(r'</head\s*>','<link rel="stylesheet" href="assets/math/typesetting.css">\n</head>',out,count=1,flags=re.I)
        if not replaced:
            raise ValueError("Missing closing head tag")
    print(f"Typeset {len(formulas)} formulas, including {sum(d for _, d in formulas)} displays.")
    return out


def main():
    source = Path(__file__).resolve().parent
    raw = (source / "math-template.html").read_text(encoding="utf-8")
    references = (source / "references.html").read_text(encoding="utf-8")
    ref_ids = re.findall(r'<li id="(ref-[^"]+)">', references)
    numbers = {identifier: i for i, identifier in enumerate(ref_ids, 1)}
    def number_reference(match):
        identifier, label = match.groups()
        number = numbers[identifier]
        label = html.escape(html.unescape(re.sub(r"<[^>]+>", "", label)), quote=True)
        return f'<a class="citation" href="#{identifier}" title="{label}" aria-label="Reference {number}, {label}">[{number}]</a>'
    def section(match):
        return (source / "chapters" / (match[1]+".html")).read_text(encoding="utf-8")
    raw = re.sub(r"<!--SECTION:([a-z-]+)-->", section, raw)
    raw = re.sub(r'<a href="#(ref-[^"]+)">(.*?)</a>', number_reference, raw)
    for identifier, number in numbers.items():
        references = references.replace(f'<li id="{identifier}">', f'<li id="{identifier}"><span class="reference-number">[{number}]</span> ')
    built = typeset(raw.replace("<!--REFERENCES-->",references), source)
    home = typeset((source / "template.html").read_text(encoding="utf-8"), source)
    # Bookmarks from the earlier single-page site still reach the same chapter.
    fragments = sorted(set(re.findall(r'\bid="([\w-]+)"', built)) -
                       set(re.findall(r'\bid="([\w-]+)"', home)))
    home = home.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>if(' + json.dumps(fragments,separators=(",",":")) +
                        '.includes(location.hash.slice(1)))location.replace("math.html"+location.search+location.hash)</script>')
    write_page(source.parent / "math.html", built)
    write_page(source.parent / "index.html", home)


def write_page(destination, built):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=destination.parent,
                                     suffix=".tmp", delete=False) as stream:
        stream.write(built)
        temporary = Path(stream.name)
    temporary.chmod(0o644)
    temporary.replace(destination)
    print(f"Wrote {destination}")


if __name__ == "__main__":
    main()
