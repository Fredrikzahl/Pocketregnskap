import base64
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

import poweroffice as go
from vault import Vault, Refused


class GoTest(unittest.TestCase):
    def setUp(self):
        directory=tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.org='123456785'
        env=patch.dict(os.environ,{'POCKET_GO_DEMO_APP':'appkey','POCKET_GO_DEMO_SUBSCRIPTION':'subkey',
                                    'POCKET_GO_DEMO_CLIENT_'+self.org:'clientkey'})
        env.start()
        self.addCleanup(env.stop)
        wire=patch.object(go,'request',side_effect=self.request)
        self.wire=wire.start()
        self.addCleanup(wire.stop)
        self.v=Vault(directory.name)
        self.rev=0
        self.owner=self.login('owner',self.v.setup)['token']
        self.op('firm',item=dict(org=self.org,id=self.org,firm='Test AS',legal='AS',registered='Ja',since='2024-01-01'))
        invite=self.op('access',user='regnskap',role='regnskap')
        self.reviewer=self.login('regnskap',invite['code'])['token']
        self.raw=Path('src/K-142.png').read_bytes()
        self.key=str(uuid4())
        self.item=dict(id=self.key,org=self.org,party='Papirhuset',note='Kopipapir',date='2026-03-12',
                       pay='1920 Bank / firmakort (debet)',sales=False,confirmed=True,
                       rate='25',cents=125000,tax=25000,gross=125000,
                       lines=[['Debet','6800 Kontorrekvisita',100000],['Debet','2710 Inngående MVA',25000],
                              ['Kredit','1920 Bank / firmakort (debet)',125000]],
                       attachment=dict(type='image/png',data=base64.b64encode(self.raw).decode()))
        self.op('save',id=self.key,store='entries',item=self.item)
        self.client=self.org
        self.uploads=self.creates=0
        self.uid=str(uuid4())
        self.voucher={}
        self.failure=''
        self.rate=0.25
        self.debitId=68

    def login(self,user,code):
        return self.v.call(dict(op='login',user=user,code=code,password='bruker-testpassord',accepted=True,version='1.0'),'')

    def op(self,action,token=None,**kw):
        result=self.v.call(dict(op=action,org=self.org,revision=self.rev,**kw),token or self.owner)
        self.rev=result.get('revision',self.rev)
        return result

    def review(self):
        self.op('review',self.reviewer,id=self.key,store='entries',decision='approved',confirm=True)

    def send(self,stamp=None):
        if stamp is None:
            stamp=self.op('goPreview',id=self.key)['stamp']
        return self.op('goSend',id=self.key,target=self.org,stamp=stamp,confirm=True)

    def request(self,path,headers,body=None,expected=200,empty=False):
        self.assertEqual(headers['Ocp-Apim-Subscription-Key'],'subkey')
        if path=='/Demo/OAuth/Token':
            self.assertEqual(headers['Authorization'],'Basic '+base64.b64encode(b'appkey:clientkey').decode())
            self.assertEqual(body,b'grant_type=client_credentials')
            return {'access_token':'temporary-token'}
        self.assertEqual(headers['Authorization'],'Bearer temporary-token')
        self.assertTrue(path.startswith('/Demo/v2/'))
        path=path[8:]
        if path=='/FinancialSettings':
            return dict(CurrencyCode='NOK')
        if path=='/VatSettings':
            return dict(IsVatRegistered=True)
        if path=='/TrialBalance?date=2026-03-12&accountNos=1500,1920,2400,2740&hideAccountsWithZeroBalance=false':
            return [dict(AccountNo=1920,AccountName='Bank',Balance=15350.9),
                    dict(AccountNo=2400,AccountName='Gjeld',Balance=-20)]
        if path=='/OrganizationSettings':
            return dict(OrganizationNumber=self.client,LegalName='Test AS')
        if path=='/GeneralLedgerAccounts?accountNos=6800,1920':
            return [dict(Id=self.debitId,AccountNo=6800,IsActive=True),dict(Id=19,AccountNo=1920,IsActive=True)]
        if path.startswith('/VatCodes?'):
            return [dict(Id=101,Rate=self.rate,IsActive=True,Code='1'),dict(Id=100,Rate=0,IsActive=True,Code='0')]
        if path==go.MANUAL:
            self.creates+=1
            self.assertEqual(expected,201)
            self.voucher=dict(json.loads(body),Id=self.uid,Pages=[])
            if self.failure=='create':
                raise go.GoError('Brudd')
            return self.voucher
        if path==go.MANUAL+'/'+self.uid:
            return self.voucher
        if path=='/JournalEntryVouchers/'+self.uid+'/VoucherPages':
            self.uploads+=1
            self.assertIn(self.raw,body)
            self.assertIn(b'name="file"',body)
            self.assertEqual(expected,201)
            self.voucher['Pages']=[dict(Id=555,VoucherId=self.uid)]
            if self.failure=='upload':
                raise go.GoError('Brudd')
            return
        self.fail(path)

    def test_read_balances(self):
        revision=self.rev
        result=self.op('goBalances',self.reviewer,day='2026-03-12')
        self.assertEqual([a['cents'] for a in result['accounts']],[None,1535090,-2000,None])
        self.assertEqual(self.rev,revision)
        self.assertEqual(self.creates,0)

    def test_success_and_duplicate(self):
        self.review()
        r=self.send()
        self.assertEqual(r['receipt']['phase'],'verified')
        self.assertEqual(r['receipt']['page'],555)
        self.assertEqual(self.voucher['ExternalImportReference'],'Pocket-'+self.key)
        line=self.voucher['ManualVoucherLines'][0]
        self.assertEqual([line[k] for k in ['DebitAccountId','CreditAccountId','DebitVatId','CreditVatId','CurrencyAmount']],
                         [68,19,101,100,1250])
        with self.assertRaises(Refused):
            self.send('retry')
        with self.assertRaises(Refused):
            self.op('delete',id=self.key,store='entries')
        self.assertEqual((self.creates,self.uploads),(1,1))
        book=self.login('owner','')['books'][0]
        self.assertEqual(book['go'][self.key]['uid'],self.uid)
        for secret in ['appkey','subkey','clientkey','temporary-token']:
            self.assertNotIn(secret,json.dumps(book))

    def test_access_and_validation(self):
        with self.assertRaises(Refused):
            self.op('goPreview',id=self.key)
        invite=self.op('access',user='ansatt',role='registrer')
        employee=self.login('ansatt',invite['code'])['token']
        with self.assertRaises(Refused):
            self.op('goCheck',employee)
        self.wire.assert_not_called()
        self.review()
        self.client='123456793'
        with self.assertRaisesRegex(Refused,'Organisasjonsnummeret'):
            self.send()
        self.client=self.org
        self.rate=.15
        with self.assertRaisesRegex(Refused,'MVA-kode'):
            self.send()
        self.rate=.25
        stamp=self.op('goPreview',id=self.key)['stamp']
        self.debitId=69
        with self.assertRaisesRegex(Refused,'endret'):
            self.send(stamp)
        other=str(uuid4())
        self.op('save',id=other,store='entries',item=dict(self.item,id=other))
        with self.assertRaisesRegex(Refused,'dobbeltføring'):
            self.send()
        self.assertEqual(self.creates,0)

    def test_lost_create_response(self):
        self.review()
        self.failure='create'
        self.assertEqual(self.send()['receipt']['phase'],'creating')
        with self.assertRaises(Refused):
            self.send('again')
        self.voucher['ExternalImportReference']='wrong'
        with self.assertRaises(Refused):
            self.op('goVerify',id=self.key,uid=self.uid)
        self.voucher['ExternalImportReference']='Pocket-'+self.key
        self.assertEqual(self.op('goVerify',id=self.key,uid=self.uid)['receipt']['phase'],'created')
        self.assertEqual(self.uploads,0)
        self.assertEqual(self.op('goAttach',id=self.key,target=self.org,confirm=True)['receipt']['phase'],'verified')
        self.assertEqual((self.creates,self.uploads),(1,1))

    def test_lost_attachment_response(self):
        self.review()
        self.failure='upload'
        self.assertEqual(self.send()['receipt']['phase'],'upload')
        with self.assertRaises(Refused):
            self.op('goAttach',id=self.key,target=self.org,confirm=True)
        self.assertEqual(self.op('goVerify',id=self.key)['receipt']['phase'],'verified')
        self.assertEqual((self.creates,self.uploads),(1,1))

    def test_local_no_credentials(self):
        self.review()
        with patch.dict(os.environ,{'POCKET_GO_DEMO_APP':''}):
            self.assertFalse(self.op('goPreview',id=self.key)['connected'])
            with self.assertRaises(Refused):
                self.send('fake')
        self.wire.assert_not_called()
