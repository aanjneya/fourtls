#!/usr/bin/env python3
"""Read-only Acme portal client and immutable local snapshot store. Python 3.11+."""
from __future__ import annotations

import argparse
import collections
import contextlib
import csv
import datetime as dt
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import socket
import sqlite3
import sys
import time
from urllib import error, parse, request
from zoneinfo import ZoneInfo
import zipfile

HOME = Path(__file__).resolve().parent
PROJECT = HOME.parent.parent
SOURCE = PROJECT / 'challenge' / 'acme-data'
DB = HOME / 'acme.sqlite3'
BASE = 'https://start-hack-portal-cxh3crbdaef2f8gt.westeurope-01.azurewebsites.net/api/v1'
BERLIN = ZoneInfo('Europe/Berlin')
MAX_FILE = 256 * 1024**2
MAX_ARCHIVE = 512 * 1024**2


class Problem(Exception):
    """Only raise with safe messages, never response bodies or headers."""


class TokenMissing(Problem):
    pass


def now():
    return dt.datetime.now(BERLIN).isoformat(timespec='seconds')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_token():
    val = os.getenv('PORTAL_API_TOKEN', '').strip()
    for f in (HOME / '.env', PROJECT / '.env'):
        if val or not f.is_file():
            continue
        for line in f.read_text(encoding='utf-8-sig').splitlines():
            k, _, v = line.strip().removeprefix('export ').partition('=')
            if k.strip() == 'PORTAL_API_TOKEN':
                val = v.strip().strip('"').strip("'")
    if not val:
        raise TokenMissing('Set PORTAL_API_TOKEN in the private project .env to enable live downloads.')
    if any(ch.isspace() or not ch.isascii() or not ch.isprintable() for ch in val):
        raise TokenMissing('Check the format of PORTAL_API_TOKEN. Enter only the team token.')
    return val


def relative(path):
    if (not isinstance(path, str) or not path or '\x00' in path or '\\' in path
            or any(bit in ('', '.', '..') for bit in path.split('/'))
            or any(ord(c)<32 for c in path) or PurePosixPath(path).is_absolute()):
        raise Problem('The portal returned an invalid file path.')
    return path


def parse_manifest(result):
    if not isinstance(result, dict):
        raise Problem('Invalid portal response.')
    rows = result.get('files')
    if not isinstance(rows, list) or not rows or result.get('count') != len(rows):
        raise Problem('Empty or incomplete file list. Previous snapshot retained.')
    out = {}
    for entry in rows:
        if not isinstance(entry, dict):
            raise Problem('Invalid file description.')
        name = relative(entry.get('path'))
        size, digest = entry.get('bytes'), entry.get('sha256')
        if (name in out or not isinstance(digest, str) or not re.fullmatch('[a-fA-F0-9]{64}', digest)
                or type(size) is not int or size < 0 or size > MAX_FILE):
            raise Problem('Invalid, duplicate or oversize entry in file list.')
        out[name] = (digest.lower(), size)
    return out


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Portal:
    def __init__(self):
        self._token = read_token()
        self._http = request.build_opener(NoRedirect)

    def get(self, route, limit):
        # Only the documented, fixed HTTPS origin may receive the token.
        req = request.Request(BASE + route, headers={'User-Agent':'Walter-Acme-History/1.0'})
        req.add_unredirected_header('Authorization', 'Bearer ' + self._token)
        for attempt in range(3):
            pause = 2 ** attempt
            try:
                with self._http.open(req, timeout=50) as r:
                    data = r.read(limit+1)
                    if len(data) > limit:
                        raise Problem('Response exceeded the expected size.')
                    return data
            except error.HTTPError as ex:
                if ex.code in (401,403):
                    raise TokenMissing('Portal rejected team authorization (HTTP %d). Check PORTAL_API_TOKEN.' % ex.code) from None
                if ex.code not in (408,429,500,502,503,504) or attempt == 2:
                    raise Problem('Portal returned HTTP %d.' % ex.code) from None
                delay = ex.headers.get('Retry-After','')
                if delay.isdigit():
                    if int(delay)>90:
                        raise Problem('Rate limited. Waiting for the next scheduled check.') from None
                    pause=max(pause,int(delay))
            except (error.URLError, TimeoutError, socket.error):
                if attempt == 2:
                    raise Problem('Portal connection failed after retries.') from None
            time.sleep(pause)

    def manifest(self):
        return parse_manifest(json.loads(self.get('/files', 24 * 1024**2)))

    def fetch(self, path, size):
        return self.get('/files/' + parse.quote(relative(path), safe='/'), size)

    def archive(self):
        return self.get('/archive.zip', MAX_ARCHIVE)


def local_files():
    data = {}
    if not SOURCE.is_dir():
        raise Problem('Local Acme seed folder is missing.')
    for group in ('acme','suppliers'):
        for file in sorted((SOURCE / group).rglob('*')):
            if (not file.is_file() or file.is_symlink() or
                    any(p.startswith('.') for p in file.relative_to(SOURCE).parts)):
                continue
            data[relative(file.relative_to(SOURCE).as_posix())] = file.read_bytes()
    if not data:
        raise Problem('No files found to seed.')
    return data


def describe(data):
    return {p:(sha(content),len(content)) for p,content in data.items()}


def load_missing(conn, portal, index):
    existing = dict(conn.execute('SELECT sha256,bytes FROM objects'))
    missing = {}
    for path,(digest,size) in index.items():
        if digest in existing:
            if size != existing[digest]:
                raise Problem('Portal size conflicts with a known checksum.')
        else:
            missing.setdefault(digest,(path,size))
    data = {}
    # Use one download for a big drop, but only trust individually verified members.
    if len(missing) > 30:
        try:
            with zipfile.ZipFile(io.BytesIO(portal.archive())) as archive:
                for digest,(path,size) in missing.items():
                    try:
                        member=archive.getinfo(path)
                    except KeyError:
                        continue
                    if member.file_size == size:
                        b = archive.read(member)
                        if sha(b) == digest:
                            data[digest] = b
        except TokenMissing:
            raise
        except (Problem,zipfile.BadZipFile):
            pass
    for digest,(path,size) in missing.items():
        if digest in data:
            continue
        b = portal.fetch(path,size)
        if len(b)!=size or sha(b)!=digest:
            raise Problem('Checksum or size changed mid-download. No partial snapshot committed.')
        data[digest] = b
    return data


KEYS = (('po_number','po_line'),('EBELN','EBELP'),('gr_number',),('shipment_id',),
        ('site','material_id','batch'),('parent_id','child_id','valid_from'),
        ('component_id',),('product_id',),('route_id',),('site_id',),('carrier_id',),
        ('locode',),('email',),('supplier_id',),('id',))


def parse_rows(ext, raw):
    if ext == '.json':
        j = json.loads(raw.decode('utf-8-sig'))
        rows = j.get('items') if isinstance(j,dict) and isinstance(j.get('items'),list) else j
        if not isinstance(rows,list):
            rows = [rows]
        return [r if isinstance(r,dict) else {'value':r} for r in rows]
    if raw.startswith((b'\xff\xfe',b'\xfe\xff')):
        content = raw.decode('utf-16')
    else:
        try:
            content=raw.decode('utf-8-sig')
        except UnicodeDecodeError:
            content=raw.decode('cp1252')
    if not content.strip():
        return []
    head = content.splitlines()[0]
    delim = max((',', ';', '\t','|'),key=head.count)
    reader=csv.DictReader(io.StringIO(content,newline=''),delimiter=delim,strict=True)
    if not reader.fieldnames or len(set(reader.fieldnames))!=len(reader.fieldnames):
        raise ValueError('column headings')
    rows = list(reader)
    if any(None in r for r in rows):
        raise ValueError('extra columns')
    return rows


def index_object(conn, digest, path, data):
    ext=PurePosixPath(path).suffix.lower()
    if ext not in ('.csv','.json'):
        return
    try:
        rows=parse_rows(ext,data)
        keys=next((k for k in KEYS if rows and all(c in rows[0] for c in k)),())
        seen=collections.Counter()
        records=[]
        for i,row in enumerate(rows,1):
            values = [str(row.get(k,'')) for k in keys] if keys else [str(i)]
            key = json.dumps(values,ensure_ascii=False,separators=(',',':'))
            seen[key]+=1
            if seen[key]>1:
                key+=f'#{seen[key]}'
            records.append((digest,i,key,json.dumps(row,sort_keys=True,ensure_ascii=False,allow_nan=False)))
    except (ValueError,csv.Error,UnicodeError,TypeError) as e:
        # Keep the exact raw bytes even if a future variant cannot be indexed yet.
        conn.execute('INSERT INTO indexing VALUES (?,?,?,?)',(digest,ext,0,type(e).__name__))
        return
    conn.executemany('INSERT INTO records VALUES (?,?,?,?)',records)
    conn.execute('INSERT INTO indexing VALUES (?,?,?,NULL)',(digest,ext,len(records)))


def connect(path=DB):
    conn=sqlite3.connect(path,timeout=45)
    conn.row_factory=sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    conn.execute('PRAGMA synchronous=FULL')
    conn.executescript((HOME/'schema.sql').read_text())
    return conn


def latest(conn):
    return conn.execute('SELECT MAX(id) FROM snapshots').fetchone()[0]


def check_log(conn,source,status,sid,count,detail):
    conn.execute('INSERT INTO checks(checked_at,source,status,snapshot_id,downloaded,detail) VALUES (?,?,?,?,?,?)',
                 (now(),source,status,sid,count,detail))


def save(conn, source, index, incoming):
    if not index:
        raise Problem('Refusing to save an empty manifest.')
    with conn:
        conn.execute('BEGIN IMMEDIATE')
        parent=latest(conn)
        old=dict(conn.execute('SELECT path,sha256 FROM files WHERE snapshot_id=?',(parent,)))
        current={relative(p):des[0] for p,des in index.items()}
        changed=[]
        for p in sorted(old.keys() | current.keys()):
            if old.get(p)!=current.get(p):
                action='added' if p not in old else 'removed' if p not in current else 'modified'
                changed.append((p,action,old.get(p),current.get(p)))
        if not changed:
            check_log(conn,source,'unchanged',parent,0,'No file changes.')
            return parent
        for digest,b in incoming.items():
            if sha(b)!=digest:
                raise Problem('Downloaded content failed verification.')
            conn.execute('INSERT INTO objects VALUES (?,?,?)',(digest,len(b),b))
        sizes=dict(conn.execute('SELECT sha256,bytes FROM objects'))
        indexed={r[0] for r in conn.execute('SELECT sha256 FROM indexing')}
        for p,(digest,size) in index.items():
            if sizes.get(digest)!=size:
                raise Problem('Snapshot is missing verified data.')
            if digest not in indexed and p.lower().endswith(('.csv','.json')):
                b=incoming.get(digest)
                if b is None:
                    b=conn.execute('SELECT content FROM objects WHERE sha256=?',(digest,)).fetchone()[0]
                index_object(conn,digest,p,b)
                indexed.add(digest)
        counts=collections.Counter(c[1] for c in changed)
        sid=conn.execute('INSERT INTO snapshots(observed_at,source,parent,file_count,added,modified,removed) VALUES (?,?,?,?,?,?,?)',
                         (now(),source,parent,len(index),counts['added'],counts['modified'],counts['removed'])).lastrowid
        conn.executemany('INSERT INTO files VALUES (?,?,?)',((sid,p,d) for p,d in current.items()))
        conn.executemany('INSERT INTO changes VALUES (?,?,?,?,?)',((sid,*c) for c in changed))
        check_log(conn,source,'saved',sid,len(incoming),'Complete verified snapshot stored.')
        return sid


def seed(conn):
    if latest(conn) is not None:
        return
    files=local_files()
    save(conn,'local',describe(files),{sha(v):v for v in files.values()})


def sync(conn, client=None):
    try:
        client=client or Portal()
        index=client.manifest()
        data=load_missing(conn,client,index)
        return save(conn,'portal',index,data)
    except Exception as e:
        status='needs_token' if isinstance(e,TokenMissing) else 'error'
        msg=str(e) if isinstance(e,Problem) else 'Sync failed: '+type(e).__name__
        with conn:
            check_log(conn,'portal',status,latest(conn),0,msg)
        raise Problem(msg) from None


def summary(conn):
    def one(sql):
        row=conn.execute(sql).fetchone()
        return dict(row) if row is not None else None
    return {'latest':one('SELECT * FROM snapshots ORDER BY id DESC LIMIT 1'),
            'last_check':one('SELECT * FROM checks ORDER BY id DESC LIMIT 1'),
            'last_live_success':one("SELECT checked_at,snapshot_id FROM checks WHERE source='portal' AND status IN ('saved','unchanged') ORDER BY id DESC LIMIT 1"),
            'storage':one('SELECT count(*) AS unique_objects,sum(bytes) AS original_bytes FROM objects'),
            'current':one('SELECT (SELECT count(*) FROM latest_records) AS indexed_rows,(SELECT count(*) FROM latest_purchase_orders) AS recent_po_lines,(SELECT count(*) FROM latest_files JOIN indexing USING(sha256) WHERE issue IS NOT NULL) AS index_warnings')}


def export(conn, snapshot, target):
    sid=latest(conn) if snapshot=='latest' else int(snapshot)
    if not conn.execute('SELECT 1 FROM snapshots WHERE id=?',(sid,)).fetchone():
        raise Problem('Unknown snapshot number.')
    target.mkdir(mode=0o700,parents=True,exist_ok=False)
    for p,d,b in conn.execute('SELECT path,sha256,content FROM files JOIN objects USING(sha256) WHERE snapshot_id=?',(sid,)):
        if sha(b)!=d:
            raise Problem('Stored checksum mismatch.')
        path=target / relative(p)
        path.parent.mkdir(parents=True,exist_ok=True)
        with path.open('xb') as f:
            f.write(b)


def verify(conn):
    if conn.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or conn.execute('PRAGMA foreign_key_check').fetchone():
        raise Problem('SQLite integrity check failed.')
    if any(sha(b)!=d for d,b in conn.execute('SELECT sha256,content FROM objects')):
        raise Problem('Stored checksum mismatch.')
    if conn.execute('SELECT 1 FROM snapshots s WHERE file_count != (SELECT count(*) FROM files WHERE snapshot_id=s.id)').fetchone():
        raise Problem('Incomplete stored manifest.')


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    subs=parser.add_subparsers(dest='command',required=True)
    for cmd in ('seed','sync','status','verify','history'):
        subs.add_parser(cmd)
    p=subs.add_parser('export')
    p.add_argument('snapshot',help='number or latest')
    p.add_argument('target',type=Path,help='new destination directory')
    args=parser.parse_args()
    with (HOME/'.lock').open('a') as lock:
        if args.command in ('seed','sync'):
            try:
                fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            except BlockingIOError:
                print('Another sync is running. Skipped overlapping check.')
                return
        with contextlib.closing(connect()) as conn:
            if args.command in ('seed','sync'):
                seed(conn)
            if args.command=='sync':
                sync(conn)
            elif args.command=='verify':
                verify(conn)
            elif args.command=='export':
                export(conn,args.snapshot,args.target)
            elif args.command=='history':
                print(json.dumps([dict(r) for r in conn.execute('SELECT * FROM snapshots ORDER BY id')],indent=2))
                return
            print(json.dumps(summary(conn),indent=2))


if __name__=='__main__':
    try:
        main()
    except Problem as ex:
        print(str(ex), file=sys.stderr)
        sys.exit(2)
    except (sqlite3.Error,OSError,ValueError) as ex:
        print('Local operation failed: '+type(ex).__name__,file=sys.stderr)
        sys.exit(1)
