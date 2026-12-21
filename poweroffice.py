"""PowerOffice Go v2 demo. The only writes are a draft and its original file."""
import base64
import hashlib
import http.client
import json
import os
import re
import secrets
import threading
import time
from datetime import date
from decimal import Decimal
from uuid import UUID

HOST = 'goapi.poweroffice.net'
BASE = '/Demo/v2'
MANUAL = '/JournalEntryVouchers/ManualJournals'
PAY = {'1920 Bank / firmakort (debet)':1920, '1900 Kontanter':1900}
FILES = {'image/jpeg':('jpg',b'\xff\xd8\xff'), 'image/png':('png',b'\x89PNG\r\n\x1a\n'),
         'application/pdf':('pdf',b'%PDF-')}
_gate = threading.Lock()
_last = 0.0


class GoError(Exception):
    """Only safe, user-facing errors may cross the HTTP boundary."""


def check(value, message):
    if not value:
        raise GoError(message)


def configured(org):
    return all(os.getenv(name,'').strip() for name in
               ('POCKET_GO_DEMO_APP','POCKET_GO_DEMO_SUBSCRIPTION','POCKET_GO_DEMO_CLIENT_'+org))


def file_info(item):
    file = item.get('attachment') or {}
    kind = file.get('type')
    check(kind in FILES,'Legg ved PDF, JPG eller PNG.')
    raw = base64.b64decode(file['data'],validate=True)
    ext,magic = FILES[kind]
    check(raw.startswith(magic) and len(raw)<=10_000_000,'Ugyldig vedlegg. Kontroller originalen.')
    return kind,ext,raw


def purchase(book, key):
    a = book['entries'].get(key)
    check(a and a['id']==key and a['org']==book['firm']['org'] and not a['sales'],'Velg et kjøp i riktig selskap.')
    review = a.get('review') or {}
    check(review.get('approved') is True and review.get('by') not in a['contributors'],
          'En annen bruker må godkjenne kjøpet først.')
    check(not a.get('reconfirm') and not (a.get('reader') or {}).get('block'),
          'Kontroller MVA og originalbilag på nytt.')
    check(a.get('pay') in PAY and not review.get('allocation'),
          'Testkoblingen støtter enkle kjøp betalt med debetkort, bank eller kontanter.')
    date.fromisoformat(a['date'])
    kind,ext,raw = file_info(a)
    digest = hashlib.sha256(raw).hexdigest()
    party = ' '.join(a['party'].casefold().split())
    check(party and a['note'].strip(),'Oppgi leverandør og formål.')
    for other in book['entries'].values():
        if other['id']==key or other['sales']:
            continue
        same = (other['date']==a['date'] and other['cents']==a['cents'] and
                ' '.join(other['party'].casefold().split())==party)
        check(not same and (other.get('attachment') or {}).get('data')!=a['attachment']['data'],
              'Mulig dobbeltføring. Kontroller tilsvarende bilag i Oppfølging.')
    check(not any(k!=key and v.get('digest')==digest for k,v in book.get('go',{}).items()),
          'Originalen er allerede knyttet til en PowerOffice-overføring.')
    gross = a['cents']
    check(type(gross) is int and 0<gross<10**12 and a.get('gross')==gross,'Kontroller bruttobeløpet.')
    tax = 0
    if review.get('expenseAccount'):
        account=review['expenseAccount']
        check(not a.get('confirmed'),'Uforenlige MVA-valg.')
    else:
        lines=a['lines']
        if a.get('confirmed'):
            c=book['firm']
            tax=(gross+2)//5
            check(a['rate']=='25' and c['registered']=='Ja' and c.get('since') and a['date']>=c['since']
                  and a['tax']==tax and tax>0 and (a.get('registryInfo') or {}).get('vat') is not False,
                  'Kun fullt fradrag ved 25 % eller kjøp uten MVA-fradrag støttes.')
        else:
            check(a['rate']=='0','Avklar MVA før overføring.')
        check(len(lines)==(3 if tax else 2) and lines[0][0]=='Debet' and lines[0][2]==gross-tax
              and lines[-1]==['Kredit',a['pay'],gross] and
              (not tax or lines[1]==['Debet','2710 Inngående MVA',tax]),'Kontroller konteringen.')
        account=lines[0][1].split(' ')[0]
    check(re.fullmatch('[4-7][0-9]{3}',account),'Velg en ordinær kostnadskonto.')
    text=' · '.join(s.strip() for s in (a['party'],a.get('reference',''),a['note']) if s.strip())
    return dict(day=a['date'],gross=gross,tax=tax,debit=int(account),credit=PAY[a['pay']],
                text=text[:500],ref='Pocket-'+key,digest=digest,kind=kind,ext=ext),raw


def go_id(value):
    try:
        parsed=UUID(str(value))
        if parsed.int:
            return str(parsed)
    except ValueError:
        pass
    raise GoError('Ugyldig eller manglende bilags-ID i Go.')


def request(path,headers,body=None,expected=200,empty=False):
    global _last
    with _gate:
        time.sleep(max(0,_last+0.12-time.monotonic()))
        _last=time.monotonic()
    conn=http.client.HTTPSConnection(HOST,timeout=12)
    try:
        conn.request('GET' if body is None else 'POST',path,body,headers)
        res=conn.getresponse()
        if res.status!=expected:
            msg={401:'Kontroller demonøklene.',403:'Kontroller tilgangene i PowerOffice Go.',
                 429:'For mange forespørsler. Vent litt.',409:'Kontroller mulig duplikat i Go.'}
            raise GoError(f'PowerOffice svarte med HTTP {res.status}. '+msg.get(res.status,'Kontroller forespørselen i Go.'))
        if empty:
            return
        return json.loads(res.read(4_000_000))
    except (OSError,http.client.HTTPException,ValueError):
        raise GoError('Uklart svar fra PowerOffice. Kontroller status før nytt forsøk.') from None
    finally:
        conn.close()


def single(rows,test,label):
    found=[r for r in rows if test(r)]
    check(len(found)==1 and type(found[0].get('Id')) is int,
          'Fant ikke entydig aktiv '+label+' i Go. Kontroller oppsettet.')
    return found[0]


class Demo:
    def __init__(self,org):
        check(configured(org),'Mangler PowerOffice-demonøkler for selskapet.')
        credentials=os.environ['POCKET_GO_DEMO_APP']+':'+os.environ['POCKET_GO_DEMO_CLIENT_'+org]
        self.headers={'Ocp-Apim-Subscription-Key':os.environ['POCKET_GO_DEMO_SUBSCRIPTION'],
                      'Authorization':'Basic '+base64.b64encode(credentials.encode()).decode()}
        token=request('/Demo/OAuth/Token',{**self.headers,'Content-Type':'application/x-www-form-urlencoded'},
                      b'grant_type=client_credentials')
        check(isinstance(token,dict) and token.get('access_token'),'Ingen gyldig tilgang til PowerOffice Demo.')
        self.headers['Authorization']='Bearer '+token['access_token']
        company=self.get('/OrganizationSettings')
        check(str(company.get('OrganizationNumber','')).replace(' ','')==org,
              'Organisasjonsnummeret i PowerOffice avviker. Overføringen er stoppet.')
        check(self.get('/FinancialSettings').get('CurrencyCode')=='NOK','Kun Go-klienter med NOK støttes.')
        self.name=company.get('LegalName') or company.get('Name') or org

    def get(self,path):
        return request(BASE+path,self.headers)

    def balances(self,day):
        check(isinstance(day,str) and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}',day),'Kontroller dato.')
        date.fromisoformat(day)
        numbers=(1500,1920,2400,2740)
        rows=self.get('/TrialBalance?date='+day+'&accountNos=1500,1920,2400,2740&hideAccountsWithZeroBalance=false')
        output=[]
        for no in numbers:
            hits=[a for a in rows if a['AccountNo']==no]
            check(len(hits)<=1,'Flere saldolinjer per konto. Kontroller i Go.')
            if not hits:
                output.append(dict(no=no,name='',cents=None))
                continue
            row=hits[0]
            amount=Decimal(str(row['Balance']))*100
            check(amount.is_finite() and amount==amount.to_integral_value() and abs(amount)<2**53,'Uventet saldobeløp i Go.')
            output.append(dict(no=no,name=row.get('AccountName') or '',cents=int(amount)))
        return dict(day=day,name=self.name,accounts=output)

    def prepare(self,info):
        if info['tax']:
            vat_settings=self.get('/VatSettings')
            check(vat_settings.get('IsVatRegistered') is True and not vat_settings.get('UseVatCompensation'),
                  'Kontroller registrering og MVA-ordning i Go.')
        day=info['day']
        accounts=self.get(f"/GeneralLedgerAccounts?accountNos={info['debit']},{info['credit']}")
        codes=self.get('/VatCodes?includeExpired=true&isActive=true')
        line={'PostingDate':day,'CurrencyAmount':info['gross']/100,'CurrencyCode':'NOK',
              'Description':info['text']}
        for side,code in [('Debit','1' if info['tax'] else '0'),('Credit','0')]:
            no=info[side.lower()]
            acc=single(accounts,lambda a:a['AccountNo']==no and a['IsActive'] is True,'konto '+str(no))
            vat=single(codes,lambda v:v['Code']==code and v['IsActive'] is True and not v.get('IsCustom')
                       and v['Rate']==(0.25 if code=='1' else 0) and (v.get('ValidFrom') or '')<=day
                       and (v.get('ValidTo') or '9999-12-31')>=day,'MVA-kode '+code)
            check(not acc.get('IsDepartmentRequired') and not acc.get('IsProjectRequired') and
                  (not acc.get('IsVatCodeLocked') or acc.get('VatCodeId')==vat['Id']) and
                  acc.get('CurrencyCode') in (None,'','NOK'),'Kontroller dimensjoner, valuta eller låst MVA-kode i Go.')
            line[side+'AccountId']=acc['Id']
            line[side+'VatId']=vat['Id']
        return dict(VoucherDate=day,CurrencyCode='NOK',Description=info['text'],
                    ExternalImportReference=info['ref'],ManualVoucherLines=[line])

    def create(self,payload):
        data=request(BASE+MANUAL,{**self.headers,'Content-Type':'application/json'},
                     json.dumps(payload).encode(),201)
        return go_id(data.get('Id'))

    def attach(self,uid,info,raw):
        tag=secrets.token_hex(24)
        head=(f'--{tag}\r\nContent-Disposition: form-data; name="file"; filename="{info["ref"]}.{info["ext"]}"\r\n'
              f'Content-Type: {info["kind"]}\r\n\r\n')
        request(BASE+'/JournalEntryVouchers/'+go_id(uid)+'/VoucherPages',
                {**self.headers,'Content-Type':'multipart/form-data; boundary='+tag},
                head.encode()+raw+f'\r\n--{tag}--\r\n'.encode(),201,empty=True)

    def verify(self,uid,payload):
        voucher=self.get(MANUAL+'/'+go_id(uid))
        lines=voucher.get('ManualVoucherLines') or []
        check(go_id(voucher.get('Id'))==uid and all(voucher.get(k)==payload[k] for k in
              ('ExternalImportReference','VoucherDate','CurrencyCode')) and len(lines)==1,
              'Bilaget i Go samsvarer ikke med utkastet i Pocket.')
        expected=payload['ManualVoucherLines'][0]
        check(all(lines[0].get(k)==expected[k] for k in
                  ('DebitAccountId','CreditAccountId','DebitVatId','CreditVatId','CurrencyAmount')),
              'Beløp, konto eller MVA avviker i Go.')
        return [page['Id'] for page in voucher.get('Pages') or [] if page.get('Id') is not None]


def fingerprint(info,payload):
    return hashlib.sha256(json.dumps([info,payload],sort_keys=True).encode()).hexdigest()


def transfer(org,action,info,raw,prior,params,checkpoint):
    """No retry of a POST after an ambiguous response. Read back by id instead."""
    if action=='goPreview' and not configured(org):
        return dict(info=info,connected=False)
    api=Demo(org)
    if action=='goBalances':
        return api.balances(params.get('day'))
    if action=='goCheck':
        return dict(name=api.name)
    if action in ('goPreview','goSend'):
        check(not prior,'Kjøpet har allerede en overføring.')
        payload=api.prepare(info)
        stamp=fingerprint(info,payload)
        if action=='goPreview':
            return dict(info=info,connected=True,name=api.name,stamp=stamp)
        check(params.get('stamp')==stamp,'Kontoplan eller bilag er endret. Kontroller forslaget på nytt.')
    else:
        check(prior and prior['phase']!='verified','Ingen uavklart overføring.')
        payload=prior['payload']
        check(prior['stamp']==fingerprint(info,payload),'Grunnlaget er endret. Kontroller direkte i Go.')

    receipt=prior or dict(digest=info['digest'],payload=payload,stamp=stamp,name=api.name)
    result={}
    def save(phase,**values):
        receipt.update(phase=phase,**values)
        result.update(checkpoint(receipt))

    try:
        if action=='goSend':
            save('creating')
            uid=api.create(payload)
            save('created',uid=uid)
        else:
            uid=go_id(receipt.get('uid') or params.get('uid'))
        pages=api.verify(uid,payload)
        if action=='goVerify':
            if pages:
                check(receipt['phase']=='upload','Kontroller vedlegget manuelt i Go. Pocket har ikke sendt et vedlegg.')
            elif receipt['phase']=='upload':
                raise GoError('Go viser ingen sider ennå. Sjekk Go manuelt før du gjør noe mer.')
            else:
                save('created',uid=uid)
                return result
        elif action in ('goSend','goAttach'):
            check(receipt['phase']=='created' and not pages,'Sjekk eksisterende vedlegg i Go.')
            save('upload')
            api.attach(uid,info,raw)
            pages=api.verify(uid,payload)
        check(len(pages)==1 and type(pages[0]) is int,'Kan ikke bekrefte én vedleggsside. Kontroller bilaget i Go.')
        save('verified',uid=uid,page=pages[0])
    except (GoError,KeyError,TypeError,ValueError,AttributeError) as error:
        message=str(error) if isinstance(error,GoError) else 'Uventet svar. Kontroller bilaget i Go.'
        if not result:
            raise GoError(message) from None
        result['warning']=message
    return result
