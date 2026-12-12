PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS objects (
    sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64),
    bytes INTEGER NOT NULL CHECK(bytes=length(content)),
    content BLOB NOT NULL
);
-- A snapshot is an entire consistent manifest. Many snapshots can reference one object.
CREATE TABLE IF NOT EXISTS snapshots (
    id INTEGER PRIMARY KEY,
    observed_at TEXT NOT NULL,
    source TEXT NOT NULL,
    parent INTEGER REFERENCES snapshots(id),
    file_count INTEGER NOT NULL CHECK(file_count>0),
    added INTEGER NOT NULL,
    modified INTEGER NOT NULL,
    removed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS files (
    snapshot_id INTEGER NOT NULL REFERENCES snapshots(id),
    path TEXT NOT NULL,
    sha256 TEXT NOT NULL REFERENCES objects(sha256),
    PRIMARY KEY (snapshot_id,path)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS path_history ON files(path,snapshot_id);
CREATE TABLE IF NOT EXISTS changes (
    snapshot_id INTEGER NOT NULL REFERENCES snapshots(id),
    path TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('added','modified','removed')),
    old_sha256 TEXT REFERENCES objects(sha256),
    new_sha256 TEXT REFERENCES objects(sha256),
    PRIMARY KEY (snapshot_id,path)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS checks (
    id INTEGER PRIMARY KEY, checked_at TEXT NOT NULL, source TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('saved','unchanged','needs_token','error')),
    snapshot_id INTEGER REFERENCES snapshots(id),
    downloaded INTEGER NOT NULL, detail TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
    sha256 TEXT NOT NULL REFERENCES objects(sha256),
    row_no INTEGER NOT NULL, row_key TEXT NOT NULL,
    data TEXT NOT NULL CHECK(json_valid(data)),
    PRIMARY KEY (sha256,row_key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS indexing (
    sha256 TEXT PRIMARY KEY REFERENCES objects(sha256),
    format TEXT NOT NULL, row_count INTEGER NOT NULL, issue TEXT
);
CREATE VIEW IF NOT EXISTS latest_files AS
    SELECT f.*,o.bytes FROM files f JOIN objects o USING(sha256)
    WHERE f.snapshot_id=(SELECT max(id) FROM snapshots);
CREATE VIEW IF NOT EXISTS file_history AS
    SELECT c.snapshot_id,s.observed_at,s.source,c.path,c.action,c.old_sha256,c.new_sha256,o.bytes
    FROM changes c JOIN snapshots s ON s.id=c.snapshot_id
    LEFT JOIN objects o ON o.sha256=c.new_sha256;
CREATE VIEW IF NOT EXISTS all_records AS
    SELECT f.snapshot_id,f.path,r.row_no,r.row_key,r.data
    FROM files f JOIN records r USING(sha256);
CREATE VIEW IF NOT EXISTS latest_records AS
    SELECT * FROM all_records WHERE snapshot_id=(SELECT max(id) FROM snapshots);
CREATE VIEW IF NOT EXISTS record_changes AS
    SELECT c.snapshot_id,c.path,n.row_key,
           CASE WHEN p.data IS NULL THEN 'added' ELSE 'modified' END AS action,
           p.data AS old_data,n.data AS new_data
    FROM changes c JOIN records n ON n.sha256=c.new_sha256
    LEFT JOIN records p ON p.sha256=c.old_sha256 AND p.row_key=n.row_key
    WHERE n.data IS NOT p.data
    UNION ALL
    SELECT c.snapshot_id,c.path,p.row_key,'removed',p.data,NULL
    FROM changes c JOIN records p ON p.sha256=c.old_sha256
    LEFT JOIN records n ON n.sha256=c.new_sha256 AND n.row_key=p.row_key
    WHERE n.data IS NULL;
CREATE VIEW IF NOT EXISTS latest_purchase_orders AS
    SELECT snapshot_id, path, row_key,
        json_extract(data,'$.po_number') AS po_number, json_extract(data,'$.po_line') AS po_line,
        json_extract(data,'$.supplier_id') AS supplier_id, json_extract(data,'$.material_id') AS material_id,
        json_extract(data,'$.plant') AS plant, CAST(json_extract(data,'$.quantity') AS INTEGER) AS quantity,
        CAST(json_extract(data,'$.unit_price') AS REAL) AS unit_price, json_extract(data,'$.currency') AS currency,
        json_extract(data,'$.order_date') AS order_date, json_extract(data,'$.requested_date') AS requested_date,
        json_extract(data,'$.promised_date') AS promised_date, json_extract(data,'$.actual_delivery_date') AS actual_delivery_date,
        json_extract(data,'$.status') AS status, json_extract(data,'$.buyer') AS buyer,
        json_extract(data,'$.incoterm') AS incoterm, json_extract(data,'$.note') AS note
    FROM latest_records WHERE path LIKE 'acme/erp/purchase_orders%' AND json_type(data,'$.po_number') IS NOT NULL;
CREATE VIEW IF NOT EXISTS purchase_order_history AS
    SELECT snapshot_id,path,row_key,action,
      COALESCE(json_extract(new_data,'$.po_number'),json_extract(old_data,'$.po_number')) AS po_number,
      COALESCE(json_extract(new_data,'$.po_line'),json_extract(old_data,'$.po_line')) AS po_line,
      json_extract(old_data,'$.status') AS old_status, json_extract(new_data,'$.status') AS new_status,
      json_extract(old_data,'$.promised_date') AS previous_date, json_extract(new_data,'$.promised_date') AS promised_date,
      old_data,new_data
    FROM record_changes WHERE path LIKE 'acme/erp/purchase_orders%' AND json_type(COALESCE(new_data,old_data),'$.po_number') IS NOT NULL;
