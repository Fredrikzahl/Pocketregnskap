import tempfile
import unittest
from pathlib import Path
from uuid import uuid4

from vault import Vault, Refused


class CompanyAccess(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.root = Path(root.name)
        self.v = Vault(root.name)
        self.owner = self.login('eier',self.v.setup)['token']
        self.org = '123456785'
        self.rev = 0
        self.firm = dict(org=self.org,id=self.org,firm='Demo AS',legal='AS',registered='Ja',since='2025-01-01',
                         unit='123456793',zone='V',aga='0',holiday='12',industry='',municipality='',pension='OTP')
        self.op('firm',item=self.firm)

    def login(self,user,code=''):
        return self.v.call(dict(op='login',user=user,code=code,password='bruker-testpassord',accepted=True,version='1.0'),'')

    def op(self,action,token=None,**kw):
        r=self.v.call(dict(op=action,org=self.org,revision=self.rev,**kw),token or self.owner)
        self.rev=r.get('revision',self.rev)
        return r

    def test_order_to_paid_invoice(self):
        code=self.op('access',user='kontroll',role='regnskap')['code']
        reviewer=self.login('kontroll',code)['token']
        key,entry=str(uuid4()),str(uuid4())
        order=dict(id=key,org=self.org,ref='PS-1222',client='Kunde AS',product='Hjullaster',
                   partner='Partner AS',model='percent',kind='rent',fee=750,unit=400000,qty=10,
                   freight=0,cost=0,status='quote',site='Tromsø',day='2026-01-12')
        self.op('order',id=key,item=order)
        sale=dict(orderId=key,id=entry,org=self.org,sales=True,date='2026-01-13',due='2026-01-27',
                  delivery=order['day'],place=order['site'],rate='25',gross=375000,tax=75000,
                  party='Partner AS',customer='Gate 1',reference=order['ref'],cents=300000,
                  confirmed=True,note='Provisjon',lines=[['Debet','1500 Kundefordringer',375000],
                  ['Kredit','3000 Salgsinntekt',300000],['Kredit','2700 Utgående MVA',75000]])
        def save(**updates):
            a=dict(sale,**updates)
            return self.op('save',id=a['id'],store='entries',item=a)
        with self.assertRaises(Refused):
            save()
        order['status']='delivered'
        self.op('order',id=key,item=order)
        for bad in [dict(cents=4000000),dict(party='Kunde AS'),dict(orderId=str(uuid4())),dict(place='Bodø')]:
            with self.assertRaises(Refused):
                save(**bad)
        save()
        with self.assertRaises(Refused):
            save(id=str(uuid4()))
        with self.assertRaises(Refused):
            self.op('order',id=key,item=dict(order,fee=1000))
        bill=dict(day='2026-01-13',number='FAK-101',id=key,confirm=True)
        with self.assertRaises(Refused):
            self.op('issued',**bill)
        self.op('review',reviewer,id=entry,store='entries',decision='approved',confirm=True)
        issued=self.op('issued',**bill)['order']
        self.assertEqual(issued['invoice'],'FAK-101')
        with self.assertRaises(Refused):
            self.op('delete',store='entries',id=entry)
        with self.assertRaises(Refused):
            save()
        with self.assertRaises(Refused):
            self.op('paid',id=key,day='2026-01-12',confirm=True)
        self.op('paid',id=key,day='2026-01-14',confirm=True)
        self.assertEqual(self.login('kontroll')['books'][0]['orders'][0]['paid'],'2026-01-14')

    def test_order_privacy_and_controls(self):
        key=str(uuid4())
        order=dict(id=key,org=self.org,ref='PS-1010',client='Kunde AS',product='Gravemaskin',
                   model='direct',kind='new',fee=0,unit=2500000,qty=1,freight=25000,cost=0,
                   status='lead',memo='Internt')
        self.op('order',id=key,item=order)
        other=str(uuid4())
        with self.assertRaises(Refused):
            self.op('order',id=other,item=dict(order,id=other))
        for changes in [dict(org='123456793'),dict(unit=-1),dict(model='percent',partner='Test',fee=10001),
                        dict(qty=0),dict(status='delivered'),dict(status='paid')]:
            with self.assertRaises(Refused):
                self.op('order',id=key,item=dict(order,**changes))
        for role in ('registrer','lonn'):
            code=self.op('access',user=role,role=role)['code']
            member=self.login(role,code)
            self.assertNotIn('orders',member['books'][0])
            with self.assertRaises(Refused):
                self.op('order',member['token'],id=key,item=order)

    def test_advisor_access(self):
        for role in ['regnskap','lonn','registrer']:
            code=self.op('access',user=role,role=role)['code']
            member=self.login(role,code)['token']
            if role=='regnskap':
                self.assertEqual(self.op('advisor',member),{})
            else:
                with self.assertRaises(Refused):
                    self.op('advisor',member)

    def test_deadline_access(self):
        code=self.op('access',user='kontroll',role='regnskap')['code']
        reviewer=self.login('kontroll',code)['token']
        item=dict(kind='mva',key='mva/2026-10',day='2026-12-10',period='2026 / 5',done=True)
        self.op('deadline',reviewer,**item)
        pay=dict(kind='amelding',key='amelding/2026-11',day='2026-12-07',period='2026-11',done=False)
        with self.assertRaises(Refused):
            self.op('deadline',reviewer,**pay)
        with self.assertRaises(Refused):
            self.op('deadline',reviewer,**dict(item,day='2026-02-30'))
        self.op('deadline',**pay)
        visible=self.v.call(dict(op='ping',org=self.org,revision=0),reviewer)['deadlines']
        self.assertEqual(list(visible),[item['key']])
        self.assertEqual(visible[item['key']]['by'],'kontroll')
        self.assertEqual(len(self.login('eier')['books'][0]['deadlines']),2)
        self.assertFalse(self.op('deadline',reviewer,reset=True,**item)['deadlines'])

    def test_expense_review(self):
        code=self.op('access',user='kontroll',role='regnskap')['code']
        reviewer=self.login('kontroll',code)['token']
        code=self.op('access',user='ansatt',role='registrer')['code']
        employee=self.login('ansatt',code)['token']
        subject=dict(store='entries',id=str(uuid4()))
        item=dict(id=subject['id'],org=self.org,cents=100000,sales=False,
                  lines=[],rate='25',pay='1920 Bank / firmakort (debet)',
                  attachment=dict(type='image/png',data='YQ=='),question='Fradrag?')
        self.op('save',employee,item=item,**subject)
        def approve(user,account='7350',comment='Vurdert uten fradrag'):
            return self.op('review',user,decision='approved',confirm=True,
                           expenseAccount=account,comment=comment,**subject)
        for user,acct,comment in [(self.owner,'7350','OK'),(employee,'7350','OK'),
                                  (reviewer,'2710','OK'),(reviewer,'7350','')]:
            with self.assertRaises(Refused):
                approve(user,acct,comment)
        self.assertEqual(approve(reviewer)['review']['expenseAccount'],'7350')
        self.op('save',employee,item=dict(item,reader=dict(block=True)),**subject)
        with self.assertRaises(Refused):
            approve(reviewer)

    def test_history_and_partial_vat(self):
        code=self.op('access',user='kontroll',role='regnskap')['code']
        reviewer=self.login('kontroll',code)['token']
        subject=dict(store='entries',id=str(uuid4()))
        item=dict(id=subject['id'],org=self.org,cents=24000,sales=False,lines=[],
                  pay='Privat utlegg',reader=dict(block=True,splitRates=['25','15']),
                  date='2026-03-12',attachment=dict(type='image/png',data='YQ=='),
                  question='Fordeling?',history=[dict(by='fake')])
        self.assertEqual(self.op('save',item=item,**subject)['history'],[])
        self.op('review',reviewer,decision='returned',confirm=True,comment='Hvem la ut?',**subject)
        parts=[dict(cost='6800',amount=12500,rate='25',deduction=1250,vat='2710'),
               dict(cost='4300',amount=11500,rate='15',deduction=1500,vat='2711')]
        def approve(rows=parts,credit='2910'):
            return self.op('review',reviewer,decision='approved',confirm=True,parts=rows,
                           credit=credit,comment='Kontrollert fordeling',**subject)
        with self.assertRaises(Refused):
            approve()
        item.update(payer='Test',question='Se vedlegg')
        past=self.op('save',item=item,**subject)['history']
        self.assertEqual((past[0]['comment'],past[0]['question']),('Hvem la ut?','Fordeling?'))
        for change in [dict(amount=12499),dict(deduction=2501),dict(rate='12'),dict(vat='1920')]:
            with self.assertRaises(Refused):
                approve([dict(parts[0],**change),parts[1]])
        with self.assertRaises(Refused):
            approve(credit='2710')
        posting=approve()['review']['allocation']
        self.assertEqual(posting['tax'],2750)
        self.assertEqual(sum(row[2] for row in posting['lines'][:-1]),24000)
        self.assertEqual(posting['lines'][-1],['Kredit','2910 Privat utlegg',24000,''])
        self.assertEqual(len(self.op('save',item=item,**subject)['history']),2)

    def test_roles_and_versions(self):
        code=self.op('access',user='lonnsbruker',role='lonn')['code']
        user=self.login('lonnsbruker',code)['token']
        with self.assertRaises(Refused):
            self.op('backup',user,password='feil-rolle-1234')
        with self.assertRaises(Refused):
            self.v.call(dict(op='verify',org='123456793',revision=0),user)
        with self.assertRaises(Refused):
            self.v.call(dict(op='firm',org=self.org,revision=self.rev-1,item=self.firm),self.owner)
        subject=dict(store='wages',id=str(uuid4()))
        wage=dict(id=subject['id'],org=self.org,basis=['123456793','V','0','12','OTP','AS','',''],
                  issues=[],a=dict(day='2026-04-01',aga='14,1',holiday='12'))
        self.op('save',user,item=wage,**subject)
        with self.assertRaises(Refused):
            self.op('review',decision='approved',confirm=True,**subject)
        wage['a']['aga']='0'
        self.op('save',user,item=wage,**subject)
        with self.assertRaises(Refused):
            self.op('review',user,decision='approved',confirm=True,**subject)
        self.op('review',decision='returned',comment='Sjekk pensjon',confirm=True,**subject)
        self.op('save',user,item=wage,**subject)
        self.op('review',decision='approved',confirm=True,**subject)
        self.assertTrue(self.login('eier')['books'][0]['wages'][0]['review']['approved'])
        self.op('firm',item={**self.firm,'zone':'II'})
        self.assertNotIn('review',self.login('eier')['books'][0]['wages'][0])
        with self.assertRaises(Refused):
            self.op('review',decision='approved',confirm=True,**subject)
        self.op('access',user='lonnsbruker',role='fjern')
        with self.assertRaises(Refused):
            self.op('verify',user)
        self.assertEqual(self.login('lonnsbruker')['books'],[])

    def test_recovery(self):
        password='separat-passord-2026'
        copy=self.op('backup',password=password)['file']
        self.assertNotIn('Demo AS',copy)
        self.assertTrue(list(self.root.glob('dag-*.bin')))
        self.assertNotIn(b'Demo AS',(self.root/'pocket.bin').read_bytes())
        with self.assertRaises(Refused):
            self.op('restore',password='ugyldig-passord',file=copy,confirm=self.org)
        with self.assertRaises(Refused):
            self.op('restore',password=password,file=copy[:-10]+'abc',confirm=self.org)
        with self.assertRaises(Refused):
            self.v.call(dict(op='restore',org='123456793',revision=0,confirm='123456793',
                             password=password,file=copy),self.owner)
        self.assertEqual(self.login('eier')['books'][0]['firm']['firm'],'Demo AS')
        with tempfile.TemporaryDirectory() as fresh:
            self.v=Vault(fresh)
            self.rev=0
            self.owner=self.login('ny-eier',self.v.setup)['token']
            self.op('restore',password=password,file=copy,confirm=self.org)
            self.assertEqual(self.login('ny-eier')['books'][0]['firm'],self.firm)
