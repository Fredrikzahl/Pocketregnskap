"""Kjør med Python 3, åpne http://127.0.0.1:8151/"""
import os
port=int(os.environ.get("POCKET_PORT",8151))
import http.server as h,urllib.request as u,re,pathlib,json
class Handler(h.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.headers.get('Host') not in [f'127.0.0.1:{port}',f'localhost:{port}']:return self.send_error(403)
  kind='application/json'
  if self.path=='/':
   body=pathlib.Path(__file__).with_name('Pocket-regnskap.html').read_bytes()
   kind='text/html; charset=utf-8'
  else:
   if re.fullmatch('/oppslag/br/[0-9]{9}',self.path):url='https://data.brreg.no/enhetsregisteret/api/enheter/'+self.path[-9:]
   elif self.path=='/oppslag/alt/':url='https://platform.altinn.no/resourceregistry/api/v1/resource/app_skd_mva-melding-innsending-v1'
   elif re.fullmatch('/oppslag/fx/[A-Z]{3}/[0-9]{4}-[0-9]{2}-[0-9]{2}',self.path):
    code,date=self.path.split('/')[-2:]
    url=f'https://data.norges-bank.no/api/data/EXR/B.{code}.NOK.SP?format=csv&startPeriod={date}&endPeriod={date}&locale=no'
    kind='text/csv; charset=utf-8'
   else:return self.send_error(404)
   try:
    with u.urlopen(url,timeout=7) as response:body=response.read(500000)
    if kind=='application/json':json.loads(body)
    elif b'OBS_VALUE' not in body:return self.send_error(502)
   except Exception:return self.send_error(502)
  self.send_response(200);self.send_header('Content-Type',kind);self.send_header('Cache-Control','no-store');self.send_header('X-Frame-Options','DENY');self.end_headers();self.wfile.write(body)
if __name__=='__main__':h.ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
