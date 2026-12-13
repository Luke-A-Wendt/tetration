"""Regenerate GitHub Pages directory entries after editing the top-level HTML."""
from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
for page in ['height','base','math']:
    html=(root/('math.html' if page=='math' else 'index.html')).read_text()
    html=re.sub(r'<!-- legacy entry -->.*?<!-- end entry -->','',html,flags=re.S)
    html=re.sub(r'((?:src|href)=")(assets/|source/)',r'\1../\2',html)
    html=html.replace('math.html','../math/')
    def link(m):
        query,fragment=m.groups()
        target='base' if fragment=='#base' else 'height'
        suffix='' if fragment in (None,'#height','#base','#explorer') else fragment
        return 'href="../'+target+'/'+(query or '')+suffix+'"'
    html=re.sub(r'href="index\.html(\?[^"#]*)?(#[^"]*)?"',link,html)
    folder=root/page
    folder.mkdir(exist_ok=True)
    (folder/'index.html').write_text(html)
