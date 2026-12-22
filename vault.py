"""Local single-owner service. Every read and change is scoped on the server."""
import poweroffice as go
import base64
import json
import os
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from passkeys import Passkeys, code_hash, new_codes, sensitive

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt


class Refused(Exception):
    pass


def require(ok, msg='Du har ikke tilgang til denne handlingen.'):
    if not ok:
        raise Refused(msg)


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()


def derive(password, salt):
    require(isinstance(password, str) and 12 <= len(password.strip()) <= 200,
            'Velg et passord på 12–200 tegn.')
    return base64.urlsafe_b64encode(Scrypt(salt=salt, length=32, n=2**16, r=8, p=1).derive(password.encode()))


def password_ok(account,request):
    hashed = derive(request['password'],bytes.fromhex(account['salt'])).decode()
    return secrets.compare_digest(account['password'],hashed)


def org_valid(s):
    return (re.fullmatch('[0-9]{9}', s) and int(s) and
            sum(int(x)*int(y) for x,y in zip(s,'327654321')) % 11 == 0)


def entry_hold(item, firm):
    if item.get('reconfirm'):
        return True
    if item.get('reader') and item['reader'].get('block'):
        return True
    if not item.get('sales') and not item.get('attachment'):
        return True
    if item.get('confirmed'):
        if item.get('rate') not in ('12','15','25'):
            return True
        amount, rate = item['cents'], int(item['rate'])
        divisor = 100 if item['sales'] else 100+rate
        tax = (amount*rate + divisor//2)//divisor
        gross = amount+tax if item['sales'] else amount
        if item['tax']!=tax or item['gross']!=gross or not item['lines']:
            return True
        return (firm.get('registered') != 'Ja' or not firm.get('since')
                or item['date'] < firm['since'] or not item.get('rate') in ('12','15','25'))
    return item.get('rate') != '0'


# Commercial orders stay separate from the accounting entries until delivery.
def order_key(value):
    require(isinstance(value, str) and re.fullmatch('[a-f0-9-]{36}', value))
    return value


def order_day(value):
    from zoneinfo import ZoneInfo
    require(re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value), 'Kontroller datoen.')
    return datetime.fromisoformat(value).date() <= datetime.now(ZoneInfo('Europe/Oslo')).date()


def order_amount(item):
    basis = item['unit'] * item['qty']
    if item['model'] == 'direct':
        return basis + item['freight']
    if item['model'] == 'fixed':
        return item['fee']
    return (basis * item['fee'] + 5000) // 10000


def save_order(book, d, user):
    orders = book.setdefault('orders', {})
    key = order_key(d['id'])
    old = orders.get(key)
    linked = next((a for a in book['entries'].values() if a.get('orderId')==key and a['sales']), None)
    if d['op'] == 'order':
        require(not linked and not (old or {}).get('invoice'), 'Ordren har allerede et fakturagrunnlag.')
        src = d['item']
        item = dict(id=key, org=book['firm']['org'])
        require(src['org']==item['org'] and src['id']==key)
        for name, limit in [('ref',32),('client',120),('kind',20),('product',150),('serial',80),
                            ('partner',120),('model',10),('status',16),('site',100),('day',10),
                            ('follow',10),('memo',2300),('address',160)]:
            val = src.get(name,'')
            require(isinstance(val,str) and len(val)<=limit, 'Kontroller ordrefeltene.')
            item[name] = val.strip()
        require(re.fullmatch('[A-Z0-9][A-Z0-9./_-]{0,31}',item['ref']) and item['product'] and item['client'],
                'Fyll ut ordrenummer, kunde og beskrivelse.')
        require(not any(a['id']!=key and a['ref']==item['ref'] for a in orders.values()), 'Ordrenummeret er i bruk.')
        require(item['kind'] in ('new','used','tools','rent','parts','care','consult','web','finance','other'))
        require(item['status'] in ('lead','quote','confirmed','preparing','transit','delivered','lost'))
        require(item['model'] in ('direct','fixed','percent'))
        for name in ['qty','unit','fee','freight','cost']:
            val = src[name]
            require(type(val) is int and 0<=val<10**12, 'Kontroller prisene.')
            item[name] = val
        require(1<=item['qty']<=99999 and item['unit']*item['qty']<10**12
                and order_amount(item)<10**12,'Kontroller antall og beløp.')
        if item['model']=='direct':
            require(not item['fee'] and not item['partner'])
        else:
            require(not item['freight'] and item['partner'] and
                    (item['model']!='percent' or item['fee']<=10000),'Kontroller partner og provisjon.')
        if item['follow']:
            order_day(item['follow'])
        delivered = item['day'] and order_day(item['day'])
        if item['status']=='delivered':
            require(delivered and item['site'] and order_amount(item)>0,
                    'Bekreft leveringsdato, sted og avtalt beløp før fakturering.')
    else:
        require(old and linked and d.get('confirm') is True)
        item = dict(old)
        day = d['day']
        require(order_day(day), 'Datoen kan ikke være i fremtiden.')
        if d['op']=='issued':
            require(not old.get('invoice') and linked.get('review',{}).get('approved') and
                    not entry_hold(linked,book['firm']), 'Godkjent grunnlag kreves først.')
            number = d['number'].strip().upper()
            require(re.fullmatch('[A-Z0-9][A-Z0-9./_-]{0,39}',number) and day>=linked['date'] and
                    not any(a.get('invoice')==number for a in orders.values()),'Sjekk fakturanummer og dato.')
            item.update(invoice=number,issued=day)
        else:
            require(old.get('invoice') and not old.get('paid') and day>=old['issued'], 'Sjekk faktura og betalingsdato.')
            item['paid'] = day
    item.update(changed=now(), by=user)
    orders[key]=item
    event(book,user,{'order':'Lagret ordre','issued':'Fakturert eksternt','paid':'Betaling bekreftet'}[d['op']],
          id=key, ref=item['ref'], status=item['status'])
    return item


def check_order_entry(book, entry, role, prior=None):
    key = entry.get('orderId')
    if not key and not (prior or {}).get('orderId'):
        return
    require(role in ('eier','regnskap'))
    require(not prior or prior.get('orderId')==key and prior['sales']==entry['sales'])
    order = book.get('orders',{}).get(order_key(key))
    require(order, 'Velg en ordre i dette selskapet.')
    if not entry['sales']:
        return
    require(order['status']=='delivered' and not order.get('invoice') and
            not any(a.get('orderId')==key and a['sales'] and a['id']!=entry['id'] for a in book['entries'].values()),
            'Levering må bekreftes. Ordren kan bare ha ett fakturagrunnlag.')
    require(entry['reference']==order['ref'] and entry['party']==(order['partner'] or order['client']) and
            entry['cents']==order_amount(order) and entry['delivery']==order['day'] and entry['place']==order['site']
            and entry['due']>=entry['date']>=order['day'], 'Fakturagrunnlaget må samsvare med ordren.')
    for date in (entry['due'],entry['date']):
        order_day(date)
    recipient=entry.get('customer','').strip()
    require((org_valid(recipient) if recipient.isdigit() else len(recipient)>=6) and
            (not order['address'] or order['address']==recipient) and entry.get('note','').strip(),
            'Kontroller navn, adresse eller organisasjonsnummer mot ordren.')
    if entry['rate']=='0':
        require(entry['gross']==entry['cents'] and not entry['tax'] and not entry.get('confirmed'))
    if entry.get('confirmed'):
        require(not entry_hold(entry,book['firm']),'Kontroller MVA mot ordren.')
    if entry.get('lines'):
        require(sum(n for side,account,n in entry['lines'] if side=='Debet')==entry['gross'],
                'Kontroller fakturabeløpet mot konteringsforslaget.')


def payroll_hold(item, firm):
    a = item['a']
    if any(not firm.get(k) for k in ('unit','zone','aga','holiday')):
        return True
    if item.get('basis') != [firm.get(k,'') for k in PAY_FIELDS]:
        return True
    zone = re.sub(r'^(SONE)?\s*','',firm['zone'].upper().strip())
    rates = {'I':14.1,'IA':14.1,'II':10.6,'III':6.4,'IV':5.1,'IVA':7.9,'V':0,
             '1':14.1,'1A':14.1,'2':10.6,'3':6.4,'4':5.1,'4A':7.9,'5':0}
    rate = float(a['aga'].replace(',','.'))
    return (not a['day'].startswith('2026-') or bool(item.get('issues')) or
            float(firm['aga'].replace(',','.')) != rate or
            float(firm['holiday'].replace(',','.')) != float(a['holiday'].replace(',','.')) or
            ((rates.get(zone) != rate or zone in ('IA','1A') or
              re.search('landbruk|fiske|jordbruk',firm.get('industry',''),re.I)) and
             len(a.get('exception','').strip())<12))


PAY_FIELDS = ['unit','zone','aga','holiday','pension','legal','industry','municipality']
PAY_FORMS = ('amelding','inntekt')
FORM_IDS = ('mva','amelding','skattas','skattenk','ars','aksjer','samordnet','eiere','registrering','inntekt')
ROLES = ('registrer','regnskap','lonn')
STORES = ('entries','wages','forms')


def payroll(store, item):
    return store == 'wages' or (store == 'forms' and item.get('kind') in PAY_FORMS)


def allowed(role, store, item, review=False):
    if role == 'eier':
        return True
    if payroll(store,item):
        return role == 'lonn'
    return role == 'regnskap' or (role == 'registrer' and store == 'entries' and not review)


def event(book, user, action, **kw):
    book['log'].append(dict(at=now(), user=user, action=action, **kw))


def past_reviews(item):
    history = list(item.get('history', []))
    if item.get('review'):
        history.append(dict(item['review'], question=item.get('question',''),
                            party=item.get('party',''), cents=item.get('cents',0),
                            note=item.get('note','')))
    return history


def allocate(item, firm, request):
    """Validate the accountant's allocation and generate balanced purchase lines in øre."""
    parts = request.get('parts')
    require(isinstance(parts,list) and 1 <= len(parts) <= 20)
    require(not item['sales'] and item.get('attachment') and not item.get('reconfirm'))
    scan = item.get('reader') or {}
    detected = scan.get('splitRates') or []
    require(not scan.get('block') or len(detected)>1, 'Lesesperren må avklares først.')
    credit = item.get('pay')
    if credit == 'Privat utlegg':
        require(item.get('payer','').strip(),'Oppgi hvem som la ut.')
        account = request.get('credit','')
        require(re.fullmatch('2[0-9]{3}',account) and not account.startswith('27'),
                'Velg en gyldig motkonto i klasse 2 utenfor MVA-gruppen.')
        credit = account+' Privat utlegg'
    else:
        require(credit in ('1920 Bank / firmakort (debet)','2400 Leverandørgjeld (ubetalt)','1900 Kontanter'))
    total = tax = 0
    lines = []
    for part in parts:
        require(isinstance(part,dict))
        cost, rate = part.get('cost',''), part.get('rate')
        amount, deduction = part.get('amount'), part.get('deduction')
        require(re.fullmatch('[4-7][0-9]{3}',cost) and rate in ('0','12','15','25'))
        require(type(amount) is int and amount>0 and type(deduction) is int)
        maximum = (amount*int(rate)+(100+int(rate))//2)//(100+int(rate))
        require(0<=deduction<=maximum,'Fradraget overstiger MVA på linjen.')
        if deduction:
            require(firm.get('registered')=='Ja' and firm.get('since') and item.get('date','')>=firm['since'],
                    'Kontroller selskapets MVA-registrering og dato.')
            require((item.get('registryInfo') or {}).get('vat') is not False)
            require(re.fullmatch('271[0-9]',part.get('vat','')),'Kontroller konto for inngående MVA.')
        lines.append(['Debet',cost+' Kostnad',amount-deduction,rate])
        if deduction:
            lines.append(['Debet',part['vat']+' Inngående MVA',deduction,rate])
        tax += deduction
        total += amount
    require(total==item['cents'],'Fordelingen må stemme med hele bilaget.')
    rates = {part['rate'] for part in parts}
    if detected:
        require(rates==set(detected),'Bruk alle satsene på bilaget.')
    elif item.get('rate'):
        require(rates=={item['rate']},'Kontroller satsen mot originalen.')
    lines.append(['Kredit',credit,total,''])
    return dict(lines=lines,tax=tax)


def invalidate(book):
    for store in STORES:
        for item in book[store].values():
            if store=='entries':
                item['history']=past_reviews(item)
            item.pop('review',None)


def visible_deadlines(book, role):
    return {k:v for k,v in book.get('deadlines',{}).items() if allowed(role,'forms',v)}


def go_receipt(record):
    return {k:record[k] for k in ('phase','uid','by','at','name','page') if k in record}


def read_book(book, role):
    firm = dict(book['firm'])
    if role not in ('eier','lonn'):
        for key in ['aga','zone','holiday','pension','payroll']:
            firm.pop(key,None)
    if role not in ('eier','regnskap'):
        for key in ['profit','loss','prepaid','bank','to','system']:
            firm.pop(key,None)
    data = dict(firm=firm, deadlines=visible_deadlines(book,role), revision=book['revision'], role=role,
                plan=book['plan'] if role in ('eier','regnskap') else {})
    for store in STORES:
        data[store] = [a for a in book[store].values() if allowed(role,store,a)]
    if role in ('eier','regnskap'):
        data.update(orders=list(book.get('orders',{}).values()),go={k:go_receipt(v) for k,v in book.get('go',{}).items()},
                    goReady=go.configured(firm['org']))
    if role == 'eier':
        data.update(members=book['members'], log=book['log'][-100:], backup=book.get('backup'))
    return data


def atomic(path, content):
    tmp = path.with_suffix('.tmp')
    with tmp.open('wb') as f:
        f.write(content)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp,path)


class Vault:
    def __init__(self, directory, port=8151):
        self.keys = Passkeys(port)
        root = Path(directory)
        root.mkdir(mode=0o700,parents=True,exist_ok=True)
        self.path = root / 'pocket.bin'
        key = root / 'server.key'
        if not key.exists():
            if self.path.exists():
                raise RuntimeError('Nøkkelfil mangler. Bevar arkivet og hent riktig nøkkel.')
            atomic(key,Fernet.generate_key())
        self.cipher = Fernet(key.read_bytes())
        self.lock = threading.Lock()
        self.sessions = {}
        self.failures = []
        self.setup = None if self.path.exists() else secrets.token_urlsafe(16)

    def save(self,state):
        data = self.cipher.encrypt(encode(state))
        if self.path.exists():
            # Keep the state before the first change each day in a seven-slot ring.
            slot = self.path.with_name('dag-%d.bin'%datetime.now().weekday())
            if not slot.exists() or datetime.fromtimestamp(slot.stat().st_mtime).date()!=datetime.now().date():
                atomic(slot,self.path.read_bytes())
        atomic(self.path,data)

    def load(self):
        return (json.loads(self.cipher.decrypt(self.path.read_bytes())) if self.path.exists()
                else {'users':{},'books':{}})

    def call(self, data, token):
        try:
            with self.lock:
                result=self.handle(self.load(),data,token)
            # Network calls never hold the vault lock.
            return result() if callable(result) else result
        except go.GoError as error:
            raise Refused(str(error)) from None

    def go_job(self, book, d, user, token):
        org,key,op=d['org'],d.get('id',''),d['op']
        revision=book['revision']
        prior=book.get('go',{}).get(key)
        info=raw=None
        if op not in ('goCheck','goBalances'):
            require(re.fullmatch('[a-f0-9-]{36}',key))
            info,raw=go.purchase(book,key)
        if op in ('goSend','goAttach'):
            require(d.get('confirm') is True and d.get('target')==org,'Bekreft riktig demoselskap.')

        def checkpoint(record):
            nonlocal revision
            with self.lock:
                state=self.load()
                live=state['books'][org]
                require(live['revision']==revision,'Endret under overføring. Logg inn igjen og sjekk Go før du fortsetter.')
                require(token in self.sessions and self.sessions[token][1]>time.monotonic(),'Logg inn på nytt.')
                record.update(by=user,at=now())
                live.setdefault('go',{})[key]=record
                event(live,user,'PowerOffice Demo · '+record['phase'],id=key,uid=record.get('uid'))
                revision+=1
                live['revision']=revision
                self.save(state)
                return dict(revision=revision,receipt=go_receipt(record))

        return lambda: go.transfer(org,op,info,raw,prior,d,checkpoint)

    def handle(self, state, d, token):
        users, books = state['users'], state['books']
        op = d['op']
        t = time.monotonic()
        self.sessions = {k:v for k,v in self.sessions.items() if v[1] > t}
        if op=='passkeyOptions':
            return self.keys.begin_login()
        if op=='passkeyFinish':
            name, codes = self.keys.enroll(users, token if token in self.sessions else '', d['proof'])
            self.sessions = {k:v for k,v in self.sessions.items() if v[0]!=name or k==token}
            for b in books.values():
                if users[name]['owner'] or name in b['members']:
                    event(b,name,'Registrerte ny passnøkkel')
            self.save(state)
            return dict(codes=codes)
        if op in ('login','passkeyLogin','recover','passkeyStart'):
            self.failures = [f for f in self.failures if f>t-60]
            require(len(self.failures)<8,'For mange forsøk. Vent ett minutt.')
            self.failures.append(t)
            error = 'Sjekk brukernavn, passord og eventuell engangskode.'
            if op=='passkeyLogin':
                name=self.keys.login(users,d['proof'])
                account=users[name]
            elif op=='passkeyStart':
                require(token in self.sessions,'Logg inn på nytt.')
                name=self.sessions[token][0]
                account=users[name]
                require(not account.get('passkey') and password_ok(account,d),error)
                self.failures.pop()
                return self.keys.begin_enrollment(name,token,account)
            else:
                name = d['user'].strip().lower()
                require(re.fullmatch('[a-z0-9._-]{2,40}',name),'Bruk 2–40 tegn i brukernavnet (a–z, tall, punktum, bindestrek eller understrek).')
                account = users.get(name)
                if op=='recover':
                    recovery=code_hash(d['recovery'])
                    require(account and account.get('passkey') and password_ok(account,d) and
                            recovery in account.get('reserves',[]),'Sjekk brukernavn, passord og reservekode.')
                    self.failures.pop()
                    return self.keys.begin_enrollment(name,'',account,recovery)
                if not users or (account and 'invite' in account):
                    code = self.setup if not users else account['invite']
                    require(code and secrets.compare_digest(d.get('code','').strip(),code)
                            and (not users or account['until']>time.time()),error)
                    salt = secrets.token_bytes(16)
                    account = dict(owner=not users,salt=salt.hex(),password=derive(d['password'],salt).decode())
                else:
                    require(account and password_ok(account,d),error)
                    require(not account.get('passkey'),'Bruk passnøkkel eller velg «Mistet passnøkkel».')
            prior = op=='passkeyLogin' and account.get('acceptedAt') and account.get('version')=='1.0'
            require((prior or d.get('accepted') is True) and d.get('version')=='1.0','Godta gjeldende vilkår først.')
            op='login'
            if 'acceptedAt' not in account:
                account.update(acceptedAt=now(),version=d['version'])
            users[name]=account
            for b in books.values():
                if account['owner'] or name in b['members']:
                    event(b,name,'Logget inn')
            self.save(state)
            self.setup=None
            self.failures.pop()
            token=secrets.token_urlsafe(32)
            self.sessions[token]=(name,t+900)
        require(token in self.sessions,'Logg inn på nytt.')
        user=self.sessions[token][0]
        if op=='ping':
            if d.get('active') is True:
                self.sessions[token]=(user,t+900)
            book=books.get(d.get('org'))
            if book and book['revision']!=d.get('revision'):
                role='eier' if users[user]['owner'] else book['members'].get(user)
                require(role)
                return dict(deadlines=visible_deadlines(book,role),revision=book['revision'])
            return {}
        self.sessions[token]=(user,t+900)
        acc=users[user]
        owner=acc['owner']
        if op=='logout':
            self.sessions.pop(token,None)
            return {}
        if op=='login':
            return dict(token=token, user=user, owner=owner, hasKey=bool(acc.get('passkey')), acceptedAt=acc['acceptedAt'],
                        books=[read_book(b,'eier' if owner else b['members'][user]) for b in books.values()
                               if owner or user in b['members']])
        if op=='codes':
            require(acc.get('passkey'))
            challenge=self.keys.authorize(d,token,acc)
            if challenge:
                return challenge
            codes=new_codes(acc)
            self.save(state)
            return dict(codes=codes)
        org=d['org']
        require(org_valid(org),'Ugyldig organisasjonsnummer.')
        book=books.get(org)
        if book is None:
            require(owner and op in ('firm','restore') and len(books)<5)
            book=dict(revision=0, members={}, entries={}, wages={}, forms={}, plan={}, log=[])
        role='eier' if owner else book['members'].get(user)
        require(role)
        require(book['revision']==d.get('revision'),'Andre har gjort endringer. Logg inn på nytt for å hente siste versjon.')
        if acc.get('passkey') and sensitive(d,book):
            challenge=self.keys.authorize(d,token,acc)
            if challenge:
                return challenge
        result={}
        if op in ('goCheck','goBalances','goPreview','goSend','goVerify','goAttach'):
            require(role in ('eier','regnskap'))
            return self.go_job(book,d,user,token)
        if op=='advisor':
            require(role in ('eier','regnskap'))
            return {}
        if op=='verify':
            return {}
        if op=='firm':
            require(owner)
            firm=d['item']
            require(firm['org']==firm['id']==org and all(isinstance(x,str) for x in firm.values())
                    and firm['registered'] in ('Ja','Nei','Uavklart') and firm['firm'].strip())
            prev=book.get('firm',{})
            if any(prev.get(k)!=firm.get(k) for k in ('registered','since')):
                for row in book['entries'].values():
                    if row.get('confirmed'):
                        row['reconfirm']=True
            book['firm']=firm
            invalidate(book)
            event(book,user,'Lagret firmakort')
        elif op=='access':
            require(owner)
            name=d['user'].strip().lower()
            require(re.fullmatch('[a-z0-9._-]{2,40}',name) and name!=user,'Velg et annet gyldig brukernavn.')
            grant=d['role']
            require(grant in ROLES or grant=='fjern')
            if grant=='fjern':
                require(name in book['members'])
                book['members'].pop(name)
            else:
                if name not in users or 'invite' in users[name]:
                    result['code']=secrets.token_urlsafe(16)
                    users[name]={'invite':result['code'],'until':time.time()+86400}
                book['members'][name]=grant
            self.sessions={k:v for k,v in self.sessions.items() if v[0]!=name}
            if grant=='fjern' and 'invite' in users[name] and all(name not in b['members'] for b in books.values()):
                del users[name]
            event(book,user,'Tilgang · '+name+' · '+grant)
        elif op in ('order','issued','paid'):
            require(role in ('eier','regnskap'))
            result['order'] = save_order(book,d,user)
        elif op=='deadline':
            kind=d['kind']
            require(kind in FORM_IDS and allowed(role,'forms',dict(kind=kind)))
            key=d['key']
            require(re.fullmatch(kind+r'/[0-9a-z-]{1,48}',key))
            day=d['day']
            require(re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}',day))
            try:
                datetime.fromisoformat(day)
            except ValueError:
                raise Refused('Kontroller datoen.')
            records=book.setdefault('deadlines',{})
            if d.get('reset') is True:
                records.pop(key,None)
            else:
                period=d['period'].strip()
                require(0<len(period)<=60 and type(d['done']) is bool)
                records[key]=dict(kind=kind,period=period,day=day,done=d['done'],by=user,at=now())
            event(book,user,'Frist tilbakestilt' if d.get('reset') else 'Frist utført' if d['done'] else 'Åpen frist',id=key,day=day)
            result['deadlines']=visible_deadlines(book,role)
        elif op=='plan':
            require(role in ('eier','regnskap') and isinstance(d['item'],dict))
            book['plan']=d['item']
        elif op in ('save','review','delete'):
            store, id_=d['store'],d['id']
            require(store in STORES and re.fullmatch('[a-f0-9-]{36}',id_))
            if store=='entries' and id_ in book.get('go',{}):
                require(op=='review' and not book[store][id_].get('review'),
                        'Bilaget er låst etter overføringsforsøk. Kontroller i PowerOffice Go.')
            records=book[store]
            old=records.get(id_)
            require(not old or allowed(role,store,old))
            if store=='entries' and old and old.get('orderId') and old['sales']:
                linked=book['orders'][old['orderId']]
                require(not linked.get('invoice') or op=='review' and not old.get('review'),
                        'Grunnlaget er låst etter ekstern fakturering.')
            if op=='save':
                item=d['item']
                require(item['id']==id_ and item['org']==org and allowed(role,store,item))
                require(not old or old['org']==org)
                if role=='registrer' and old:
                    require(user==old['author'])
                if store=='forms':
                    require(item['kind'] in FORM_IDS and (not old or old['kind']==item['kind']))
                if store=='entries':
                    check_order_entry(book,item,role,old)
                    item['history']=result['history']=past_reviews(old or {})
                    for field,limit in [('payer',100),('question',350)]:
                        require(isinstance(item.get(field,''),str) and len(item.get(field,''))<=limit)
                    require(isinstance(item['sales'],bool) and isinstance(item['cents'],int) and item['cents']>0)
                    require(all(isinstance(n,int) and n>=0 and side in ('Debet','Kredit') for side,k,n in item['lines'])
                            and sum(n if side=='Debet' else -n for side,k,n in item['lines'])==0)
                    if item.get('attachment'):
                        file=item['attachment']
                        require(file['type'] in ('image/jpeg','image/png','application/pdf') and
                                0<len(base64.b64decode(file['data'],validate=True))<=10000000)
                item.pop('review',None)
                item.pop('reconfirm',None)
                item.update(author=user, changed=now(), contributors=sorted(set((old or {}).get('contributors',[])+[user])))
                records[id_]=item
                result.update(author=user,changed=item['changed'],contributors=item['contributors'])
            elif op=='delete':
                require(old and (owner or (old['author']==user and not old.get('review'))))
                del records[id_]
            else:
                require(old and allowed(role,store,old,True))
                require(d.get('decision') in ('approved','returned'))
                require(user not in old['contributors'],'En annen bruker må kontrollere utkastet.')
                require(d.get('confirm') is True)
                approved=d.get('decision')=='approved'
                comment=d.get('comment','').strip()[:500]
                require(approved or comment,'Skriv hva som må rettes.')
                account=d.get('expenseAccount','')
                allocation=None
                if approved:
                    if store=='entries':
                        require(not old.get('question') or comment,'Svar på spørsmålet før godkjenning.')
                        if 'parts' in d:
                            require(role=='regnskap' and comment and not account,'Regnskapsfører må begrunne fordelingen.')
                            allocation=allocate(old,book['firm'],d)
                        elif account:
                            require(role=='regnskap' and comment and re.fullmatch('[4-7][0-9]{3}',account))
                            require(not old['sales'] and not old.get('confirmed') and not old.get('reconfirm'))
                            require(old.get('attachment') and not (old.get('reader') or {}).get('block'))
                            require(old.get('pay') in ('1920 Bank / firmakort (debet)','2400 Leverandørgjeld (ubetalt)','1900 Kontanter'))
                        else:
                            require(old.get('pay')!='Privat utlegg','Regnskapsfører må avklare motkonto.')
                            require(not entry_hold(old,book['firm']),'Avklar dokumentasjon og MVA først.')
                            require(old['lines'] and all(re.match('[0-9]{4} ',k) for _,k,_ in old['lines']),'Kontroller konto først.')
                    if store=='wages':
                        require(not payroll_hold(old,book['firm']),'Avklar lønnsgrunnlaget først.')
                    if store=='forms':
                        legal=book['firm'].get('legal')
                        require(not (legal=='AS' and old['kind']=='skattenk' or
                                     legal=='ENK' and old['kind'] in ('skattas','aksjer','eiere')))
                        require(old['period'].strip() and old['responsible'].strip() and len(old['fields'])==4 and
                                all(s.strip() for s in old['fields']) and old['checked'] is True,'Fyll ut og bekreft alle punktene.')
                if store=='entries':
                    old['history']=result['history']=past_reviews(old)
                old['review']=result['review']=dict(by=user,at=now(),approved=approved,comment=comment)
                if allocation:
                    old['review']['allocation']=allocation
                if approved and store=='entries' and account:
                    old['review']['expenseAccount']=account
            event(book,user,{'save':'Lagret','delete':'Slettet','review':'Godkjent' if d.get('decision')=='approved' else 'Returnert'}[op],store=store,id=id_)
        elif op=='backup':
            require(owner)
            salt=secrets.token_bytes(16)
            cipher=Fernet(derive(d['password'],salt))
            copy={k:v for k,v in book.items() if k not in ('members','revision')}
            result['file']='POCKET1.'+salt.hex()+'.'+cipher.encrypt(encode(copy)).decode()
            book['backup']=result['backup']=now()
            event(book,user,'Opprettet kryptert kopi')
        elif op=='restore':
            require(owner and d.get('confirm')==org)
            try:
                tag,salt,ciphertext=d['file'].split('.')
                require(tag=='POCKET1' and len(salt)==32)
                data=Fernet(derive(d['password'],bytes.fromhex(salt))).decrypt(ciphertext.encode())
                saved=json.loads(data)
            except (InvalidToken,ValueError,TypeError):
                raise Refused('Feil passord eller skadet sikkerhetskopi.')
            require(saved['firm']['org']==saved['firm']['id']==org and
                    all(i['org']==org for s in STORES for i in saved[s].values()),'Kopien tilhører et annet selskap.')
            if book['revision']:
                atomic(self.path.with_name('for-gjenoppretting.bin'),self.path.read_bytes())
            book['go']={**saved.get('go',{}),**book.get('go',{})}
            restored=saved.get('orders',{})
            require(all(a['org']==org and key==a['id'] for key,a in restored.items()))
            require(all(k in restored and restored[k].get('invoice')==a['invoice'] and
                        restored[k].get('paid')==a.get('paid') for k,a in book.get('orders',{}).items() if a.get('invoice')),
                    'Kopien mangler registrert fakturering eller betaling. Avstem før gjenoppretting.')
            book['orders']=restored
            book['deadlines']=saved.get('deadlines',{})
            for k in (*STORES,'firm','plan'):
                book[k]=saved[k]
            if not book['revision']:
                book['log']=saved['log']
            invalidate(book)
            event(book,user,'Gjenopprettet kopi · ny kontroll kreves')
            self.sessions={k:v for k,v in self.sessions.items() if k==token}
        else:
            raise Refused('Ukjent handling.')
        if op in ('save','plan','firm','restore','deadline','order','issued','paid'):
            require(len(encode(book))<100_000_000,
                    'Lokal kapasitetsgrense nådd. Last ned sikkerhetskopi før du fortsetter.')
        book['revision']+=1
        books[org]=book
        self.save(state)
        result['revision']=book['revision']
        return result
