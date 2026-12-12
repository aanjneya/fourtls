import os,sys,json,unittest,hashlib,tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
from workflow import match_schedule

class JournalTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for setting in [patch.object(server,'JOURNAL',Path(tmp.name)/'test.sqlite3'),patch.dict(os.environ,MOCK_MODE='true')]:
            setting.start();self.addCleanup(setting.stop)
        self.data=json.loads(server.read_state())
        self.case=self.data['cases'][0]
    def event(self,actor,kind,**extra):
        history=json.loads(server.ledger())
        parent=history[-1]['hash'] if history else '0'*64
        p=dict(supplier=self.case['supplier'],actor=actor,type=kind,topic=self.case['id'],text='Review one order.',snapshot=self.data['id'],manifest=self.data['root'])
        p.update(extra)
        b=dict(parent=parent,payload=p)
        b['hash']=hashlib.sha256(json.dumps(b,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
        return b
    def test_roundtrip(self):
        item=self.event('Buyer','request')
        self.assertEqual(len(json.loads(server.ledger(item))),1)
        with self.assertRaises(ValueError):server.ledger(item)
        with self.assertRaises(ValueError):server.ledger(self.event('Buyer','reply'))
        server.ledger(self.event('Supplier','reply'))
        with self.assertRaises(ValueError):server.ledger(self.event('Buyer','resolve'))
        server.ledger(self.event('Buyer','resolve',cause='Unclear',reference='W50'))
        self.assertEqual(len(json.loads(server.ledger())),3)
        server.ledger(self.event('Buyer','reopen'))
    def test_stale_evidence(self):
        with self.assertRaises(ValueError):server.ledger(self.event('Buyer','request',snapshot=0))
        with self.assertRaises(ValueError):server.ledger(self.event('Buyer','request',supplier='SUP-0010'))
        self.assertEqual(len(json.loads(server.ledger())),0)
    def test_operator_and_buyer_are_distinct(self):
        mid=self.case['lines'][0]['mid']
        brief=dict(mid=mid,caseId=self.case['id'],topic='brief-'+mid)
        with self.assertRaises(ValueError):server.ledger(self.event('Walter','request'))
        with self.assertRaises(ValueError):server.ledger(self.event('Buyer','handoff',**brief))
        with self.assertRaises(ValueError):server.ledger(self.event('Walter','handoff',**{**brief,'mid':'OTHER'}))
        server.ledger(self.event('Walter','handoff',**brief))
        with self.assertRaises(ValueError):server.ledger(self.event('Supplier','reply'))
        server.ledger(self.event('Buyer','request'))
        self.assertEqual([x['payload']['actor'] for x in json.loads(server.ledger())],['Walter','Buyer'])
    def test_ambiguous_line_not_auto_matched(self):
        r=dict(po='7654',qty=3,new='2027-01-19',mid='A')
        s=dict(customer_po='7654',qty='3',confirmed_new='2027-01-19',part_no='A',remark='revised',item='20')
        match_schedule([r],[s,s])
        self.assertIsNone(r['vendor'])
        match_schedule([r],[s])
        self.assertEqual(r['vendor'],'20')
    def test_changed_pdf_cannot_reuse_old_terms(self):
        from documents import attach_documents,REVIEWED,QUOTE
        part={'mid':'CMP-ECP-003'}
        suppliers=[{'id':'SUP-0029','parts':[part]}]
        attach_documents(suppliers,{},REVIEWED,{'CMP-ECP-003':'C'},'2026-12-12')
        self.assertTrue(part['quoteReview']['held'])
        self.assertEqual(part['quoteReview']['tierPrice'],5.8)
        attach_documents(suppliers,{},REVIEWED,{'CMP-ECP-003':'C'},'2027-02-01')
        self.assertTrue(part['quoteReview']['expired'])
        attach_documents(suppliers,{},{**REVIEWED,QUOTE:'updated'}, {'CMP-ECP-003':'C'},'2026-12-12')
        self.assertFalse(part['quoteReview']['reviewed'])
        self.assertNotIn('tierPrice',part['quoteReview'])

if __name__=='__main__':unittest.main()
