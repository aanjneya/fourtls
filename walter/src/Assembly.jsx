import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Plus,
  Minus,
  Focus,
  Layers,
  Boxes,
  Rotate3D,
  ChevronRight,
  ChevronDown,
  TriangleAlert,
  CheckCircle2,
  CircleAlert,
  ArrowUpRight,
  MousePointer2,
} from 'lucide-react'
import { Activity } from './Activity'
import { scene } from './pumpScene'
import { Title, Mark, Source, Badge, Tile } from './UI'
import { fmt, imp, names, partName, fmtDate } from './logic.mjs'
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
  const { data, events, go, select, choose, demo } = props
  const start = props.view?.startsWith('CMP-') ? props.view : imp
  const [product, pickProduct] = useState(
      data.products.find((p) => p.id === 'FG-ECP-48' && p.parts.includes(start))?.id ||
        data.products.find((p) => p.parts.includes(start))?.id ||
        'FG-ECP-48',
    ),
    [chosen, pick] = useState(start),
    [expanded, expand] = useState(true),
    [failed, fail] = useState(false)
  const host = useRef(),
    renderer = useRef(),
    items = useRef({})
  const sku = data.products.find((p) => p.id === product) || data.products[0]
  const list = sku.parts.map((mid) => checkPart(data, events, mid)).filter(Boolean)
  const mapped = Object.entries(map).map(([key, ids]) => [key, list.find((x) => ids.includes(x.mid.slice(-3)))])
  items.current = Object.fromEntries(mapped)
  const choice = list.find((x) => x.mid === chosen) || list[0],
    { part, mid, late, sources, status, tone, action, cover, contractual, issues } = choice
  const key = mapped.find(([, p]) => p?.mid === mid)?.[0]
  const partner = sources.find((s) => s.id === action?.supplier) || sources[0]
  useEffect(() => props.remember(mid), [mid, demo])
  const queued = events.findLast(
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
  const r = late[0]
  const open = () => {
    select(partner.id)
    if (action) go('inbox', action.id)
    else go('profiles')
  }
  const change = (id) => {
    pickProduct(id)
    pick(imp)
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
    renderer.current?.highlight(key, color[tone])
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
          <div className="seg mode">
            {data.products.map((p) => (
              <button className={p.id === sku.id ? 'active' : ''} key={p.id} onClick={() => change(p.id)}>
                {p.id.slice(3)}
              </button>
            ))}
          </div>
        }
      >
        Acme operations
      </Title>
      {queued && (
        <button className="textbtn" style={{ marginBottom: 12 }} onClick={jump}>
          Walter review ready · {partName(queued.mid)} <ArrowRight size={14} />
        </button>
      )}
      <div className="networkLayout assemblyGrid">
        <div className="machine" data-tour="pump">
          <div className="machineTop between">
            <div className="eyebrow">{sku.id.slice(3)} / Coolant pump</div>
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
                aria-label={'Inspect ' + label[k]}
              >
                <b>{label[k]}</b>
                <span>{x?.status || 'No evidence'}</span>
              </button>
            ))}
            {failed && <div className="diagramFallback">Choose a component below to inspect its record.</div>}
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
          <div className="between">
            <div className="eyebrow">
              {events.some((e) => e.payload.topic === 'brief-' + mid && e.payload.manifest === data.root)
                ? 'Walter review · '
                : ''}
              {mid}
            </div>
            <span className="stateChip">
              <Icon size={15} />
              {status}
            </span>
          </div>
          <Activity {...props} choice={choice} partner={partner} />
        </section>
      </div>
      <div className="between suphead">
        <h3>
          Parts <span>{list.length}</span>
        </h3>
        <button className="textbtn" onClick={() => go('home', mid)}>
          Supplier network <ArrowRight size={16} />
        </button>
      </div>
      <div className="partsRail">
        {list.map((x) => (
          <button
            key={x.mid}
            className={'partPick ' + x.tone + (mid === x.mid ? ' viewing' : '')}
            onClick={() => pick(x.mid)}
          >
            <b>
              {partName(x.mid)
                .replace('Mounting bracket', 'Bracket')
                .replace('Rotor assembly', 'Rotor')
                .replace('Shipping carton', 'Carton')
                .replace('Installation leaflet', 'Leaflet')}
            </b>
            <span className={'key ' + x.tone}>{x.status}</span>
          </button>
        ))}
      </div>
      <details className="quiet">
        <summary>What the checks cover</summary>
        <p>
          Each tag shows the most urgent issue among date changes, approval, terms and seven days of book
          inventory. A ten-day slip or less than seven days of cover marks risk. On plan applies only to these
          checks. Prior receipt differences remain on each supplier’s record. Book quantities require physical
          confirmation.
        </p>
        <p>
          Illustrative pump. ProRotor fits the magnet segments into the rotor, so they do not count as a separate
          purchase.
        </p>
        <Source data={data} match="master/bom.csv" title="Bill of materials" />
      </details>
    </>
  )
}
