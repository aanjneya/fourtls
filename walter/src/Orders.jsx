import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MessageSquarePlus,
  RefreshCw,
  Send,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import { Badge, Modal, Title } from './UI'
import { productApi } from './product-data.mjs'
import { fmt, fmtDate, fmtTime } from './logic.mjs'

function stageBadge(ord) {
  const stage = typeof ord === 'string' ? ord : ord?.stage
  const threads = typeof ord === 'object' ? ord?.spec?.threads || {} : {}
  const replied = Object.values(threads).filter((t) => (t.reply_count || 0) > 0).length
  switch (stage) {
    case 'processing':
      return { label: 'Processing', tone: 'blue', pulse: true }
    case 'negotiating':
      return replied === 0 && Object.keys(threads).length > 0
        ? { label: 'Awaiting reply', tone: 'amber', pulse: false }
        : { label: 'Negotiating', tone: 'amber', pulse: false }
    case 'awaiting_approval':
      return { label: 'Ready to approve', tone: 'green', pulse: false }
    case 'approved':
      return { label: 'Ordered', tone: 'green', pulse: false }
    case 'failed':
      return { label: 'Failed', tone: 'red', pulse: false }
    case 'cancelled':
      return { label: 'Cancelled', tone: '', pulse: false }
    default:
      return { label: 'Processing', tone: 'blue', pulse: true }
  }
}

function orderTitle(ord) {
  if (!ord) return 'Order'
  const qty = ord.spec?.quantity
  const name = ord.part_name && !ord.part_name.startsWith('CUSTOM-') ? ord.part_name : ''
  if (qty && name) return `${fmt(qty)} × ${name}`
  if (name) return name
  const raw = (ord.prompt || '').trim()
  return raw ? raw.slice(0, 1).toUpperCase() + raw.slice(1, 68) : ord.id
}

function money(val, cur) {
  if (val == null || Number.isNaN(Number(val))) return '—'
  const n = Number(val)
  const digits = Math.abs(n) < 10 ? 2 : Math.abs(n) >= 1000 ? 0 : 2
  return `${cur || 'EUR'} ${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function Orders({ data, go, toast, select, orders = [], setOrders, refreshOrders }) {
  const isOffline = Boolean(data?.offline)
  const [liveStatus, setLiveStatus] = useState(null)
  const [prompt, setPrompt] = useState('')
  const [customEmail, setCustomEmail] = useState('')
  const [showCustomEmail, setShowCustomEmail] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [pendingPopupId, setPendingPopupId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [polling, setPolling] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [error, setError] = useState('')
  const [buyerName, setBuyerName] = useState('Felix Brunner')
  const [pushText, setPushText] = useState('')
  const [showPush, setShowPush] = useState(false)
  const readSent = useRef(new Set())
  const listRef = useRef(null)

  useEffect(() => {
    if (isOffline) return
    productApi('orders/status')
      .then((res) => setLiveStatus(res))
      .catch(() => {})
  }, [isOffline])

  const selectedOrder = useMemo(
    () => (activeId ? orders.find((o) => o.id === activeId) || null : null),
    [orders, activeId],
  )

  // Fast poll while any order is actively processing (drafting & sending RFQs)
  const hasProcessing = orders.some((o) => o.stage === 'processing')
  useEffect(() => {
    if (isOffline || !refreshOrders || !hasProcessing) return
    const timer = setInterval(() => {
      void refreshOrders()
    }, 1000)
    return () => clearInterval(timer)
  }, [isOffline, refreshOrders, hasProcessing])

  // Auto-open the popup as soon as a newly submitted order finishes processing
  useEffect(() => {
    if (!pendingPopupId) return
    const ord = orders.find((o) => o.id === pendingPopupId)
    if (ord && ord.stage !== 'processing') {
      setActiveId(ord.id)
      setPendingPopupId(null)
      if (ord.stage === 'negotiating') {
        toast?.(`RFQ emailed for ${orderTitle(ord)}.`)
      }
    }
  }, [orders, pendingPopupId, toast])

  useEffect(() => {
    if (!selectedOrder || !selectedOrder.unread || isOffline) return
    const key = selectedOrder.id + ':' + selectedOrder.stage + ':' + (selectedOrder.messages?.length || 0)
    if (readSent.current.has(key)) return
    readSent.current.add(key)
    productApi(`orders/${selectedOrder.id}/read`, { body: {} })
      .then((updated) => setOrders?.((prev) => prev.map((o) => (o.id === updated.id ? updated : o))))
      .catch(() => {})
  }, [selectedOrder, isOffline, setOrders])

  function upsertOrder(updated, { openModal = false } = {}) {
    setOrders?.((prev) => {
      const exists = prev.some((o) => o.id === updated.id)
      return exists ? prev.map((o) => (o.id === updated.id ? updated : o)) : [updated, ...prev]
    })
    if (openModal) setActiveId(updated.id)
  }

  async function handleCreate(e) {
    e.preventDefault()
    const text = prompt.trim()
    if (text.length < 3) return
    setBusy(true)
    setError('')
    try {
      const body = { prompt: text }
      if (customEmail.trim()) body.custom_email = customEmail.trim()
      const created = await productApi('orders', { body })
      // Immediately move down to the Orders list showing "Processing", then auto-open popup once sent
      upsertOrder(created, { openModal: created.stage !== 'processing' })
      if (created.stage === 'processing') {
        setPendingPopupId(created.id)
      }
      setPrompt('')
      setCustomEmail('')
      setShowCustomEmail(false)
      setTimeout(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
    } catch (err) {
      setError(err.message)
      if (err.message.toLowerCase().includes("didn't match an indexed acme component")) {
        setShowCustomEmail(true)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handlePoll() {
    setPolling(true)
    setError('')
    try {
      const res = await productApi('orders/poll', { body: {} })
      await refreshOrders?.()
      if (res.matched > 0) {
        toast?.(`Processed ${res.matched} new supplier email${res.matched === 1 ? '' : 's'}.`)
      } else {
        toast?.('Checked inbox — no new supplier replies yet.')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setPolling(false)
    }
  }

  async function handleProceed() {
    if (!selectedOrder) return
    setActionBusy(true)
    setError('')
    try {
      const updated = await productApi(`orders/${selectedOrder.id}/proceed`, { body: {} })
      upsertOrder(updated, { openModal: true })
      toast?.(`Counter-offer emailed to ${updated.selected_supplier_name}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  async function handlePush(e) {
    e.preventDefault()
    if (!selectedOrder || !pushText.trim()) return
    setActionBusy(true)
    setError('')
    try {
      const updated = await productApi(`orders/${selectedOrder.id}/push`, {
        body: { instruction: pushText.trim() },
      })
      upsertOrder(updated, { openModal: true })
      setPushText('')
      setShowPush(false)
      toast?.('Follow-up counter-offer emailed.')
    } catch (err) {
      setError(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleApprove() {
    if (!selectedOrder || !buyerName.trim()) {
      setError('Enter the approving buyer name.')
      return
    }
    setActionBusy(true)
    setError('')
    try {
      const updated = await productApi(`orders/${selectedOrder.id}/approve`, {
        body: { buyer: buyerName.trim() },
      })
      upsertOrder(updated, { openModal: true })
      toast?.(`PO ${updated.po_number} emailed and recorded.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleCancel() {
    if (!selectedOrder) return
    setActionBusy(true)
    setError('')
    try {
      const updated = await productApi(`orders/${selectedOrder.id}/cancel`, { body: {} })
      upsertOrder(updated, { openModal: true })
      toast?.('Order cancelled.')
    } catch (err) {
      setError(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  const notLive = isOffline || (liveStatus && !liveStatus.ready)
  const proposal = selectedOrder?.proposal && Object.keys(selectedOrder.proposal).length ? selectedOrder.proposal : null
  const threads = selectedOrder?.spec?.threads || {}
  const repliedCount = Object.values(threads).filter((t) => (t.reply_count || 0) > 0).length
  const totalThreads = Object.keys(threads).length
  const canProceedNow =
    selectedOrder?.stage === 'negotiating' &&
    selectedOrder?.spec?.phase === 'rfq' &&
    repliedCount > 0 &&
    repliedCount < totalThreads

  return (
    <div className="ordersMinimalPage">
      <Title
        sub="Describe what you need. Walter emails eligible suppliers, negotiates live, and lets you know when a deal is ready."
        side={
          !isOffline && (
            <button className="secondary" disabled={polling} onClick={() => void handlePoll()}>
              <RefreshCw size={15} />
              {polling ? 'Checking inbox…' : 'Check inbox'}
            </button>
          )
        }
      >
        New order
      </Title>

      {notLive && (
        <div className="orderConfigBanner" role="status">
          <TriangleAlert size={16} />
          <div>
            <b>Live email &amp; agent execution not configured yet</b>
            <small>
              {isOffline
                ? 'Running in offline snapshot mode (?mock=1). Start Walter with a configured .env to send live supplier emails.'
                : `Add to .env and restart Walter: ${liveStatus.missing.join(', ')}`}
            </small>
          </div>
        </div>
      )}

      {error && (
        <div className="orderErrorBanner" role="alert">
          <TriangleAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Simple New Order Box */}
      <form className="panel orderSimpleBox" onSubmit={(e) => void handleCreate(e)}>
        <textarea
          className="orderPromptInput"
          rows={3}
          placeholder="What do you want to order? e.g. 50,000 impellers by Feb 20 under CNY 6.00"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              void handleCreate(e)
            }
          }}
        />

        {showCustomEmail && (
          <div className="customEmailRow">
            <input
              type="email"
              placeholder="Optional: real supplier email to send RFQ to"
              value={customEmail}
              onChange={(e) => setCustomEmail(e.target.value)}
            />
            {liveStatus?.catalog_parts?.length > 0 && (
              <small className="muted">
                Acme parts: {liveStatus.catalog_parts.map((p) => `${p.name} (${p.id})`).join(' · ')}
              </small>
            )}
          </div>
        )}

        <div className="between wrap">
          <small className="muted">
            {liveStatus?.ready
              ? `Live mode · Sending from ${liveStatus.mail_address} (${liveStatus.llm_provider})`
              : 'Sends real RFQs to Acme suppliers and negotiates via email'}
          </small>
          <button
            type="submit"
            className="primary"
            disabled={busy || !prompt.trim() || Boolean(notLive)}
          >
            <Send size={15} />
            {busy ? 'Starting…' : 'Send order'}
          </button>
        </div>
      </form>

      {/* Clean List of Past & Active Orders */}
      <section className="ordersListSection" ref={listRef}>
        <div className="between">
          <h3>
            Orders <span className="muted">{orders.length}</span>
          </h3>
        </div>

        {!orders.length ? (
          <div className="panel orderEmptyRow">
            <p className="muted">No orders yet. Describe what you need above to start.</p>
          </div>
        ) : (
          <div className="ordersSimpleList">
            {orders.map((ord) => {
              const badge = stageBadge(ord)
              const prop = ord.proposal && Object.keys(ord.proposal).length ? ord.proposal : null
              const suppliersLabel = ord.selected_supplier_name
                ? ord.selected_supplier_name
                : (ord.candidates || []).map((c) => c.name).join(', ')
              return (
                <button
                  key={ord.id}
                  type="button"
                  className={'panel orderListRow' + (ord.stage === 'processing' ? ' isProcessing' : '')}
                  onClick={() => {
                    setShowPush(false)
                    setActiveId(ord.id)
                  }}
                >
                  <div className="orderRowMain">
                    <div className="orderRowTop">
                      {badge.pulse ? (
                        <span className="pulseDot" aria-label="Processing" />
                      ) : (
                        ord.unread && <i className="unreadDot" aria-label="Unread update" />
                      )}
                      <b>{orderTitle(ord)}</b>
                      {ord.po_number && <span className="mono muted">PO {ord.po_number}</span>}
                    </div>
                    <small>
                      {suppliersLabel ? `${suppliersLabel} · ` : ''}
                      {ord.status_message}
                    </small>
                  </div>
                  <div className="orderRowRight">
                    {prop && (
                      <strong className="mono">
                        {money(prop.negotiated_unit_price, prop.currency)}
                      </strong>
                    )}
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    <ArrowRight size={15} className="muted" />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Focused Order Detail Popup */}
      {selectedOrder && (
        <Modal close={() => setActiveId(null)} wide>
          <div className="orderDetailModal">
            <div className="between wrap">
              <div>
                <div className="eyebrow">
                  {selectedOrder.po_number ? `PO ${selectedOrder.po_number}` : selectedOrder.part_id} ·{' '}
                  {selectedOrder.id}
                </div>
                <h2>{orderTitle(selectedOrder)}</h2>
                <p className="orderPromptQuote">&ldquo;{selectedOrder.prompt}&rdquo;</p>
              </div>
              <Badge tone={stageBadge(selectedOrder).tone}>
                {stageBadge(selectedOrder).label}
              </Badge>
            </div>

            <div className={'orderLiveStatus between wrap' + (selectedOrder.stage === 'failed' ? ' failedStatus' : '')}>
              <div className="statusTextRow">
                {selectedOrder.stage === 'processing' && <span className="pulseDot" aria-hidden="true" />}
                <span>{selectedOrder.status_message}</span>
              </div>
              <div className="buttons">
                {['negotiating', 'awaiting_approval', 'approved'].includes(selectedOrder.stage) && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={polling}
                    onClick={() => void handlePoll()}
                  >
                    <RefreshCw size={14} />
                    {polling ? 'Checking…' : 'Check inbox'}
                  </button>
                )}
                {canProceedNow && (
                  <button
                    type="button"
                    className="primary"
                    disabled={actionBusy}
                    onClick={() => void handleProceed()}
                  >
                    Proceed with {repliedCount} quote{repliedCount === 1 ? '' : 's'} now
                  </button>
                )}
              </div>
            </div>

            {/* ECN / Spec tags */}
            {selectedOrder.spec?.policy_checks?.length > 0 && (
              <div className="policyCheckList">
                {selectedOrder.spec.policy_checks.map((chk, idx) => (
                  <div key={idx} className={'policyCheckItem ' + chk.severity}>
                    <span className="mono">{chk.code}</span>
                    <div>
                      <b>{chk.label}</b>
                      <small>{chk.detail}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Suppliers Contacted */}
            {selectedOrder.candidates?.length > 0 && (
              <div className="orderSuppliersStrip">
                {selectedOrder.candidates.map((cand) => {
                  const t = threads[cand.supplier_id]
                  const replied = (t?.reply_count || 0) > 0
                  return (
                    <div
                      key={cand.supplier_id}
                      className={'supplierMiniCard' + (cand.selected ? ' selected' : '')}
                    >
                      <div className="between">
                        <b>{cand.name}</b>
                        {selectedOrder.stage === 'processing' ? (
                          <Badge tone="blue">Emailing…</Badge>
                        ) : cand.selected ? (
                          <Badge tone="green">Selected</Badge>
                        ) : replied ? (
                          <Badge tone="blue">Replied</Badge>
                        ) : (
                          <Badge>Awaiting reply</Badge>
                        )}
                      </div>
                      <small className="mono">{cand.contact_email}</small>
                      {t?.offer && (
                        <small>
                          Quoted <b>{money(t.offer.unit_price, t.offer.currency)}/unit</b> · {t.offer.lead_days}d
                        </small>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Approved PO Banner */}
            {selectedOrder.stage === 'approved' && proposal && (
              <div className="panel orderApprovedBanner">
                <div className="between wrap">
                  <div>
                    <div className="eyebrow">Order placed</div>
                    <h3>
                      PO {selectedOrder.po_number} emailed to {proposal.supplier_name}
                    </h3>
                    <small>
                      Approved by {selectedOrder.buyer} · {fmt(proposal.quantity)} units at{' '}
                      {money(proposal.negotiated_unit_price, proposal.currency)}/unit · delivery{' '}
                      {fmtDate(proposal.promised_date, true)}
                    </small>
                  </div>
                  {!selectedOrder.is_custom_item && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => {
                        setActiveId(null)
                        if (proposal.supplier_id) select?.(proposal.supplier_id)
                        go('home', 'map')
                      }}
                    >
                      View on Supply network <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Deal Ready for Buyer Approval */}
            {proposal && selectedOrder.stage === 'awaiting_approval' && (
              <div className="panel signoffCard">
                <div className="between wrap">
                  <div>
                    <div className="eyebrow">Ready for approval</div>
                    <h3>
                      {proposal.supplier_name} · {money(proposal.negotiated_unit_price, proposal.currency)}/unit
                    </h3>
                    <small>
                      Total {money(proposal.total_cost, proposal.currency)} (≈ €{fmt(Math.round(proposal.total_cost_eur))}) ·{' '}
                      {proposal.lead_days}d delivery ({fmtDate(proposal.promised_date, true)}) · {proposal.policy_basis}
                    </small>
                  </div>
                  {proposal.savings_pct > 0 && (
                    <Badge tone="green">Saved {proposal.savings_pct}%</Badge>
                  )}
                </div>

                <div className="signoffActions">
                  <label className="buyerInputWrap">
                    <small>Approving buyer</small>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Felix Brunner"
                    />
                  </label>
                  <div className="buttons wrap">
                    <button
                      type="button"
                      className="primary"
                      disabled={actionBusy}
                      onClick={() => void handleApprove()}
                    >
                      <CheckCircle2 size={15} />
                      {actionBusy ? 'Sending PO…' : 'Approve & send PO'}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={actionBusy}
                      onClick={() => setShowPush((v) => !v)}
                    >
                      <MessageSquarePlus size={15} />
                      Push harder
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={actionBusy}
                      onClick={() => void handleCancel()}
                    >
                      <XCircle size={15} />
                      Cancel
                    </button>
                  </div>
                </div>

                {showPush && (
                  <form className="pushForm" onSubmit={(e) => void handlePush(e)}>
                    <input
                      type="text"
                      placeholder="e.g. Push for 3% lower price or 7 days faster…"
                      value={pushText}
                      onChange={(e) => setPushText(e.target.value)}
                    />
                    <button type="submit" className="primary" disabled={actionBusy || !pushText.trim()}>
                      <Send size={14} />
                      Send counter
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Email Conversation */}
            <div className="orderEmailThread">
              <div className="between">
                <span className="eyebrow">
                  <Mail size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
                  Email conversation ({selectedOrder.messages?.length || 0})
                </span>
                {['processing', 'negotiating'].includes(selectedOrder.stage) && (
                  <button
                    type="button"
                    className="textbtn"
                    disabled={actionBusy}
                    onClick={() => void handleCancel()}
                  >
                    Cancel order
                  </button>
                )}
              </div>
              {selectedOrder.stage === 'processing' && !(selectedOrder.messages?.length) ? (
                <p className="muted small">Drafting and sending RFQ emails now…</p>
              ) : (
                <div className="negotiationFeed">
                  {(selectedOrder.messages || []).map((turn) => (
                    <div
                      key={turn.id}
                      className={'turnBubble ' + (turn.sender === 'walter' ? 'fromWalter' : 'fromSupplier')}
                    >
                      <div className="between wrap">
                        <b>{turn.actor_name}</b>
                        <div className="turnNumbers">
                          {turn.proposed_price != null && (
                            <span className="mono pricePill">
                              {money(turn.proposed_price, turn.currency)}/unit
                            </span>
                          )}
                          {turn.proposed_lead_days != null && (
                            <span className="mono leadPill">{turn.proposed_lead_days}d</span>
                          )}
                          <small className="mono">{fmtTime(turn.created_at)}</small>
                        </div>
                      </div>
                      <p className="multiline">{turn.text}</p>
                      {turn.citations?.length > 0 && (
                        <small className="mono muted">{turn.citations.join(' · ')}</small>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
