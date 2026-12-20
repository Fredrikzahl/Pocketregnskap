import re,base64,pathlib as p
N=p.Path('node_modules')
src=p.Path("src")
js=(src/"app.js").read_text().replace("{{DEMO_RECEIPT}}",base64.b64encode((src/"K-142.png").read_bytes()).decode())
s=(src/"index.html").read_text().replace("{{CSS}}",(src/"style.css").read_text()).replace("{{APP}}",js)
s=re.sub(r'@\[([\w-]+)\]',lambda m:(N/('lucide-static/icons/'+m[1]+'.svg')).read_text().replace(chr(10)," ").split('<svg')[-1].join(['<svg aria-hidden="true" ','']),s)
s=s.replace('FONTDATA',base64.b64encode((N/'@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2').read_bytes()).decode()).replace('ZIPLIB',(N/'fflate/umd/index.js').read_text())
for pkg in ['fflate','lucide-static','@fontsource-variable/manrope']:s+='<!-- '+(N/pkg/'LICENSE').read_text().replace('--','—')+' -->'
p.Path('Pocket-regnskap.html').write_text(s)
