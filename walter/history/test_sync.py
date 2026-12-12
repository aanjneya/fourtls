"""Offline behavior checks. All test databases and responses are temporary."""
import contextlib
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import sync

PO='acme/erp/purchase_orders_2025H2-2026.csv'
D1=b'po_number,po_line,status,promised_date\n0004,1,open,2027-01-03\n0004,2,open,2027-01-12\n'
D2=b'po_number,po_line,status,promised_date\n0004,1,delivered,2027-01-05\n0005,1,open,2027-02-01\n'


class TestPortal:
    def __init__(self, data):
        self.data=data
        self.gets=[]
        self.broken=False
        self.zips=0
    def manifest(self):
        items=[dict(path=k,bytes=len(v),sha256=sync.sha(v),url='https://invalid.example/ignored')
               for k,v in self.data.items()]
        return sync.parse_manifest(dict(files=items,count=len(items)))
    def fetch(self,p,size):
        self.gets.append(p)
        return b'bad' if self.broken else self.data[p]
    def archive(self):
        self.zips+=1
        b=io.BytesIO()
        with zipfile.ZipFile(b,'w') as z:
            for k,v in self.data.items():
                z.writestr(k,v)
        return b.getvalue()


class History(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root=Path(folder.name)
        self.db=sync.connect(self.root / 'test.db')
        self.addCleanup(self.db.close)
        self.p=TestPortal({PO:D1,'suppliers/report.pdf':b'raw pdf'})
        with patch.object(sync,'local_files',return_value=self.p.data):
            sync.seed(self.db)
        self.assertEqual(sync.latest(self.db),1)

    def rows(self,sql):
        return [tuple(r) for r in self.db.execute(sql)]

    def test_change_twice_and_restore(self):
        self.assertEqual(sync.sync(self.db,self.p),1)
        self.assertFalse(self.p.gets)
        self.p.data={PO:D2,'acme/news/a.json':b'{"items":[{"id":"a","text":"ok"}]}'}
        self.assertEqual(sync.sync(self.db,self.p),2)
        self.assertEqual(len(self.p.gets),2)
        self.assertEqual(self.rows('SELECT added,modified,removed FROM snapshots WHERE id=2'),[(1,1,1)])
        self.assertEqual(self.rows("SELECT po_number,po_line,action FROM purchase_order_history WHERE snapshot_id=2 ORDER BY po_number,po_line"),
                         [('0004','1','modified'),('0004','2','removed'),('0005','1','added')])
        self.assertEqual(self.rows("SELECT old_status,new_status FROM purchase_order_history WHERE action='modified'"),[('open','delivered')])
        self.p.data[PO]=D2.replace(b'delivered',b'closed')
        self.assertEqual(sync.sync(self.db,self.p),3)
        self.assertEqual(len(self.p.gets),3)
        self.assertEqual(sync.sync(self.db,self.p),3)
        self.p.data[PO]=D1
        self.assertEqual(sync.sync(self.db,self.p),4)
        self.assertEqual(len(self.p.gets),3)
        self.assertEqual(self.rows('SELECT count(*) FROM objects'),[(5,)])
        self.assertEqual(self.rows("SELECT count(*) FROM checks WHERE status='unchanged'"),[(2,)])
        sync.export(self.db,1,self.root/'old')
        self.assertEqual((self.root/'old'/PO).read_bytes(),D1)
        self.assertEqual((self.root/'old'/'suppliers/report.pdf').read_bytes(),b'raw pdf')
        sync.export(self.db,3,self.root/'middle')
        self.assertEqual((self.root/'middle'/PO).read_bytes(),D2.replace(b'delivered',b'closed'))
        with self.assertRaises(FileExistsError):
            sync.export(self.db,4,self.root/'old')
        sync.verify(self.db)

    def test_corruption_and_incomplete_check_leave_last_good_snapshot(self):
        self.p.broken=True
        self.p.data={PO:D2}
        with self.assertRaises(sync.Problem):
            sync.sync(self.db,self.p)
        self.assertEqual(self.rows('SELECT count(*) FROM objects'),[(2,)])
        self.assertEqual(sync.latest(self.db),1)
        self.assertEqual(self.rows('SELECT status FROM checks ORDER BY id DESC LIMIT 1'),[('error',)])
        self.p.broken=False
        self.assertEqual(sync.sync(self.db,self.p),2)
        self.p.data={}
        with self.assertRaises(sync.Problem):
            sync.sync(self.db,self.p)
        self.assertEqual(sync.latest(self.db),2)

    def test_reject_unsafe_paths_and_duplicates(self):
        entry={'path':PO,'bytes':len(D1),'sha256':sync.sha(D1)}
        for path in ['/abs','abc/../bad','./oops','x//y','a\\a','',None]:
            with self.assertRaises(sync.Problem):
                sync.parse_manifest({'count':1,'files':[dict(entry,path=path)]})
        for result in [{'count':2,'files':[entry,entry]},{'count':2,'files':[entry]}, {'count':0,'files':[]}]:
            with self.assertRaises(sync.Problem):
                sync.parse_manifest(result)

    def test_reuse_identical_data_and_bulk(self):
        self.p.data.update({f'acme/{i}.bin':str(i).encode() for i in range(34)})
        self.p.data['acme/same.pdf']=b'raw pdf'
        self.assertEqual(sync.sync(self.db,self.p),2)
        self.assertFalse(self.p.gets)
        self.assertEqual(self.p.zips,1)
        self.assertEqual(self.rows('SELECT count(*) FROM latest_files'),[(37,)])
        self.assertEqual(self.rows('SELECT count(*) FROM objects'),[(36,)])

    def test_transaction_rolls_back_if_indexing_fails(self):
        self.p.data[PO]=D2
        with patch.object(sync,'index_object',side_effect=RuntimeError('test')):
            with self.assertRaises(sync.Problem):
                sync.sync(self.db,self.p)
        self.assertEqual(sync.latest(self.db),1)
        self.assertEqual(self.rows('SELECT count(*) FROM objects'),[(2,)])

    def test_missing_auth_is_visible_without_replacing_data(self):
        with patch.object(sync,'read_token',side_effect=sync.TokenMissing('No configured token')):
            with self.assertRaises(sync.Problem):
                sync.sync(self.db)
        self.assertEqual(sync.latest(self.db),1)
        self.assertEqual(sync.summary(self.db)['last_check']['status'],'needs_token')
        self.assertIsNone(sync.summary(self.db)['last_live_success'])

    def test_api_download_uses_documented_path_only(self):
        with patch.object(sync,'read_token',return_value='example'):
            api=sync.Portal()
        with patch.object(api,'get',return_value=b'') as get:
            api.fetch('acme/p #2.pdf',5)
            get.assert_called_once_with('/files/acme/p%20%232.pdf',5)

    def test_original_bytes_survive_csv_format_changes(self):
        self.p.data['acme/test.csv']=b'id;name\r\n123;M\xfcller\r\n'
        self.p.data['acme/problem.csv']=b'id;name\n1;extra;column'
        sync.sync(self.db,self.p)
        self.assertEqual(sync.summary(self.db)['current']['index_warnings'],1)
        self.assertEqual(self.rows("SELECT json_extract(data,'$.name') FROM latest_records WHERE path='acme/test.csv'"),[('Müller',)])
        sync.export(self.db,'latest',self.root/'current')
        self.assertEqual((self.root/'current/acme/problem.csv').read_bytes(),self.p.data['acme/problem.csv'])


if __name__=='__main__':
    unittest.main()
