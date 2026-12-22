"""Build the self-contained, offline-capable test page."""
import base64
import gzip
import re
from pathlib import Path

N = Path('node_modules')
src = Path('src')

def encode(b):
    return base64.b64encode(b).decode('ascii')

def icon(match):
    svg = (N/'lucide-static/icons'/(match[1]+'.svg')).read_text()
    return '<svg aria-hidden="true" ' + svg.replace('\n', ' ').split('<svg')[-1]

# Binary assets and optional PDF code stay inert until the first relevant scan.
assets = {
    'worker': (N/'tesseract.js-core/tesseract-core-lstm.js').read_bytes() + b'\n;\n' + (src/'reader-worker.js').read_bytes(),
    'binary': (N/'tesseract.js-core/tesseract-core-lstm.wasm').read_bytes(),
    'pdf': (N/'pdfjs-dist/legacy/build/pdf.min.mjs').read_bytes(),
    'pdfworker': (N/'pdfjs-dist/legacy/build/pdf.worker.min.mjs').read_bytes(),
}
blobs = {k: gzip.compress(v, compresslevel=9, mtime=0) for k,v in assets.items()}
blobs['nor'] = (N/'@tesseract.js-data/nor/4.0.0_best_int/nor.traineddata.gz').read_bytes()
tags = ''.join(f'<script type="application/octet-stream" id="bundle-{k}">{encode(v)}</script>\n' for k,v in blobs.items())
js = (src/'app.js').read_text().replace('{{DEMO_RECEIPT}}',encode((src/'K-142.png').read_bytes()))
js = js.replace('/* reader */', (src/'receipt.js').read_text())
js = js.replace('/* tools */', (src/'passkeys.js').read_text()+'\n'+(src/'controls.js').read_text()+'\n'+(src/'filings.js').read_text()+'\n'+(src/'calendar.js').read_text()+'\n'+(src/'advisor.js').read_text()+'\n'+(src/'poweroffice.js').read_text()+'\n'+(src/'orders.js').read_text().replace('{{MACHINE}}',(src/'excavator.svg').read_text().replace('\n',' ')))
s = (src/'index.html').read_text().replace('{{CSS}}',(src/'style.css').read_text()+'\n'+(src/'orders.css').read_text()).replace('{{APP}}',js)
s = re.sub(r'@\[([\w-]+)\]', icon, s)
s = s.replace('FONTDATA',encode((N/'@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2').read_bytes()))
s = s.replace('<script>ZIPLIB',tags+'<script>'+(N/'fflate/umd/index.js').read_text())
for pkg in ['fflate','lucide-static','@fontsource-variable/manrope','tesseract.js-core','pdfjs-dist']:
    s += '<!-- '+pkg+'\n'+(N/pkg/'LICENSE').read_text().replace('--','—')+' -->'
s += '<!-- Norwegian tessdata, Tesseract OCR project (Apache-2.0), distributed by @tesseract.js-data/nor (MIT). -->'
Path('Pocket-regnskap.html').write_text(s)
