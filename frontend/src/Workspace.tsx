import { Ink, Scratch } from './cinema/Ink'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  CloudUpload,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import type { ImportReport } from '../../API_CONTRACT'
import {
  active,
  api,
  caseView,
  clean,
  code,
  current,
  day,
  filename,
  getPart,
  isReview,
  match,
  num,
  partView,
  srcView,
  title,
  type Atlas,
  type Open,
  type OpenItem,
  type SourceVersion,
  type Issue,
} from './data'
import { Directory, Profile } from './Network'
import { Receiving } from './Handoff'
import { CaseDetail, PartDetail, OrderDetail } from './Detail'
type Props = { data: Atlas; open: Open }
function SearchBox({
  value,
  change,
  hint,
  focus = false,
}: {
  value: string
  change: (q: string) => void
  hint: string
  focus?: boolean
}) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        autoFocus={focus}
        type="search"
        value={value}
        onChange={(e) => change(e.target.value)}
        aria-label={hint}
        placeholder={hint}
      />
    </label>
  )
}
export function FileIcon({ path }: { path: string }) {
  const Icon = /\.(xlsx|csv)$/i.test(path)
    ? FileSpreadsheet
    : /\.(png|jpe?g)$/i.test(path)
      ? FileImage
      : FileText
  return (
    <span className={'partIcon ' + (Icon === FileSpreadsheet ? 'green' : Icon === FileText ? 'blue' : '')}>
      <Icon size={17} />
    </span>
  )
}
function SourceRow({ source: v, open }: { source: SourceVersion; open: Open }) {
  return (
    <button className="listing" onClick={() => open(srcView(v))}>
      <FileIcon path={v.path} />
      <span className="grow">
        <b>{filename(v.path)}</b>
        <small>
          {v.note || v.tables.map(clean).join(' · ') || 'Document'} · {v.links.length} linked IDs
        </small>
      </span>
      <span className={'badge ' + (isReview(v) ? 'amber' : v.state === 'mapped' ? 'green' : 'blue')}>
        {clean(v.state)}
      </span>
      <ChevronRight size={15} />
    </button>
  )
}
function sourceName(path: string) {
  const name = filename(path)
  if (document.documentElement.classList.contains('guided')) {
    if (/^open_shipments[.]csv$/i.test(name)) return 'Shipment export · CSV'
    if (/^open_shipments_tracker.*[.]xlsx$/i.test(name)) return 'Tracker · XLSX'
  }
  return name
}
export function Evidence({ path, data, open, caption }: { path: string; caption?: string } & Props) {
  const file = data.sources.find((v) => v.path === path.split('#')[0])
  return (
    <button disabled={!file} className="listing" onClick={() => file && open(srcView(file))}>
      {caption === 'Arrived port' || caption === 'In transit' ? (
        <Ink name={caption === 'Arrived port' ? 'crane' : 'sea'} />
      ) : (
        <FileIcon path={path} />
      )}
      <span className="grow">
        <b>{caption || filename(path)}</b>
        <small>
          {caption
            ? sourceName(path)
            : file?.note || file?.tables.map(clean).join(' · ') || 'Source unavailable'}
        </small>
      </span>
      {file && <ChevronRight size={15} />}
    </button>
  )
}
function Subnav({ names, idx, set }: { names: string[]; idx: number; set: (i: number) => void }) {
  return (
    <div className="subnav">
      {names.map((name, i) => (
        <button key={i} aria-pressed={i === idx} onClick={() => set(i)}>
          {name}
        </button>
      ))}
    </div>
  )
}
export function Finding({ issue, open }: { issue: Issue; open: Open }) {
  return (
    <button className="listing finding" data-issue={issue.id} onClick={() => open(caseView(issue))}>
      <span
        className={
          'badge ' + (issue.status === 'resolved' ? 'green' : issue.severity >= 4 ? 'amber' : 'blue')
        }
      >
        {issue.status === 'resolved'
          ? 'Closed'
          : issue.severity >= 4
            ? 'High'
            : issue.severity === 3
              ? 'Medium'
              : 'Low'}
      </span>
      <span className="grow">
        <b>{title(issue)}</b>
        <small>{issue.summary}</small>
      </span>
      <span className="mono">{issue.product_id || issue.part_id || clean(issue.raised_by)}</span>
      <ChevronRight size={16} />
    </button>
  )
}
export function Cases({ data, open }: Props) {
  const [tab, setTab] = useState(0),
    [q, setQ] = useState('')
  const openCases = active(data)
  const rows = [
    openCases,
    openCases.filter((i) => i.severity >= 4),
    data.issues.filter((i) => i.status === 'resolved'),
  ][tab].filter((i) =>
    match(q, i.summary, i.reason, i.type, title(i), i.part_id, i.po_number, i.supplier_id, i.product_id),
  )
  return (
    <>
      <div className="pageHead">
        <div>
          <div className="crumb">
            {data.customer} / {data.buyer}
          </div>
          <h1>Recovery cases</h1>
        </div>
        <SearchBox value={q} change={setQ} hint="Find a case or PO" />
      </div>
      <section className="panel list">
        <Subnav names={['Open · ' + openCases.length, 'High priority', 'Closed']} idx={tab} set={setTab} />
        {rows.map((i) => (
          <Finding key={i.id} issue={i} open={open} />
        ))}
        {!rows.length && <p className="empty">No cases in this view.</p>}
      </section>
    </>
  )
}
export function DataHub({ data, open }: Props) {
  const [tab, setTab] = useState(0),
    [q, setQ] = useState(''),
    [limit, setLimit] = useState(40)
  const sources = current(data),
    review = sources.filter(isReview)
  const filtered = (tab === 1 ? review : sources).filter((v) =>
    match(q, v.path, v.tables, v.links, v.excerpt, v.note),
  )
  return (
    <>
      <div className="pageHead">
        <div>
          <div className="crumb">{data.customer} / Evidence</div>
          <h1>Data hub</h1>
        </div>
        <button className="subtle" onClick={() => open({ kind: 'import' })}>
          <FolderOpen size={16} />
          Add files or folder
        </button>
      </div>
      <div className="panel totals">
        {Object.entries({ sources: sources.length, ...data.counts }).map(([key, value]) => (
          <div key={key}>
            <small>{clean(key)}</small>
            <strong>{num(value)}</strong>
          </div>
        ))}
      </div>
      <section className="panel list">
        <Subnav
          names={[
            'All sources',
            'Needs review · ' + review.length,
            'Conflicts · ' + data.conflicts.length,
            'Field changes',
            'Agent runs',
          ]}
          idx={tab}
          set={(i) => {
            setTab(i)
            setQ('')
            setLimit(40)
          }}
        />
        {tab < 2 && (
          <>
            <div className="tableHead">
              <SearchBox value={q} change={setQ} hint="Search files or linked IDs" />
              <small>{num(filtered.length)} files</small>
            </div>
            {filtered.slice(0, limit).map((v) => (
              <SourceRow key={v.id} source={v} open={open} />
            ))}
            {filtered.length > limit && (
              <button className="more" onClick={() => setLimit(limit + 40)}>
                Show more
              </button>
            )}
            {!filtered.length && <p className="empty">No matching files.</p>}
          </>
        )}
        {tab === 2 &&
          (data.conflicts.length ? (
            data.conflicts.map((c, i) => (
              <section className="conflict" key={i} data-conflict={c.entity_id}>
                <h3>
                  {clean(c.field)} <span className="mono">{c.entity_id}</span>
                </h3>
                <div className={c.field === 'status' ? 'statusCompare' : ''}>
                  <Evidence data={data} open={open} path={c.source_a} caption={clean(c.value_a)} />
                  {c.field === 'status' ? (
                    <span className="conflictCross">
                      <Scratch type="cross" />
                    </span>
                  ) : (
                    <ArrowRight size={18} />
                  )}
                  <Evidence data={data} open={open} path={c.source_b} caption={clean(c.value_b)} />
                </div>
              </section>
            ))
          ) : (
            <p className="empty">No open conflicts.</p>
          ))}
        {tab === 3 &&
          (data.changes.length ? (
            data.changes.map((c) => (
              <Evidence
                key={c.id}
                open={open}
                data={data}
                path={c.source}
                caption={
                  c.entity_key + ' · ' + clean(c.field) + ' · ' + (c.old_value || '—') + ' → ' + c.new_value
                }
              />
            ))
          ) : (
            <p className="empty">Changes appear when an existing record is updated.</p>
          ))}
        {tab === 4 &&
          data.activity.map((a) => (
            <div key={a.id} className="listing">
              <span className="badge blue">{clean(a.agent)}</span>
              <span className="grow">
                <b>{clean(a.action)}</b>
                <small>{a.detail}</small>
              </span>
              <span className="mono">{a.run_id}</span>
            </div>
          ))}
      </section>
    </>
  )
}
function Source({ data, open, id }: Props & { id: string }) {
  const v = data.sources.find((x) => x.id === Number(id))!
  const versions = data.sources.filter((x) => x.path === v.path)
  const links = v.links.flatMap((id) => getPart(data, id) ?? [])
  const changes = data.changes.filter((x) => x.run_id === v.run_id && x.source.split('#')[0] === v.path)
  return (
    <>
      <h2>{filename(v.path)}</h2>
      <p className="mono">{v.path}</p>
      <div className="row">
        <span className={'badge ' + (isReview(v) ? 'amber' : 'green')}>{v.note || clean(v.state)}</span>
        <a href={'/api/atlas/sources/' + v.id} className="subtle" download>
          <Download size={15} />
          Original · {num(Math.ceil(v.bytes / 1024))} KB
        </a>
      </div>
      {versions.length > 1 && (
        <>
          <h3>Version history</h3>
          {versions.map((x, i) => (
            <button key={x.id} className="listing" disabled={x.id === v.id} onClick={() => open(srcView(x))}>
              v{versions.length - i} · {day(x.created_at)} · {x.sha256.slice(0, 12)}
              {!i ? ' · Latest' : ''}
            </button>
          ))}
        </>
      )}
      {changes.length > 0 && (
        <>
          <h3>Recent changes</h3>
          {changes.map((c) => (
            <p key={c.id}>
              {c.entity_key} · {c.field}
              <br />
              {c.old_value} → {c.new_value}
            </p>
          ))}
        </>
      )}
      {/\.(png|jpe?g)$/i.test(v.path) && (
        <img alt="Original scan" className="scanPreview" src={'/api/atlas/sources/' + v.id} />
      )}
      {v.excerpt && (
        <>
          <h3>Source preview</h3>
          <pre>{v.excerpt}</pre>
        </>
      )}
      {links.length > 0 && (
        <>
          <h3>Linked components</h3>
          <div className="chips">
            {links.map((p) => (
              <button className="subtle mono" key={p.id} onClick={() => open(partView(p))}>
                {p.id}
              </button>
            ))}
          </div>
        </>
      )}
      {Object.keys(v.mapping).length > 0 && (
        <>
          <h3>Column mapping</h3>
          {Object.entries(v.mapping).map(([k, val]) => (
            <div className="row pair" key={k}>
              <span>{k}</span>
              <b className="mono">{val}</b>
            </div>
          ))}
        </>
      )}
      <h3>SHA-256</h3>
      <p className="mono">{v.sha256}</p>
    </>
  )
}
function SearchAll({ data, open }: Props) {
  const [q, setQ] = useState('')
  const parts = data.parts.filter((p) => match(q, p.name, p.id, ...p.suppliers.map((s) => s.name)))
  const orders = q
    ? data.parts.flatMap((p) => p.orders.filter((o) => match(q, o.number)).map((o) => ({ p, o })))
    : []
  const cases = active(data).filter((i) => match(q, i.summary, i.part_id, i.po_number, i.shipment_id))
  const sources = current(data).filter((v) => match(q, v.path, v.links, v.excerpt))
  return (
    <>
      <SearchBox value={q} change={setQ} hint="Search a part, PO, shipment or source" focus />
      {!!orders.length && <h3>Orders</h3>}
      {orders.slice(0, 20).map(({ p, o }) => (
        <button
          className="listing"
          key={o.number + '/' + o.line}
          onClick={() => open({ kind: 'order', id: o.number + '/' + o.line })}
        >
          {o.number} / {o.line} · {p.id}
        </button>
      ))}
      {!!parts.length && <h3>Parts</h3>}
      {parts.slice(0, 12).map((p) => (
        <button className="listing" key={p.id} onClick={() => open(partView(p))}>
          <span className="grow">
            {p.name}
            <small>{p.id}</small>
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
      {!!cases.length && <h3>Cases</h3>}
      {cases.slice(0, 10).map((i) => (
        <Finding key={i.id} issue={i} open={open} />
      ))}
      {!!sources.length && <h3>Sources</h3>}
      {sources.slice(0, 30).map((v) => (
        <SourceRow key={v.id} source={v} open={open} />
      ))}
      {!orders.length && !parts.length && !cases.length && !sources.length && <p>No records found.</p>}
    </>
  )
}

export async function readDrop(transfer: DataTransfer) {
  const items = Array.from(transfer.items)
    .map((i) => i.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => !!e)
  if (!items.length) return Array.from(transfer.files)
  const result: File[] = []
  async function visit(entry: FileSystemEntry) {
    if (entry.name.startsWith('.')) return
    if (entry.isFile) {
      const f = await new Promise<File>((ok, err) => (entry as FileSystemFileEntry).file(ok, err))
      Object.defineProperty(f, 'webkitRelativePath', { value: entry.fullPath.slice(1) })
      result.push(f)
    } else {
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      for (;;) {
        const entries = await new Promise<FileSystemEntry[]>((ok, err) => reader.readEntries(ok, err))
        if (!entries.length) break
        await Promise.all(entries.map(visit))
      }
    }
  }
  await Promise.all(items.map(visit))
  return result
}
function Import({ files, reload, data, open }: Props & { files: File[]; reload: () => Promise<void> }) {
  const [batch, setBatch] = useState(files),
    [report, setReport] = useState<ImportReport>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const before = useRef(data.products)
  const input = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null)
  useEffect(() => {
    folder.current?.setAttribute('webkitdirectory', '')
  }, [])
  useEffect(() => {
    setBatch(files)
    setReport(undefined)
    setError('')
  }, [files])
  const pick = (list: FileList | null) => {
    if (list?.length) {
      setBatch(Array.from(list).filter((f) => !f.name.startsWith('.')))
      setReport(undefined)
      setError('')
    }
  }
  async function submit() {
    before.current = data.products
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      batch.forEach((f) => form.append('files', f, f.webkitRelativePath || f.name))
      const report = await api<ImportReport>('atlas/import', { method: 'POST', body: form })
      await reload()
      setReport(report)
      setBatch([])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        multiple
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={folder}
        hidden
        type="file"
        multiple
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = ''
        }}
      />
      <button className="dropArea" disabled={busy} onClick={() => input.current?.click()}>
        <CloudUpload size={30} />
        Drop files here or browse<small>CSV, XLSX, JSON, PDF, DOCX, JPG, PNG, MD or TXT</small>
      </button>
      <button className="subtle wide" disabled={busy} onClick={() => folder.current?.click()}>
        <FolderOpen size={16} />
        Choose a folder
      </button>
      <p>
        {data.offline
          ? 'Files stay on this computer.'
          : 'Connected mode may send content to the configured model.'}{' '}
        Duplicate files are skipped. A new version of the same path keeps its original for comparison. No
        supplier emails are sent.
      </p>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {!!batch.length && (
        <>
          <h3>
            {num(batch.length)} selected · {num(batch.reduce((n, f) => n + f.size, 0) / 1024 / 1024)} MB
          </h3>
          {batch.slice(0, 5).map((f, i) => (
            <div className="listing" key={i}>
              <FileIcon path={f.name} />
              <span className="grow">{f.name}</span>
            </div>
          ))}
          {batch.length > 5 && <small>+ {batch.length - 5} more</small>}
          <button className="primary wide submit" disabled={busy} onClick={submit}>
            {busy ? (
              <>
                <RefreshCw className="spin" size={16} />
                Matching and recalculating…
              </>
            ) : (
              <>
                Import {batch.length === 1 ? 'file' : num(batch.length) + ' files'}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </>
      )}
      {report && (
        <div role="status">
          <h3>
            {report.status === 'unchanged'
              ? 'Already up to date'
              : report.status === 'partial'
                ? 'Imported with errors'
                : 'Import complete'}
          </h3>
          <p>
            {report.added} new · {report.changed} revised · {report.skipped} duplicates ·{' '}
            {report.review.length} need review
          </p>
          {report.run_id && data.products.some((p) => p.forecast) && (
            <div className="decision">
              <div className="eyebrow">Book-stock coverage · before → after</div>
              {data.products.map((p) => {
                const old = before.current.find((x) => x.id === p.id)?.forecast?.projected_packed
                const now = p.forecast?.projected_packed
                return (
                  <div key={p.id} className="row pair">
                    <b>{code(p)}</b>
                    <span>
                      {num(old)} → <b>{num(now)}</b> units
                    </span>
                  </div>
                )
              })}
            </div>
          )}
          {report.failures?.map((x) => (
            <p key={x.trace_id}>
              {x.agent} · Trace {x.trace_id}
            </p>
          ))}
          {report.run_id &&
            data.sources
              .filter((v) => v.run_id === report.run_id)
              .slice(0, 20)
              .map((v) => <SourceRow key={v.id} source={v} open={open} />)}
        </div>
      )}
    </>
  )
}
export function Drawer({
  data,
  open,
  item,
  close,
  back,
  files,
  reload,
}: Props & {
  item: OpenItem
  close: () => void
  back?: () => void
  files: File[]
  reload: () => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  const props = { data, open }
  let content: ReactNode
  switch (item.kind) {
    case 'directory':
      content = <Directory {...props} />
      break
    case 'person':
    case 'vendor':
      content = <Profile {...props} company={item.kind === 'vendor'} id={item.id} />
      break
    case 'handoff':
      content = <Receiving {...props} />
      break
    case 'case':
      content = <CaseDetail {...props} id={item.id} />
      break
    case 'part':
      content = <PartDetail {...props} id={item.id} />
      break
    case 'source':
      content = <Source {...props} id={item.id} />
      break
    case 'order':
      content = <OrderDetail {...props} id={item.id} />
      break
    case 'import':
      content = <Import {...props} files={files} reload={reload} />
      break
    case 'search':
      content = <SearchAll {...props} />
      break
  }
  const heading = {
    vendor: 'Supplier profile',
    person: 'Employee profile',
    directory: 'People & suppliers',
    handoff: 'Receiving handoff',
    case: 'Recovery plan',
    part: 'Part details',
    source: 'Source evidence',
    order: 'Purchase order',
    import: 'Import data',
    search: 'Search Walter',
  }[item.kind]
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      aria-label={heading}
    >
      <div className="drawer">
        <div className="drawerHead">
          {back && (
            <button className="icon" aria-label="Back" onClick={back}>
              <ArrowLeft size={18} />
            </button>
          )}
          <h2>{heading}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="drawerBody">{content}</div>
      </div>
    </dialog>
  )
}
