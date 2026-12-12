import { useEffect, useState } from 'react'
import { fmtDate } from './logic.mjs'
import { openOrder, productApi } from './product-data.mjs'
import { Loading, LoadingRows } from './LoadingState'

export function ProductDrafts({ atlas, part, initial, onChange }) {
  const [supplier, setSupplier] = useState(part.suppliers[0].id)
  const [purpose, setPurpose] = useState('routine_status')
  const [order, setOrder] = useState('')
  const [drafts, setDrafts] = useState(initial)
  const [selected, select] = useState(initial[0]?.id)
  const [edit, setEdit] = useState(null)
  const [buyer, setBuyer] = useState(atlas.buyer || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [replies, setReplies] = useState(null)
  const [replyError, setReplyError] = useState('')
  const draft = drafts.find((row) => row.id === selected)
  const text = edit ?? draft?.body ?? ''
  const modified = draft && text !== draft.body
  const orders = [...new Set(part.orders.filter((row) => row.supplier_id === supplier && openOrder(row)).map((row) => row.number))]
  useEffect(() => {
    if (!selected) return
    const request = new AbortController()
    productApi('inbox?outbox_id=' + selected, { signal: request.signal })
      .then((rows) => { if (!request.signal.aborted) { setReplies(rows); setReplyError('') } })
      .catch((failure) => {
        if (!request.signal.aborted) setReplyError(failure.message)
      })
    return () => request.abort()
  }, [selected, draft?.status])

  function choose(id) {
    select(id)
    setEdit(null)
    setReplies(null)
    setReplyError('')
  }

  async function save(path, body) {
    setBusy(true)
    setError('')
    try {
      const updated = await productApi(path, { body })
      const list = [updated, ...drafts.filter((row) => row.id !== updated.id)].sort((a, b) => b.id - a.id)
      setDrafts(list)
      if (updated.id === selected) setEdit(null)
      else choose(updated.id)
      onChange(list)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const review = (action) => save('chaser/drafts/' + draft.id + '/review', {
    action,
    buyer: buyer.trim(),
    ...(action === 'edit' ? { body: text.trim() } : {}),
  })

  return <>
    <form className="productFact productDraftForm" onSubmit={(event) => {
      event.preventDefault()
      void save('chaser/outreach', {
        supplier_id: supplier, part_id: part.id, category: purpose, draft_only: true,
        ...(order ? { po_number: order } : {}),
      })
    }}>
      <label>Supplier<select value={supplier} onChange={(event) => { setSupplier(event.target.value); setOrder('') }}>
        {part.suppliers.map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}
      </select></label>
      <label>Purpose<select value={purpose} onChange={(event) => setPurpose(event.target.value)}>
        <option value="routine_status">Confirm order status</option>
        <option value="price_pushback">Review price change</option>
        <option value="quote_request">Request a quote</option>
        <option value="commercial_dispute">Clarify agreed terms</option>
      </select></label>
      <label>Purchase order<select value={order} onChange={(event) => setOrder(event.target.value)}>
        <option value="">All orders for this part</option>
        {orders.map((number) => <option value={number} key={number}>{number}</option>)}
      </select></label>
      <button type="submit" className="secondary" disabled={busy}>Prepare backend draft</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {draft && <>
      <label className="productDraftField">Outbox message<select value={selected} disabled={busy} onChange={(event) => choose(Number(event.target.value))}>
        {drafts.map((row) => <option value={row.id} key={row.id}>#{row.id} · {row.subject} · {row.status}</option>)}
      </select></label>
      <p>To {draft.to_email} · {draft.status === 'approved' && !draft.sent_at
        ? atlas.offline ? 'Approved locally' : 'Approved, awaiting dispatch'
        : draft.status}
        {draft.sent_at && ' · ' + fmtDate(draft.sent_at, true)}</p>
      <label className="productDraftField">Message<textarea rows={6} value={text} readOnly={busy || draft.status !== 'draft'}
        maxLength={8000} onChange={(event) => setEdit(event.target.value)} /></label>
      {['draft', 'approved'].includes(draft.status) && <label className="productDraftField">Buyer
        <input value={buyer} maxLength={120} onChange={(event) => setBuyer(event.target.value)} />
      </label>}
      <div className="buttons wrap">
        {draft.status === 'draft' && <>
          <button className="secondary" disabled={busy || !modified || !text.trim() || !buyer.trim()}
            onClick={() => review('edit')}>Save edits</button>
          <button className="primary" disabled={busy || modified || !buyer.trim()}
            onClick={() => review('approve')}>Approve for dispatch</button>
        </>}
        {['draft', 'approved'].includes(draft.status) &&
          <button className="secondary" disabled={busy || !buyer.trim()} onClick={() => review('reject')}>Reject draft</button>}
      </div>
      {replyError && <p role="status">{replyError}</p>}
      <h3>Supplier replies</h3>
      {replies?.length ? replies.map((reply) => <div className="productFact" key={reply.id}>
        <b>{reply.subject} · {fmtDate(reply.received_at, true)}</b><p className="multiline">{reply.body_en || reply.body}</p>
      </div>) : !replyError && (replies ? <p>No linked supplier replies.</p>
        : <Loading label="Loading supplier replies"><LoadingRows count={2} /></Loading>)}
    </>}
  </>
}
