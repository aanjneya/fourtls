import React, { useState, useEffect } from 'react'
import {
  Anchor,
  ArrowRight,
  ArrowUpRight,
  Globe2,
  GitFork,
  Users,
  ChevronRight,
  RotateCcw,
  CircleAlert,
  Ship,
  MapPin,
  UserRound,
} from 'lucide-react'
import { Title, Mark, Network, Badge } from './UI'
import { fmt, pct, fmtDate, partName, names, dong, imp, twin } from './logic.mjs'
const ports = {
  CNYTN: 'Yantian',
  KRPUS: 'Busan',
  USSEA: 'Seattle',
  INNSA: 'Nhava Sheva',
  PLGDN: 'Gdańsk',
  PLPOZ: 'Poznań',
  USBOI: 'Boise',
  USPDX: 'Portland',
}
function Join({ pair, blocked = false }) {
  return (
    <svg
      className={'join' + (blocked ? ' disrupted' : '')}
      aria-hidden="true"
      viewBox="0 0 100 200"
      preserveAspectRatio="none"
    >
      <path d={pair ? 'M0 50 C52 50 42 100 100 100 M0 150 C52 150 42 100 100 100' : 'M0 100 H100'} />
    </svg>
  )
}
export function Routes(props) {
  const { data, s, view, select, go, setActor, setStress, choose, demo, events } = props
  const [part, change] = useState(data.suppliers.some((s) => s.parts.some((p) => p.mid === view)) ? view : imp),
    [closed, disrupt] = useState(view === 'outage'),
    [days, period] = useState(14)
  const showMap = view === 'map' || view === 'globe'
  useEffect(() => {
    if (!showMap) props.remember(part)
  }, [part, view])
  if (showMap) return <Network {...props} />
  const materials = [...new Set(data.suppliers.flatMap((s) => s.parts.map((x) => x.mid)))].sort()
  const partners = data.suppliers.filter((s) => s.parts.some((p) => p.mid === part))
  const p = partners[0].parts.find((p) => p.mid === part),
    common = partners.every((s) => s.ports.CNYTN)
  const route = common
    ? 'Yantian'
    : partners.length > 1
      ? 'Separate routes'
      : ports[Object.keys(partners[0].ports)[0]] || Object.keys(partners[0].ports)[0] || 'Not confirmed'
  const exposure = twin(data, common ? 'yantian' : partners[0].id, days).parts.find((x) => x.mid === part)
  const pending = data.cases.find(
    (c) =>
      c.kind === 'schedule' &&
      c.lines[0].mid === part &&
      events.findLast((x) => x.payload.topic === c.id)?.payload.type !== 'resolve',
  )
  const pick = (who, where, tab) => {
    select(who.id)
    setActor('Buyer')
    go(where, tab)
  }
  const pair = partners.length > 1
  const lead = partners[0]
  const issue = closed
    ? exposure?.shortage
      ? fmt(exposure.shortage) + ' parts short'
      : 'Covered by book stock'
    : pair && common
      ? 'Two suppliers. One port.'
      : !pair
        ? 'One listed supplier'
        : partners.some((s) => s.qualification !== 'qualified')
          ? 'Second source needs release'
          : 'Two listed sources'
  return (
    <>
      <Title
        side={
          <div className="buttons">
            <button className="secondary" onClick={() => go('profiles', 'buyer')}>
              <Users size={15} />
              Client team
            </button>
            <button className="secondary" onClick={() => go('home', 'map')}>
              <Globe2 size={16} />
              Map
            </button>
          </div>
        }
        sub="Follow one part from its suppliers to Hamburg."
      >
        Supply network
      </Title>
      <section className="panel flowPanel">
        <div className="between wrap">
          <select
            aria-label="Trace a part"
            className="routeSelect"
            value={part}
            onChange={(e) => {
              change(e.target.value)
              disrupt(false)
            }}
          >
            {materials.map((m) => (
              <option key={m} value={m}>
                {partName(m)}
              </option>
            ))}
          </select>
          <button className={'routeTest ' + (closed ? 'on' : '')} onClick={() => disrupt(!closed)}>
            {closed ? <RotateCcw size={15} /> : <CircleAlert size={16} />}{' '}
            {closed ? 'Restore route' : common ? 'Test port closure' : 'Test ' + names[lead.id] + ' outage'}
          </button>
        </div>
        <div className="flowChart" key={part}>
          <div className="flowNodes">
            {partners.map((x, i) => {
              const px = x.parts.find((r) => r.mid === part)
              return (
                <button
                  className={'node sourceNode ' + (closed && (common || i === 0) ? 'stopped' : '')}
                  key={x.id}
                  onClick={() => pick(x, 'profiles')}
                >
                  <Mark size={39} id={x.id} />
                  <div>
                    <b>{names[x.id]}</b>
                    <small>Supplier · {pct(px.share, 0)} of plan</small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              )
            })}
          </div>
          <Join pair={pair} blocked={closed && common} />
          <div className={'node hubNode ' + (closed && common ? 'stopped' : '')}>
            <div>
              <Anchor size={21} />
            </div>
            <b>{route}</b>
            <small>
              {closed && common
                ? 'No arrivals modeled'
                : pair && common
                  ? 'Shared dependency'
                  : common
                    ? 'Port of origin'
                    : 'Current network'}
            </small>
          </div>
          <Join blocked={closed && (common || !pair)} />
          <button className="node endNode" onClick={() => go('profiles', 'buyer')}>
            <Mark size={42} />
            <div>
              <b>Acme · Client</b>
              <small>{(p.stock / p.daily).toFixed(1)} days of book stock</small>
            </div>
            <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="flowDecision" data-tour="outage">
          <div>
            <div className="eyebrow">
              {closed ? 'Scenario · no arrivals from affected sources' : 'What matters'}
            </div>
            <h2>{issue}</h2>
            <p>
              {closed
                ? fmt(p.stock) + ' in stock · ' + fmt(p.daily) + ' used per day'
                : common && pair
                  ? 'A supplier switch alone cannot bypass Yantian.'
                  : !pair
                    ? 'Check spare capacity before relying on this source.'
                    : 'Check freight, release status and weekly capacity before switching.'}
            </p>
          </div>
          {closed && (
            <div className="seg">
              {[7, 14, 21].map((n) => (
                <button key={n} onClick={() => period(n)} className={days === n ? 'active' : ''}>
                  {n}d
                </button>
              ))}
            </div>
          )}
          <button
            className="primary"
            onClick={() =>
              closed || common
                ? pick(lead, 'desk', 'route')
                : p.annual
                  ? go('paths', part)
                  : pick(lead, 'desk', 'dates')
            }
          >
            {closed || common ? 'Check backup route' : p.annual ? 'Compare paths' : 'Review orders'}{' '}
            <ArrowRight size={16} />
          </button>
        </div>
      </section>
      <div className="between suphead">
        <h3>Who can act</h3>
        {pending && (
          <button className="textbtn" onClick={() => go('inbox', pending.id)}>
            Review moved orders <ArrowRight size={14} />
          </button>
        )}
      </div>
      <div className="contactRail">
        {partners.map((x) => (
          <button className="panel" key={x.id} onClick={() => pick(x, 'profiles', 'contact')}>
            <Mark id={x.id} size={33} />
            <div>
              <b>{x.person}</b>
              <small>{names[x.id]}</small>
            </div>
            <ArrowUpRight size={15} />
          </button>
        ))}
        <button className="panel" onClick={() => go('profiles', 'team')}>
          <Mark size={33} />
          <div>
            <b>Raj Patel</b>
            <small>Acme · Logistics</small>
          </div>
          <ArrowUpRight size={15} />
        </button>
      </div>
    </>
  )
}
