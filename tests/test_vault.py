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
