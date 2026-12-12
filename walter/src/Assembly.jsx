import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Plus,
  Minus,
  Focus,
  Layers,
  Rotate3D,
  TriangleAlert,
  CheckCircle2,
  CircleAlert,
  Download,
  Upload,
  X,
} from 'lucide-react'
import { Activity } from './Activity'
import { scene } from './pumpScene'
import { Modal, Title } from './UI'
import { fmt, imp, partName } from './logic.mjs'
import { ProductReview } from './ProductReview'
import { ProductFindings, findingsFor } from './ProductFindings'
import { productApi, productParts } from './product-data.mjs'
import { LoadError, WorkspaceLoading } from './LoadingState'
import productMaster from './product-import/products.csv?url&no-inline'
import productBom from './product-import/bom.csv?url&no-inline'
import productStock from './product-import/stock_snapshot.csv?url&no-inline'
import productOrders from './product-import/purchase_orders_ecp48_demo.csv?url&no-inline'

const demoImports = [
  { name: 'products.csv', url: productMaster, detail: 'Product master · registers ECP-48 and its production plan' },
  { name: 'bom.csv', url: productBom, detail: 'Bill of materials · lists the parts and quantities per pump' },
  { name: 'stock_snapshot.csv', url: productStock, detail: 'Stock snapshot · records finished ECP-48 inventory' },
  { name: 'purchase_orders_ecp48_demo.csv', url: productOrders, detail: 'Demo purchase order · gives Chaser a fresh supplier issue to investigate' },
]
const map = { housing: ['005', '007'], impeller: ['003'], rotor: ['004'], board: ['001', '002'], bracket: ['006'] }
const label = { housing: 'Housing', impeller: 'Impeller', rotor: 'Rotor', board: 'Board', bracket: 'Bracket' }
const color = { red: '#c54a37', amber: '#c67a20', green: '#12856b' }
export function checkPart(data, events, mid) {
  const sources = data.suppliers.filter((s) => s.parts.some((p) => p.mid === mid))
  if (!sources.length) return null
  const part = sources[0].parts.find((p) => p.mid === mid)
  const issues = data.cases.filter(
    (c) =>
      c.lines.some((r) => r.mid === mid) &&
      events.findLast((e) => e.payload.topic === c.id)?.payload.type !== 'resolve',
  )
  // A closed conversation cannot change the supplier's delivery promise or release a part.
  const scheduled = data.cases.filter((c) => c.kind === 'schedule' && c.lines[0].mid === mid)
  const late = scheduled.flatMap((c) => c.lines)
  const release = data.cases.some((c) => c.kind === 'approval' && c.lines[0].mid === mid)
  const quote = sources.some((s) => s.parts.some((p) => p.mid === mid && p.quoteReview?.held))
  const contractual = issues.filter((c) => c.kind === 'contract')
  const action =
    issues.find((c) => c.kind === 'schedule') || issues.find((c) => c.kind === 'approval') || contractual[0]
  const cover = part.daily ? part.stock / part.daily : Infinity
  const limit = cover < 7
  let status = limit
    ? 'Under 7 days'
    : late.length
      ? '+' + Math.max(...late.map((x) => x.days)) + ' days'
      : release
        ? 'Release due'
        : quote
          ? 'Check revision'
          : contractual.length
            ? 'Check terms'
            : 'On plan'
  const tone =
    limit || late.some((r) => r.days >= 10) ? 'red' : action || late.length || quote || release ? 'amber' : 'green'
  return { mid, part, cover, late, issues, action, status, tone, sources, contractual }
}
export function Assembly(props) {
  if (props.demo || props.data.offline) return <AssemblyScene {...props} />
  return <ConnectedAssembly {...props} />
}

function ConnectedAssembly(props) {
  const [atlas, setAtlas] = useState(null)
  const [error, setError] = useState('')
  const [version, reload] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    productApi('atlas', { signal: request.signal }).then((result) => {
      const products = result.products.filter((product) => productParts(result, product).length)
      setAtlas({ ...result, products })
      setError('')
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message)
    })
    return () => request.abort()
  }, [version])
  const [importOpen, setImportOpen] = useState(false)
  const [importedProduct, setImportedProduct] = useState('')
  const [importNotice, setImportNotice] = useState(null)
  const [newFindings, setNewFindings] = useState([])
  const refresh = () => {
    setError('')
    reload((value) => value + 1)
  }
  if (!atlas) return error
    ? <LoadError title="Product data unavailable" message={error} retry={refresh} />
    : <WorkspaceLoading page="assembly" />
  const importButton = <button className="productImportButton" data-spotlight="import"
    onClick={() => { setImportOpen(true); props.onTourImportOpen(true) }}>
    <Upload size={15} /> Import product
  </button>
  return <>
    {importNotice && <div className="productImportNotice">
      {importNotice.warning ? <TriangleAlert size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}
      <div role="status">
        <strong>{importNotice.title}</strong>
        <p>{importNotice.detail}</p>
        {importNotice.activity && <p>{importNotice.activity}</p>}
        {importNotice.run && <button className="textbtn" onClick={() => props.go('agents', importNotice.run)}>
          View agent activity for this import
        </button>}
      </div>
      <button className="iconbtn" aria-label="Dismiss import confirmation" onClick={() => setImportNotice(null)}>
        <X size={16} />
      </button>
    </div>}
    {atlas.products.length
      ? <AssemblyScene key={importedProduct} {...props} view={importedProduct ? '' : props.view}
          importedProduct={importedProduct} atlas={atlas} refresh={refresh} refreshError={error} importButton={importButton}
          newFindings={newFindings} />
      : <><Title side={importButton}>Product</Title><p>Import a product and its bill of materials to get started.</p></>}
    {importOpen && <ProductImport tourStep={props.tourStep} setTourStep={props.setTourStep}
      close={() => { setImportOpen(false); props.onTourImportOpen(false) }}
      onImported={(result, updated) => {
      props.onProductImport(updated)
      props.onTourImportComplete(result)
      const products = updated.products.filter((product) => productParts(updated, product).length)
      const added = products.find((product) => !atlas.products.some((previous) => previous.id === product.id))
      if (added) setImportedProduct(added.id)
      setAtlas({ ...updated, products })
      setError('')
      setNewFindings(result.new_finding_ids || [])
      const warning = result.status === 'partial' || result.review.length > 0 || result.email_failures > 0
      setImportNotice({
        warning,
        run: result.run_id,
        title: added ? `${added.id.replace(/^FG-/, '')} imported`
          : warning ? 'Import needs review'
            : result.status === 'unchanged' ? 'These files were already imported' : 'Product data updated',
        detail: result.email_failures ? 'The mail server did not accept the test email. View the agent activity for details.'
          : warning ? 'Some files or analysis steps need review.'
          : added ? `${added.bom.length} bill-of-materials lines added. ${added.forecast ? 'Supply forecast updated. ' : ''}The product is now open below.`
            : result.status === 'unchanged' ? 'Your product data is already up to date.' : 'The Product page has been refreshed.',
        activity: result.new_finding_ids?.length
          ? [`New findings: ${result.new_finding_ids.length}`,
            result.demo_emails_sent ? `Test emails sent: ${result.demo_emails_sent}` : '',
            result.simulated_requests ? `Simulated supplier requests: ${result.simulated_requests}` : ''].filter(Boolean).join(' · ')
          : '',
      })
      setImportOpen(false)
    }} />}
  </>
}

function ProductImport({ close, onImported, tourStep, setTourStep }) {
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [downloads, setDownloads] = useState([])
  const guided = ['downloads', 'files', 'upload'].includes(tourStep)
  const downloaded = (name) => {
    if (tourStep !== 'downloads') return
    const next = [...new Set([...downloads, name])]
    setDownloads(next)
    if (next.length === demoImports.length) setTourStep('files')
  }
  const submit = async (event) => {
    event.preventDefault()
    if (busy || !files.length) return
    setBusy(true)
    setError('')
    const body = new FormData()
    files.forEach((file) => body.append('files', file))
    try {
      const result = await productApi('atlas/import', { body })
      const updated = await productApi('atlas')
      onImported(result, updated)
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }
  return <Modal close={() => { if (!busy) close() }}>
    {guided && <div className="importTourModalStep">Guided tour · Step 2 of 4</div>}
    <h2>Import product</h2>
    <p>Import the product master, bill of materials, and stock snapshot in one batch.</p>
    <section className="productImportDownloads" aria-labelledby="product-import-downloads">
      <h3 id="product-import-downloads">ECP-48 demo files</h3>
      <p>Download all four CSVs and select them together under Product files. The fourth file adds a new purchase order so Walter can detect an issue and run Chaser.</p>
      <ul data-spotlight="downloads">
        {demoImports.map(({ name, url, detail }) => <li key={name}>
          <a href={url} download={name} onClick={() => downloaded(name)}>
            <span><strong>{name}</strong><small>{detail}</small></span>
            <Download size={16} aria-hidden="true" />
          </a>
        </li>)}
      </ul>
    </section>
    <form className="productImportForm" onSubmit={submit}>
      <label htmlFor="product-import-files">Product files</label>
      <input id="product-import-files" type="file" multiple accept=".csv,.xlsx" data-spotlight="files"
        disabled={busy} onChange={(event) => {
          const selected = Array.from(event.target.files)
          setFiles(selected)
          if (tourStep === 'files' && selected.length >= demoImports.length) setTourStep('upload')
        }} />
      {error && <p role="alert">{error}</p>}
      {busy && <div role="status">
        <p>Importing files and updating findings…</p>
        <a className="textbtn" href="#agents" target="_blank" rel="noopener">Watch agent activity in a new tab</a>
      </div>}
      <button className="productImportButton" data-spotlight={busy ? undefined : 'upload'} disabled={busy || !files.length}>Import files</button>
    </form>
  </Modal>
}

function AssemblyScene(props) {
  const { data, events, demo, atlas } = props
  const products = atlas ? atlas.products.map((product) => ({
    ...product,
    parts: productParts(atlas, product).map(({ mid }) => mid),
    weekly: product.plan,
    assembly: atlas.locations.find((location) => location.id === atlas.site)?.name || atlas.site,
  })) : data.products
  const start = props.view?.startsWith('CMP-') ? props.view : imp
  const [product, pickProduct] = useState(
      props.importedProduct || products.find((p) => p.id === 'FG-ECP-48' && p.parts.includes(start))?.id ||
        products.find((p) => p.parts.includes(start))?.id ||
        'FG-ECP-48',
    ),
    [chosen, pick] = useState(atlas && !props.view?.startsWith('CMP-') ? '' : start),
    [expanded, expand] = useState(true),
    [failed, fail] = useState(false)
  const host = useRef(),
    renderer = useRef(),
    items = useRef({})
  const sku = products.find((p) => p.id === product) || products[0]
  const importFindingIds = sku.id === 'FG-ECP-48' ? atlas?.ecp48_demo_finding_ids : undefined
  const importScoped = Array.isArray(importFindingIds)
  const list = atlas ? productParts(atlas, sku, importFindingIds) : sku.parts.map((mid) => checkPart(data, events, mid)).filter(Boolean)
  const mapped = Object.entries(map).map(([key, ids]) => [key, list.find((x) => ids.includes(x.mid.slice(-3)))])
  items.current = Object.fromEntries(mapped)
  const choice = list.find((x) => x.mid === chosen) || list[0],
    { mid, sources, status, tone, action } = choice
  const overview = atlas && !chosen
  const key = overview ? undefined : mapped.find(([, p]) => p?.mid === mid)?.[0]
  const partner = sources?.find((s) => s.id === action?.supplier) || sources?.[0]
  useEffect(() => { if (!overview) props.remember(mid) }, [mid, demo, overview])
  const queued = !atlas && events.findLast(
    ({ payload: q }) =>
      q.type === 'handoff' &&
      q.mid !== mid &&
      q.manifest === data.root &&
      !events.some((e) => e.payload.topic === q.caseId),
  )?.payload
  const jump = () => {
    const product = data.products.find((p) => p.parts.includes(queued.mid))
    if (product) {
      if (!sku.parts.includes(queued.mid)) pickProduct(product.id)
      pick(queued.mid)
    }
  }
  const change = (id) => {
    const next = products.find((candidate) => candidate.id === id)
    const currentGroup = Object.values(map).find((ids) => ids.includes(chosen.slice(-3)))
    const counterpart = next?.parts.find((part) => currentGroup?.includes(part.slice(-3)))
    const selection = !chosen ? '' : next?.parts.includes(chosen) ? chosen : counterpart || ''
    pickProduct(id)
    pick(selection)
    history.replaceState(null, '', '#assembly' + (selection ? '/' + selection : ''))
  }
  useEffect(() => {
    let view
    try {
      view = scene(host.current, (k) => {
        if (items.current[k]) pick(items.current[k].mid)
      })
      renderer.current = view
    } catch {
      fail(true)
    }
    return () => {
      view?.dispose()
      renderer.current = null
    }
  }, [])
  useEffect(() => {
    renderer.current?.highlight(key, '#5068ff')
  }, [key, tone, product])
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'red' ? TriangleAlert : CircleAlert
  return (
    <>
      <Title
        sub={
          <>
            {sku.assembly || 'Hamburg'} <i>·</i> {fmt(sku.weekly)} pumps / week <i>·</i> {list.length} purchased
            parts
          </>
        }
        side={
          <div className="productTitleActions">
          <label className="pumpProductDropdown">Product
            <select value={sku.id} onChange={(event) => change(event.target.value)} aria-label="Pump product">
            {products.map((p) => (
              <option value={p.id} key={p.id}>
                {p.id.slice(3)} · {p.name?.match(/\(([^)]+)\)/)?.[1] || 'Coolant pump'}
              </option>
            ))}
            </select>
          </label>
          {props.importButton}
          </div>
        }
      >
        {sku.id.slice(3)} coolant pump
      </Title>
      {queued && (
        <button className="textbtn" style={{ marginBottom: 12 }} onClick={jump}>
          Walter review ready · {partName(queued.mid)} <ArrowRight size={14} />
        </button>
      )}
      <div className="networkLayout assemblyGrid">
        <div className="machine" data-tour="pump">
          <div className="machineTop between">
            <div className="eyebrow">{sku.id.slice(3)} / {atlas ? 'Illustrative pump' : 'Coolant pump'}</div>
            <div className="buttons">
              <span className="key red">At risk</span>
              <span className="key amber">Check</span>
              <span className="key green">On plan</span>
            </div>
          </div>
          <div ref={host} className={'hardware' + (expanded ? '' : ' collapsed')}>
            <svg className="leaders" width="100%" height="100%">
              {mapped.map(([k, x]) => (
                <g key={k} className={x?.tone}>
                  <path className="leader" />
                  <circle className="pinRing" r="10" />
                  <circle className="pin" r="4.3" />
                </g>
              ))}
            </svg>
            {mapped.map(([k, x]) => (
              <button
                key={k}
                onClick={() => {
                  if (x) pick(x.mid)
                  if (x && props.tourStep === 'findings') props.setTourStep('finish')
                }}
                data-spotlight={x && k === 'rotor' ? 'findings' : undefined}
                className={'partPin ' + x?.tone + (k === key ? ' selected' : '')}
                aria-pressed={k === key}
                disabled={!x}
                aria-label={'Inspect ' + label[k]}
              >
                <b>{label[k]}</b>
                <span>{atlas && x ? findingsFor(x)[0]?.title || (importScoped ? 'No new supplier finding' : 'No supplier follow-up') : x?.status || 'No evidence'}</span>
              </button>
            ))}
            {failed && <div className="diagramFallback">Use the part selector to inspect a component.</div>}
          </div>
          <div className="machineFoot between">
            <button
              className={'secondary ' + (expanded ? 'viewOn' : '')}
              onClick={() => {
                renderer.current?.explode(expanded ? 0 : 1)
                expand(!expanded)
              }}
            >
              <Layers size={15} />
              {expanded ? 'Assemble' : 'Explode'}
            </button>
            <small className="buttons">
              <Rotate3D size={16} />
              Drag to rotate
            </small>
            <div className="buttons">
              <button className="iconbtn" aria-label="Zoom out" onClick={() => renderer.current?.zoom(0.87)}>
                <Minus size={16} />
              </button>
              <button className="iconbtn" aria-label="Zoom in" onClick={() => renderer.current?.zoom(1.15)}>
                <Plus size={16} />
              </button>
              <button className="iconbtn" aria-label="Center model" onClick={() => renderer.current?.home()}>
                <Focus size={17} />
              </button>
            </div>
          </div>
        </div>
        <section className={'panel partInfo section fade ' + tone} key={mid} data-tour="focusPart">
          {!overview && atlas && <button className="textbtn" onClick={() => {
            pick('')
            history.replaceState(null, '', '#assembly')
          }}>All product findings</button>}
          {!overview && <div className="between">
            <span className="stateChip">
              <Icon size={15} />
              {status}
            </span>
          </div>}
          {overview ? <ProductFindings list={list} select={pick} importScoped={importScoped}
            newFindings={importFindingIds || props.newFindings} /> : atlas
            ? <ProductReview {...props} atlas={atlas} choice={choice} product={sku} importScoped={importScoped} />
            : <Activity {...props} choice={choice} partner={partner} />}
        </section>
      </div>
    </>
  )
}
