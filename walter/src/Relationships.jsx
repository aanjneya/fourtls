import React, { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clipboard,
  Clock3,
  FileText,
  MessageSquare,
  UserRound,
} from 'lucide-react'
import { Mark, Badge, Modal, Tile, Source } from './UI'
import { feedback } from './answers'
import { download } from './Evidence'
import { pct, fmt, names, partName, fmtDate, dong, imp } from './logic.mjs'

// Challenge-mail elapsed seconds. No correspondence, routes to private mail or addresses are stored.
const replies = {
  'SUP-0010': [163],
  'SUP-0011': [207],
  'SUP-0018': [211],
  'SUP-0019': [154, 233],
  'SUP-0028': [211],
  'SUP-0029': [208],
}
const median = (a) => {
  const b = [...a].sort((x, y) => x - y)
  return b.length ? (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2 : null
}
const duration = (n) => (n == null ? '—' : Math.floor(n / 60) + 'm ' + Math.round(n % 60) + 's')
const people = {
  'Dr. Maren Vogt': [
    'Approves sourcing decisions',
    'One recommendation with assumptions, total cost and volume at risk.',
    'Review proposals',
    'desk',
    'trial',
  ],
  'Felix Brunner': [
    'Checks price changes',
    'Preserve the PO, amendment and original promise. Escalate unclear FX to Finance.',
    'Open Contract Guard',
    'inbox',
    'contract',
  ],
  'Raj Patel': [
    'Gets shipments to the dock',
    'Carrier, booking, sailing, ETA, customs and the final truck slot.',
    'Check a route',
    'desk',
    'route',
  ],
  'Clara Weiss': [
    'Verifies supplier release',
    'A submitted PPAP file alone does not establish approval.',
    'Review approvals',
    'inbox',
    'approval',
  ],
  'Nils Berger': [
    'Maintains the record',
    'Keep the ERP read-only and trace every change back to a source.',
    'Inspect sources',
    'evidence',
    'sources',
  ],
}
export function ClientTeam({ data, go }) {
  const [person, change] = useState('Dr. Maren Vogt')
  const x = data.contacts.find((x) => x.name === person)
  const record = people[person]
  return (
    <section className="panel section">
      <div className="between wrap">
        <h3>Who owns the next step?</h3>
        <Badge tone="neutral">Acme Corporation</Badge>
      </div>
      <div className="teamLayout">
        <div className="teamNames">
          {Object.keys(people).map((p) => (
            <button key={p} className={p === person ? 'highlighted' : ''} onClick={() => change(p)}>
              <span className="initials">
                {p
                  .replace('Dr. ', '')
                  .split(' ')
                  .map((w) => w[0])
                  .join('')}
              </span>
              {p}
            </button>
          ))}
        </div>
        <div className="personDetails fade" key={person}>
          <div>
            <div className="eyebrow">{x?.role}</div>
            <h2>{person}</h2>
          </div>
          <div>
            <h3>{record[0]}</h3>
            <p>{record[1]}</p>
          </div>
          <button className="primary" onClick={() => go(record[3], record[4])}>
            {record[2]} <ArrowRight size={14} />
          </button>
        </div>
      </div>
      <details className="settings">
        <summary>How Acme works</summary>
        <p>
          Purchasing asks for written confirmation. Logistics verifies the route. Receiving matches delivery notes
          and quantity. Quality checks release before Maren reviews exceptions. Based on five simulated stakeholder
          interviews.
        </p>
      </details>
    </section>
  )
}
export function Contact({ s, data, events, write, go, toast }) {
  const [method, update] = useState('Ask about named orders'),
    [result, outcome] = useState('Helpful'),
    [note, edit] = useState(''),
    [draft, setDraft] = useState(null)
  const list = events.map((e) => e.payload).filter((x) => x.supplier === s.id)
  const history = list.filter((x) => x.type === 'strategy')
  const closed = history.filter((h) => ['Accepted', 'Declined'].includes(h.result))
  const difficulty =
    closed.length < 3
      ? 'Unrated'
      : pct(closed.filter((h) => h.result === 'Declined').length / closed.length, 0) + ' declined'
  const cases = data.cases.filter((c) => c.kind === 'receipt' && c.supplier === s.id)
  const assigned = cases.filter((c) => list.findLast((x) => x.topic === c.id)?.cause === 'Supplier')
  const r = s.reliability
  const seconds = median(replies[s.id] || [])
  const pilot = median(Object.values(replies).map((v) => v[0]))
  const opening = feedback[s.id]
  const record = async () => {
    if (
      await write({
        type: 'strategy',
        topic: 'negotiation-memory',
        supplier: s.id,
        actor: 'Buyer',
        method,
        result,
        text: note.trim() || method + ' · ' + result,
      })
    ) {
      edit('')
      toast('Outcome added to this supplier’s profile.')
    }
  }
  const prepare = () =>
    setDraft(
      'Hi ' +
        s.person +
        ', ' +
        (r.rate != null
          ? 'our records show ' + r.on + ' of ' + r.n + ' matched lines received on time and in full. '
          : 'we are still building our delivery history. ') +
        (r.rate >= 0.8 ? 'Thank you for the dependable deliveries. ' : '') +
        'We found ' +
        cases.length +
        ' quantity differences to review. Could you check our figures and let us know which records need correction?',
    )
  return (
    <>
      <div className="two">
        <section className="panel section">
          <div className="eyebrow">Supplier contact</div>
          <h2>{s.person}</h2>
          <p>{opening.ask}</p>
          <small>
            {opening.source} · {s.language?.toUpperCase()} preferred
          </small>
          <div className="factRows">
            <div>
              <span>Median reply · sandbox</span>
              <b>{duration(seconds)}</b>
            </div>
            <div>
              <span>Research replies</span>
              <b>
                {replies[s.id]?.length || 0} / {replies[s.id]?.length || 0}
              </b>
            </div>
            <div>
              <span>Negotiation history</span>
              <b>{difficulty}</b>
            </div>
          </div>
          <small>
            First reply across six simulated suppliers · median {duration(pilot)}. Too little data for a market
            comparison.
          </small>
          <button className="textbtn" onClick={prepare}>
            Draft performance feedback <ArrowRight size={14} />
          </button>
        </section>
        <section className="panel section">
          <div className="eyebrow">Relationship reliability</div>
          <h2>{r.rate == null ? 'Limited history' : pct(r.rate) + ' on time in full'}</h2>
          <div className="factRows">
            <div>
              <span>Matched receipts</span>
              <b>
                {r.on} / {r.n} passed
              </b>
            </div>
            <div>
              <span>Median order to delivery</span>
              <b>{r.cycle} days</b>
            </div>
            <div>
              <span>Quantity differences</span>
              <b>{cases.length}</b>
            </div>
            <div>
              <span>Attributed to supplier</span>
              <b>{assigned.length}</b>
            </div>
          </div>
          <small>
            Each line must arrive by its first recorded promise with the full quantity. The result measures
            delivery outcomes. Responsibility needs evidence.
          </small>
          <button className="textbtn" onClick={() => go('inbox', cases[0]?.id || 'receipt')}>
            Check receipt evidence <ArrowRight size={14} />
          </button>
        </section>
      </div>
      <section className="panel section">
        <div className="between wrap">
          <h3>What worked with {s.person}?</h3>
          <small>{closed.length} commercial outcomes</small>
        </div>
        {s.id === dong && (
          <div className="notice">
            <MessageSquare size={16} />A general question stalled. A question about the revised schedule elicited
            an offer to assess two orders.
          </div>
        )}
        {history
          .slice(-5)
          .reverse()
          .map((x) => (
            <div key={x.created}>
              <div className="between">
                <b>{x.method}</b>
                <Badge>{x.result}</Badge>
              </div>
              <p>{x.text}</p>
            </div>
          ))}
        <div className="buttons wrap">
          <select aria-label="Strategy" value={method} onChange={(e) => update(e.target.value)}>
            {[
              'Ask about named orders',
              'Separate price and capacity',
              'Trade forecast for capacity',
              'Offer multiple packages',
              'Ask for a cost breakdown',
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select aria-label="Outcome" value={result} onChange={(e) => outcome(e.target.value)}>
            {['Helpful', 'Stalled', 'Accepted', 'Declined'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input
            aria-label="Outcome note"
            className="grow"
            placeholder="Evidence or lesson"
            value={note}
            maxLength={250}
            onChange={(e) => edit(e.target.value)}
          />
          <button className="secondary" onClick={record}>
            Save result <Check size={15} />
          </button>
        </div>
        <small>
          Decline rate appears after three recorded commercial outcomes. Email speed and research replies never
          count as concessions.
        </small>
      </section>
      {draft !== null && (
        <Modal close={() => setDraft(null)}>
          <h2>Feedback for {s.person}</h2>
          <textarea
            rows={7}
            aria-label="Feedback draft"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="primary" onClick={() => download('Feedback-' + s.id + '.txt', draft, 'text/plain')}>
            Export draft
          </button>
        </Modal>
      )}
    </>
  )
}
