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
} from 'lucide-react'
import { Activity } from './Activity'
import { scene } from './pumpScene'
import { Title } from './UI'
import { fmt, imp, partName } from './logic.mjs'
import { ProductReview } from './ProductReview'
import { ProductFindings, findingsFor } from './ProductFindings'
import { productApi, productParts } from './product-data.mjs'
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
      if (!products.length) throw new Error('No indexed product BOMs with supplier mappings are available.')
      setAtlas({ ...result, products })
      setError('')
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message)
    })
    return () => request.abort()
  }, [version])
  const refresh = () => {
    setError('')
    reload((value) => value + 1)
  }
  if (!atlas) return (
    <section className="panel section" aria-live="polite">
      <h2>{error ? 'Product data unavailable' : 'Loading indexed product data…'}</h2>
      {error && <><p>{error}</p><button className="secondary" onClick={refresh}>Retry</button></>}
    </section>
  )
  return <AssemblyScene {...props} atlas={atlas} refresh={refresh} refreshError={error} />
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
      products.find((p) => p.id === 'FG-ECP-48' && p.parts.includes(start))?.id ||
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
  const list = atlas ? productParts(atlas, sku) : sku.parts.map((mid) => checkPart(data, events, mid)).filter(Boolean)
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
          <label className="pumpProductDropdown">Product
            <select value={sku.id} onChange={(event) => change(event.target.value)} aria-label="Pump product">
            {products.map((p) => (
              <option value={p.id} key={p.id}>
                {p.id.slice(3)} · {p.name?.match(/\(([^)]+)\)/)?.[1] || 'Coolant pump'}
              </option>
            ))}
            </select>
          </label>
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
                onClick={() => x && pick(x.mid)}
                className={'partPin ' + x?.tone + (k === key ? ' selected' : '')}
                aria-pressed={k === key}
                disabled={!x}
                aria-label={'Inspect ' + label[k]}
              >
                <b>{label[k]}</b>
                <span>{atlas && x ? findingsFor(x)[0]?.title || 'No supplier follow-up' : x?.status || 'No evidence'}</span>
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
          {overview ? <ProductFindings list={list} select={pick} /> : atlas
            ? <ProductReview {...props} atlas={atlas} choice={choice} product={sku} />
            : <Activity {...props} choice={choice} partner={partner} />}
        </section>
      </div>
    </>
  )
}
