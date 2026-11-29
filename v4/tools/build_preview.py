"""Собрать автономную версию v4 с картой и Three.js из репозитория."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[2]
page = (root / 'v4/index.html').read_text()
page = re.sub(r'<link [^>]*href="https://fonts\.[^>]+>', '', page)
lib = (root / 'prototype/vendor/three.min.js').read_text()
start = page.index('<script src="https://cdnjs.')
end = page.index('</script>', page.index('if (!window.THREE)', start))
page = page[:start] + '<script>' + lib + '</script>' + page[end+9:]
for url, file in [('net.json', 'v4/net.json'), ('../prototype/data.json', 'prototype/data.json')]:
    call = f"fetch('{url}').then(r => r.json())"
    assert page.count(call) == 1
    page = page.replace(call, (root / file).read_text().replace('<', r'\u003c'))
dest = root / 'dist/Curier.html'
dest.parent.mkdir(exist_ok=True)
dest.write_text(page)
