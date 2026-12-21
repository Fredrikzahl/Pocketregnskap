"""Kjør med Python 3, åpne http://localhost:8151/"""
import os
import advisor
from passkeys import KeyErrorResponse
from vault import Vault, Refused
os.umask(0o077)
port=int(os.environ.get("POCKET_PORT",8151))
import http.server as h,urllib.request as u,re,pathlib,json
class Handler(h.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_POST(self):
  host=self.headers.get('Host')
  if (host != f'localhost:{port}' or
      self.headers.get('Origin')!='http://'+host or
      self.path!='/api' or self.headers.get_content_type()!='application/json'):
   return self.send_error(403)
  try:
   n=int(self.headers['Content-Length'])
   if not 0<n<=160000000:return self.send_error(413)
   request=json.loads(self.rfile.read(n))
   result=vault.call(request,self.headers.get('X-Pocket',''))
   if request.get('op')=='advisor':
    result={'indices':advisor.select_topics(request.get('question'),request.get('topics'))}
   status=200
  except (Refused, KeyErrorResponse) as e:
   result={'error':str(e)}
   status=403
  except (TypeError,ValueError,KeyError,AttributeError,IndexError,OverflowError):
   status=400
   result={'error':'Ugyldig innhold. Kontroller feltene.'}
  except Exception:
   status=500
   result={'error':'Lagringen feilet. Kontroller disk og server.'}
  data=json.dumps(result).encode()
  self.send_response(status)
  self.send_header('Content-Type','application/json')
  self.send_header('Cache-Control','no-store')
  self.send_header('X-Content-Type-Options','nosniff')
  self.end_headers()
  self.wfile.write(data)
 def do_GET(self):
  if self.headers.get('Host') not in [f'127.0.0.1:{port}',f'localhost:{port}']:return self.send_error(403)
  kind='application/json'
  if self.path=='/' and self.headers.get('Host')==f'127.0.0.1:{port}':
   self.send_response(302)
   self.send_header('Location',f'http://localhost:{port}/')
   self.end_headers()
   return
  if self.path=='/':
   body=pathlib.Path(__file__).with_name('Pocket-regnskap.html').read_bytes()
   body=body.replace(b'<html lang="nb">',b'<html lang="nb" data-server="setup">' if vault.setup else b'<html lang="nb" data-server="login">',1)
   if advisor.enabled():
    body=body.replace(b'<html lang="nb" data-server',b'<html lang="nb" data-advisor="yes" data-server',1)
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
if __name__=='__main__':
 server=h.ThreadingHTTPServer(('127.0.0.1',port),Handler)
 port=server.server_port
 vault=Vault(os.environ.get('POCKET_DATA',pathlib.Path.home()/'.pocketregnskap'),port=port)
 print(f'Pocket-regnskap · http://localhost:{port}',flush=True)
 if vault.setup:print('Engangskode for eier:',vault.setup,flush=True)
 if os.environ.get('POCKET_OPEN')=='1':
  import webbrowser
  webbrowser.open(f'http://localhost:{port}/')
 server.serve_forever()
