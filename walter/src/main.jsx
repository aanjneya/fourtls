import React, { useState, useEffect, useRef, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Volume2,
  VolumeX,
  Activity,
  Home,
  Globe2,
  ContactRound,
  Handshake,
  Boxes,
  BriefcaseBusiness,
  ShieldCheck,
  ArrowRight,
  ChevronsRight,
  BarChart3,
  FlaskConical,
  PanelsTopLeft,
  GalleryHorizontalEnd,
  BookOpen,
  Layers3,
  Waypoints,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Square,
  ArrowUpRight,
  RotateCcw,
  FileText,
  X,
  Database,
  Check,
  Factory,
  MessagesSquare,
  Network as NetworkIcon,
  Sparkles,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import { Modal, Network, Sign, Revisions } from './UI'
import acmeLogo from './branding/acme.png'
import { Profiles } from './Profiles'
import { Suppliers } from './Suppliers'
import World from './World'
import { LoadError, WorkspaceLoading } from './LoadingState'
import { Desk } from './Desk'
import { Lab } from './Lab'
import { Sourcing } from './Sourcing'
import { Operator } from './Operator'
import { Routes } from './Routes'
import { Assembly } from './Assembly'
import { Agents } from './AgentActivity'
import { ImportTour, TourSpotlight } from './ImportTour'
import { Inbox } from './Inbox'
import { Bargain } from './Bargain'
import { Orders } from './Orders'
import { productApi } from './product-data.mjs'
import recording from './recording.json'
import { position } from './bargaining.mjs'
import { replayLog } from './replay.mjs'
const narration = Object.entries(
  import.meta.glob('./audio/*.mp3', { eager: true, query: '?url', import: 'default' }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url)
const trialOption = position(recording, { simulate: true }).offers.find((o) => o.rate === 95)
import Evidence, { FileModal } from './Evidence'
import { fmt, pct, fmtDate, dong, imp, seal, verify, packet, twin, contest, short } from './logic.mjs'
import './style.css'

const menu = [
  ['assembly', 'Product', Boxes, 'assembly'],
  ['home', 'Supplier Risks', Globe2, 'map'],
  ['orders', 'New Order', Sparkles, 'new'],
  ['client', 'Clients', BriefcaseBusiness, 'buyer'],
  ['profiles', 'Supplier Profiles', ContactRound, 'profile'],
  ['desk', 'Shared desk', MessagesSquare, 'dates'],
  ['negotiation', 'Negotiation', Handshake, 'evidence'],
  ['paths', 'Supplier recommendations', ArrowLeftRight, 'paths'],
  ['agents', 'Agents', Activity, 'agents'],
  ['lab', 'Award lab', ArrowLeftRight, 'lab'],
  ['evidence', 'Evidence', Layers3, 'sources'],
]
const initial = window.__WALTER__ || (location.search.includes('mock=1') ? recording : null)
const offline = Boolean(initial) || location.protocol === 'file:'
async function get(path, opt) {
  const response = await fetch(path, { cache: 'no-store', ...opt })
  if (!response.ok) throw Error(response.status)
  return response.json()
}
function startDemo(data) {
  const s = data.suppliers.find((x) => x.id === dong)
  const c = contest(data, dong, imp, trialOption)
  const rev = s.revisions.filter((x) => x.mid === imp)
  const risk = twin(data, 'yantian', 14).parts.find((p) => p.mid === imp)
  return [
    [
      'assembly',
      'assembly',
      'pump',
      'One workspace for both sides',
      `Acme buys from ${data.suppliers.length} suppliers. Walter connects their orders, deliveries and the promises they depend on.`,
    ],
    [
      'assembly',
      'assembly',
      'focusPart',
      'Delivery dates moved',
      `Dongguan revised ${s.revisions.length} open lines. ${fmt(rev.reduce((n, r) => n + r.qty, 0))} impellers are due later. A changed date is not a missed receipt.`,
    ],
    [
      'desk',
      'dates',
      'joint',
      'Keep the original promise',
      'Felix wants the first promise preserved. Both sides see the request, first recorded promise and revised date. Either can challenge the record.',
    ],
    [
      'home',
      'outage',
      'outage',
      'Two suppliers. One vulnerable port.',
      `Both impeller sources use Yantian. With no arrivals for 14 production days, the modeled gap reaches ${fmt(risk?.shortage || 0)} impellers.`,
    ],
    [
      'profiles',
      'buyer',
      'buyer',
      'The buyer has a record, too',
      'Suppliers need dependable plans. Walter shows how much notice Acme gives, split receipts and gaps that need a review.',
    ],
    [
      'ops',
      'work',
      'work',
      'The work behind the decision',
      'Walter prepared five follow-ups. An estimated 34 minutes of preparation and CNY 87,945 in proposed increases are up for review.',
    ],
    [
      'negotiation',
      'evidence',
      'priority',
      'Ask for something the supplier can do',
      'Dongguan can check two priority lines. Walter prepares both order numbers, the quantities and the question for production planning.',
    ],
    [
      'inbox',
      data.cases.find((x) => x.kind === 'schedule' && x.lines[0].mid === imp).id,
      'handover',
      'Acme approves. Chen replies.',
      'Simulated exchange · The reply stays with both orders. Earlier delivery still needs written confirmation.',
    ],
    [
      'paths',
      'paths',
      'paths',
      'Price the switch first',
      'Move 10 percentage points to ProRotor. The modeled price gap is CNY 89,352 before setup costs. Both sources still use Yantian.',
    ],
    [
      'negotiation',
      'evidence',
      'batna',
      'Can Acme really walk away?',
      'ProRotor has a better order price, but spare capacity is unverified. Walter keeps the existing orders in place.',
    ],
    [
      'negotiation',
      'model',
      'options',
      'Give the supplier a choice',
      'Assume spare capacity. Three packages cost Acme about the same. Dongguan can choose a realistic promise, ask for a better forecast or counter.',
    ],
    [
      'lab',
      'lab',
      'offer',
      'Test the middle offer',
      `At CNY ${c.price.toFixed(2)} and 19 of 20 on time, Acme’s modeled advantage is CNY ${fmt(c.saving)} across ${fmt(c.quantity)} units. The fallback is hypothetical.`,
    ],
    [
      'lab',
      'lab',
      'target',
      'See it from Dongguan’s side',
      `The same proposal could earn ${c.p.currency} ${short(c.revenue)} in extra orders. The supplier can challenge the evidence or offer a different balance.`,
    ],
    [
      'desk',
      'trial',
      'joint',
      'Give both sides a job',
      'Acme offers a rolling forecast and a two-day response. The supplier must prove performance across 20 lines over at least eight weeks.',
    ],
    [
      'evidence',
      'events',
      'log',
      'A proposal you can verify',
      'Walter prepares the review packet and links it to the source snapshot. The buyer keeps approval. Real receipts will decide whether the target was met.',
    ],
    [
      'home',
      'network',
      'close',
      'One record for every promise',
      'Manufacturers pay per plant. Suppliers join free and can earn more work by proving what they deliver.',
    ],
  ]
}
const noop = () => {}

function WalterIntro({ data, selected, landing = false, onOpenWorkspace }) {
  return (
    <div className="ending" data-tour={landing ? undefined : 'close'}>
      <div className="endingGlobe" aria-hidden="true" inert>
        <World data={data} selected={selected} onSelect={noop} stress="normal"
          setStress={noop} big={false} setBig={noop} hero={landing} />
      </div>
      <div className="closing">
        <span className="brand"><Sign />Walter</span>
        {landing ? <h1>AI for supply chain<br />management</h1>
          : <h1>Make a promise.<br />Earn the next order.</h1>}
        {!landing && <p>One shared record for manufacturers and suppliers.</p>}
        {!landing && <div className="buttons wrap">
          <span>Subscription per plant</span>
          <span>Free for suppliers</span>
        </div>}
        {landing && <a className="landingEnter" href="#assembly" onClick={onOpenWorkspace}>Open workspace <ArrowRight size={18} /></a>}
      </div>
    </div>
  )
}

function Shell({ promptTour = false }) {
  const firstRoute = menu.find(([key]) => key === location.hash.slice(1).split('/')[0]) || menu[0]
  const [raw, update] = useState(initial),
    [err, setErr] = useState(''),
    [page, move] = useState(firstRoute[0]),
    [view, setView] = useState(location.hash.split('?')[0].split('/')[1] || firstRoute[3])
  const [selected, select] = useState(
      () => new URLSearchParams(location.hash.split('?')[1] || '').get('partner') || dong,
    ),
    [stress, setStress] = useState('normal'),
    [days, setDays] = useState(14),
    [big, setBig] = useState(false)
  const [mid, setMid] = useState(() => new URLSearchParams(location.hash.split('?')[1] || '').get('part') || imp),
    [choice, setChoice] = useState({}),
    [actor, setActor] = useState('Buyer')
  const [popup, drawer] = useState(null),
    [file, setFile] = useState(null),
    [feedback, notify] = useState('')
  const [events, setEvents] = useState([]),
    [sample, setSample] = useState([])
  const [orders, setOrders] = useState([])
  const orderStages = useRef(new Map())
  const pageRef = useRef(page)
  pageRef.current = page
  const [step, setStep] = useState(-1),
    [paused, setPaused] = useState(false),
    [revision, setRev] = useState(0)
  const demo = step >= 0,
    toastTimer = useRef(),
    guard = useRef(false),
    active = useRef(false)
  const focusPart = useRef(imp)
  const remember = (part, tab = part) => {
    if (active.current || !part) return
    focusPart.current = part
    if (location.hash !== '#' + page + '/' + tab) history.replaceState(null, '', '#' + page + '/' + tab)
  }
  const source = demo ? recording : raw
  const data = useMemo(() => (source ? { ...source, showSource: setFile, offline } : null), [source])
  const s = source?.suppliers.find((x) => x.id === selected) || source?.suppliers[0]
  const tour = useMemo(() => startDemo(recording), [])
  const narrationPlayer = useRef(null),
    [muted, setMuted] = useState(false)
  const remaining = useRef(7800)
  useEffect(() => {
    const audio = narrationPlayer.current
    if (!audio) return
    if (step < 0) {
      audio.pause()
      return
    }
    audio.src = narration[step]
    audio.currentTime = 0
    remaining.current = 7800
    return () => audio.pause()
  }, [step])
  useEffect(() => {
    const audio = narrationPlayer.current
    if (!audio || step < 0) return
    audio.muted = muted
    if (paused) {
      audio.pause()
      return
    }
    if (!audio.ended)
      audio.play().catch((e) => {
        if (e.name === 'NotAllowedError') setMuted(true)
      })
  }, [paused, step, muted])
  useEffect(() => {
    if (!s || demo || !['profiles', 'lab', 'desk'].includes(page)) return
    history.replaceState(
      null,
      '',
      '#' + page + '/' + view + '?partner=' + s.id + (page === 'lab' ? '&part=' + mid : ''),
    )
  }, [s?.id, page, view, mid, demo])
  const toast = (msg) => {
    clearTimeout(toastTimer.current)
    notify(msg)
    toastTimer.current = setTimeout(() => notify(''), 3400)
  }
  const go = (dest, tab, keep = false) => {
    if (dest === 'inbox' && !keep) {
      dest = 'assembly'
      tab = focusPart.current
    }
    if (!keep && !tab && ['assembly', 'home', 'ops', 'paths'].includes(dest)) tab = focusPart.current
    if (!keep && !tab && dest === 'inbox') tab = data?.cases.find((c) => c.lines[0].mid === focusPart.current)?.id
    if (dest === 'profiles' && ['buyer', 'team'].includes(tab)) dest = 'client'
    move(dest)
    setView(tab || menu.find((m) => m[0] === dest)?.[3] || 'work')
    setBig(false)
    drawer(null)
    setFile(null)
    if (!keep) {
      history.replaceState(null, '', '#' + dest + (tab ? '/' + tab : ''))
      window.scrollTo({ top: 0, behavior: 'instant' })
      if (dest === 'home') setStress('normal')
    }
  }
  function choose(id, m) {
    select(id)
    setMid(m)
    setChoice({})
    go('lab')
  }
  async function reload(show = false) {
    try {
      if (offline) {
        setEvents(JSON.parse(localStorage.getItem('walter-demo-log') || '[]'))
        return
      }
      const [state, log] = await Promise.all([get('/api/state'), get('/api/events')])
      if (active.current) return
      update((curr) => {
        if (curr && curr.id !== state.id) {
          setChoice({})
          toast('New portal snapshot loaded. Recheck assumptions.')
        }
        return state
      })
      setEvents(log)
      setErr('')
      if (show) toast('Loaded snapshot ' + state.id + ' from local history.')
    } catch {
      setErr('Local history unavailable. Reconnect to Walter and try again.')
    }
  }
  async function write(entry) {
    if (guard.current) return false
    guard.current = true
    try {
      const ledger = demo ? sample : events
      if (!(await verify(ledger))) throw Error('Integrity check failed')
      const signed = await seal(ledger, {
        ...entry,
        created: new Date().toISOString(),
        snapshot: data.id,
        manifest: data.root,
      })
      if (demo) setSample([...ledger, signed])
      else if (offline) {
        localStorage.setItem('walter-demo-log', JSON.stringify([...ledger, signed]))
        setEvents([...ledger, signed])
      } else
        setEvents(
          await get('/api/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(signed),
          }),
        )
      toast('Recorded in the local workspace. No email sent.')
      return true
    } catch {
      toast('Could not save. Refresh the history and retry.')
      reload()
      return false
    } finally {
      guard.current = false
    }
  }
  useEffect(() => {
    reload()
    const timer = setInterval(() => {
      if (!active.current && !offline) reload()
    }, 60000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (offline) return
    const id = setInterval(() => {
      if (!active.current && document.visibilityState === 'visible' && !guard.current)
        get('/api/events')
          .then((a) => setEvents((e) => (e.length === a.length ? e : a)))
          .catch(() => {})
    }, 2500)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (raw && location.search.includes('demo=1') && !active.current && revision === 0) {
      setRev(1)
      play(0)
    }
  }, [raw])
  useEffect(() => {
    if (offline || !location.search.includes('preview=1')) return
    let version
    const timer = setInterval(async () => {
      try {
        const r = await fetch('/api/version', { cache: 'no-store' })
        if (!r.ok) return
        const v = await r.text()
        if (
          version &&
          v !== version &&
          !active.current &&
          !document.querySelector('dialog,textarea:focus,input:focus') &&
          !guard.current
        ) {
          if (['assembly', 'home', 'client', 'profiles'].includes(page) && !document.querySelector('textarea'))
            location.reload()
          else toast('New build ready. Reload to see changes.')
        } else if (!version) version = v
      } catch {}
    }, 5200)
    return () => clearInterval(timer)
  }, [page])
  function stop() {
    active.current = false
    focusPart.current = imp
    setStep(-1)
    setPaused(false)
    setActor('Buyer')
    setSample([])
    setChoice({})
    setStress('normal')
    select(dong)
    setMid(imp)
    go('assembly')
  }
  function play(index) {
    if (index >= tour.length) {
      stop()
      return
    }
    active.current = true
    setStep(Math.max(index, 0))
    setPaused(false)
    setBig(false)
    setStress('normal')
    setDays(14)
    setActor('Buyer')
    select(dong)
    setMid(imp)
    setChoice({})
    setSample([])
  }
  function follow(direction) {
    play(Math.max(0, step + direction))
  }
  useEffect(() => {
    if (!demo || !raw) return
    const [key, tab, target] = tour[step]
    let mounted = true
    go(key, tab, true)
    select(dong)
    setMid(imp)
    setDays(14)
    setActor(target === 'target' || tab === 'trial' ? 'Supplier' : 'Buyer')
    setStress(step === 3 ? 'yantian' : 'normal')
    setChoice(key === 'lab' || tab === 'trial' || target === 'log' ? trialOption : {})
    const focus = setTimeout(() => {
      const item = document.querySelector('[data-tour="' + target + '"]')
      if (!item) return
      if (target === 'close') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      const nav = document.querySelector('.menu .current')
      if (nav?.parentElement.scrollWidth > nav?.parentElement.clientWidth)
        nav.parentElement.scrollTo({ left: nav.offsetLeft - 30, behavior: 'smooth' })
      const r = item.getBoundingClientRect()
      const space = window.innerHeight - (document.querySelector('.tour')?.offsetHeight || 115) - 40
      const top = window.scrollY + r.top - Math.max(18, (space - r.height) / 2)
      const need = r.bottom > space || r.top < 8 || (Math.abs(top - window.scrollY) > 150 && window.scrollY > 30)
      window.scrollTo({ top: need ? Math.max(0, top) : window.scrollY, behavior: 'smooth' })
      item.classList.add('spot')
    }, 160)
    return () => {
      mounted = false
      clearTimeout(focus)
      document.querySelectorAll('.spot').forEach((e) => e.classList.remove('spot'))
    }
  }, [step, raw])
  // Cue the same handoffs a user would make, with an isolated, seekable journal.
  useEffect(() => {
    if (!demo || paused) return
    const [, tab, target] = tour[step]
    const frames =
      target === 'work'
        ? [
            [0, 0],
            [2800, 1],
          ]
        : target === 'priority'
          ? [[0, 1]]
          : target === 'handover'
            ? [
                [0, 1],
                [1650, 2],
                [4000, 3],
              ]
            : tab === 'trial' || target === 'log'
              ? [[0, 4]]
              : []
    if (!frames.length) return
    const timers = []
    let active = true
    const elapsed = 7800 - remaining.current
    replayLog(recording, trialOption, new Date().toISOString()).then((log) => {
      if (!active) return
      for (const [offset, n] of frames) {
        const update = () => {
          setSample(log.slice(0, n))
          if (target === 'handover') setActor(n === 2 ? 'Supplier' : 'Buyer')
        }
        if (offset <= elapsed) update()
        else timers.push(setTimeout(update, offset - elapsed))
      }
    })
    return () => {
      active = false
      timers.forEach(clearTimeout)
    }
  }, [step, paused])
  useEffect(() => {
    if (!demo || paused) return
    const start = performance.now()
    const tm = setTimeout(() => {
      if (step === tour.length - 1) setPaused(true)
      else follow(1)
    }, remaining.current)
    return () => {
      clearTimeout(tm)
      remaining.current = Math.max(0, remaining.current - performance.now() + start)
    }
  }, [step, paused])
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') {
        if (popup || file) {
          drawer(null)
          setFile(null)
        } else if (big) setBig(false)
        else if (demo) stop()
      }
      if (!demo || ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.key === 'ArrowRight') follow(1)
      if (e.key === 'ArrowLeft') follow(-1)
      if (e.key === ' ') {
        e.preventDefault()
        setPaused((x) => !x)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function refreshOrders() {
    if (offline || demo) return
    try {
      const list = await productApi('orders')
      const prev = orderStages.current
      if (prev.size > 0) {
        for (const ord of list) {
          const oldStage = prev.get(ord.id)
          if (oldStage && oldStage !== ord.stage && pageRef.current !== 'orders') {
            if (ord.stage === 'negotiating') {
              toast(`Walter is negotiating with ${ord.selected_supplier_name || 'supplier'} (${ord.part_id}).`)
            } else if (ord.stage === 'awaiting_approval') {
              toast(`Deal ready for sign-off: ${ord.selected_supplier_name} (${ord.part_name || ord.part_id}).`)
            }
          }
        }
      }
      orderStages.current = new Map(list.map((o) => [o.id, o.stage]))
      setOrders(list)
    } catch {
      // ignore background poll errors when backend is starting
    }
  }
  const hasActiveOrders = orders.some((o) => ['processing', 'spec', 'selecting', 'negotiating'].includes(o.stage))
  const unreadOrdersCount = orders.filter((o) => o.unread || o.stage === 'awaiting_approval').length
  useEffect(() => {
    if (offline || demo) return
    void refreshOrders()
    const timer = setInterval(() => {
      if (!document.hidden) void refreshOrders()
    }, hasActiveOrders ? 2500 : 12000)
    return () => clearInterval(timer)
  }, [offline, demo, hasActiveOrders])
  const [resetAvailable, setResetAvailable] = useState(false)
  const [importDemo, setImportDemo] = useState(false)
  const [tourStep, setTourStep] = useState('')
  const [welcomeDismissed, setWelcomeDismissed] = useState(false)
  const [tourRun, setTourRun] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [resetError, setResetError] = useState('')
  const [resetVersion, setResetVersion] = useState(0)
  const onProductImport = (atlas) => {
    setImportDemo(Boolean(atlas.ecp48_demo_reset))
    setResetAvailable(Boolean(atlas.ecp48_demo_reset && atlas.products.some((product) => product.id === 'FG-ECP-48')))
  }
  useEffect(() => {
    if (offline || demo) return
    const request = new AbortController()
    productApi('atlas', { signal: request.signal }).then(onProductImport).catch(() => {})
    return () => request.abort()
  }, [offline, demo])
  const resetEcp48 = async () => {
    setResetBusy(true)
    setResetError('')
    try {
      onProductImport(await productApi('atlas/demo/reset-ecp48', { body: {} }))
      setResetVersion((version) => version + 1)
      setResetOpen(false)
      setTourStep((step) => step === 'reset' ? 'import' : step)
      go('assembly')
      toast('ECP-48 demo reset. Import the four demo files to run it again.')
    } catch (failure) {
      setResetError(failure.message)
    } finally {
      setResetBusy(false)
    }
  }
  useEffect(() => {
    if (tourStep === 'agents' && page === 'agents') setTourStep('watch')
    if (tourStep === 'watchReturn' && page === 'assembly') setTourStep('findings')
  }, [tourStep, page])
  const startImportTour = () => {
    setWelcomeDismissed(true)
    setTourRun('')
    setTourStep(resetAvailable ? 'reset' : 'import')
    go('assembly', 'overview')
  }
  const finishImportTour = () => { setTourStep(''); setTourRun('') }
  const showTourWelcome = promptTour && importDemo && !demo && !welcomeDismissed && !tourStep
  const spotlight = showTourWelcome ? 'welcome' : tourStep === 'reset' && resetOpen ? 'resetConfirm' : tourStep
  const context = {
    onProductImport,
    tourStep,
    setTourStep,
    onTourImportOpen: (open) => {
      setTourStep((step) => {
        if (open && step === 'import') return 'downloads'
        if (!open && ['downloads', 'files', 'upload'].includes(step)) return 'import'
        return step
      })
    },
    onTourImportComplete: (result) => {
      if (['downloads', 'files', 'upload'].includes(tourStep)) {
        setTourRun(result.run_id || '')
        setTourStep(result.run_id ? 'agents' : 'import')
      }
    },
    remember,
    focusTarget: tour[step]?.[2],
    data,
    s,
    view,
    select,
    go,
    choose,
    drawer,
    toast,
    mid,
    choice,
    setChoice,
    actor,
    setActor,
    stress,
    setStress,
    days,
    setDays,
    big,
    setBig,
    events: demo ? sample : events,
    write,
    demo,
    reload,
    orders,
    setOrders,
    refreshOrders,
  }
  const View = {
    paths: Sourcing,
    ops: Operator,
    assembly: Assembly,
    agents: Agents,
    orders: Orders,
    inbox: Inbox,
    home: demo ? Routes : Suppliers,
    profiles: demo ? Profiles : Suppliers,
    client: Profiles,
    desk: Desk,
    negotiation: Bargain,
    lab: Lab,
    evidence: Evidence,
  }[page]
  return (
    <div className={demo ? 'demo' : ''}>
      <audio ref={narrationPlayer} preload="auto" hidden />
      <header>
        <div className="shell header">
          {demo
            ? <button className="brand" onClick={stop} aria-label="Walter home"><Sign />Walter</button>
            : <a className="brand" href="#landing" aria-label="Walter home"><Sign />Walter</a>}
          <div className="customerBrand"><img src={acmeLogo} alt="ACME" /></div>
          <nav className="menu" aria-label="Navigation">
            {menu
              .filter(([key]) => ['assembly', 'home', 'orders', 'profiles', 'paths', 'agents'].includes(key))
              .map(([key, label, Icon]) => (
                <button
                  key={key}
                  className={
                    (['negotiation', 'lab'].includes(page) ? 'paths' : page) === key
                      ? 'current'
                      : ''
                  }
                  onClick={() => {
                    if (demo) stop()
                    go(key, key === 'home' ? 'map' : undefined)
                    if (key === 'lab') {
                      const part = s.parts.find((p) => p.annual && p.mid === mid) || s.parts.find((p) => p.annual)
                      select(part ? s.id : dong)
                      setMid(part?.mid || imp)
                      setChoice({})
                    }
                    if (key === 'negotiation') select(dong)
                    setActor('Buyer')
                  }}
                >
                  <Icon size={17} strokeWidth={1.85} />
                  {label}
                  {key === 'orders' && (hasActiveOrders || unreadOrdersCount > 0) && (
                    <span
                      className={'navBadge' + (hasActiveOrders ? ' pulsing' : '')}
                      title={
                        hasActiveOrders
                          ? 'Walter is actively negotiating'
                          : `${unreadOrdersCount} order update${unreadOrdersCount === 1 ? '' : 's'}`
                      }
                    >
                      {unreadOrdersCount > 0 ? unreadOrdersCount : '•'}
                    </span>
                  )}
                </button>
              ))}
          </nav>
          {!demo && importDemo && <div className="headEnd importTourNav">
            {!tourStep && <button className="productImportButton" data-spotlight="welcome" onClick={startImportTour}>Guided tour</button>}
            {resetAvailable && <button className="productImportButton navDemoReset" data-spotlight="reset" onClick={() => { setResetError(''); setResetOpen(true) }}>
              <RotateCcw size={15} aria-hidden="true" /> Reset ECP-48 demo
            </button>}
          </div>}
          {demo && <div className="headEnd">
            <button className="play" onClick={stop}>
              <Square size={13} fill="currentColor" />
              End demo
            </button>
          </div>}
        </div>
      </header>
      <main
        className="shell fade"
        key={page + String(demo) + resetVersion}
        onPointerDownCapture={() => {
          if (demo) setPaused(true)
        }}
      >
        {tourStep && <ImportTour step={tourStep} page={page} go={go} end={finishImportTour} run={tourRun} />}
        {!data ? (err ? <LoadError title="Workspace unavailable" message={err}
          retry={() => { setErr(''); reload() }} />
          : <WorkspaceLoading page={page} assessment={view?.startsWith('CMP-')} />)
          : demo && tour[step][2] === 'close' ? <WalterIntro data={data} selected={s} /> : (
          <View {...context} section={page} />
        )}
      </main>
      <footer className="shell">
        <span>
          <span className="footerMark">W</span> Walter · Supply chain OS
        </span>
        <button onClick={() => go('evidence')}>
          Evidence <ArrowUpRight size={13} />
        </button>
      </footer>
      {popup === 'revisions' && <Revisions data={data} s={s} go={go} close={() => drawer(null)} />}
      {spotlight && <TourSpotlight target={spotlight} onExit={showTourWelcome ? () => setWelcomeDismissed(true) : finishImportTour} />}
      {resetOpen && <Modal close={() => { if (!resetBusy) setResetOpen(false) }}>
        <div className="demoResetDialog">
          <div className="demoResetHeading">
            <span className="demoResetIcon"><RotateCcw size={21} aria-hidden="true" /></span>
            <div>
              <h2>Reset ECP-48 demo?</h2>
              <p>Return the demo to its starting point with ECP-12 and ECP-HV.</p>
            </div>
          </div>
          <p className="demoResetImpact">This clears the ECP-48 import and any other changes made in this demo since setup.</p>
          {resetError && <p role="alert">{resetError}</p>}
          <div className="demoResetActions">
            <button type="button" className="demoResetCancel" autoFocus disabled={resetBusy} onClick={() => setResetOpen(false)}>Cancel</button>
            <button type="button" className="demoResetConfirm" data-spotlight="resetConfirm" disabled={resetBusy} onClick={resetEcp48}>
              {resetBusy ? 'Resetting…' : 'Reset demo'}
            </button>
          </div>
        </div>
      </Modal>}
      {file && <FileModal data={data} path={file} close={() => setFile(null)} />}
      {feedback && (
        <div className="toast" role="status">
          {feedback}
        </div>
      )}
      {demo && (
        <div className="tour">
          <div className="tourTrack">
            {tour.map((item, k) => (
              <button
                key={k}
                title={item[3]}
                aria-label={'Step ' + (k + 1)}
                onClick={() => play(k)}
                className={k === step ? 'present' : k < step ? 'past' : ''}
              >
                <i key={k + '-' + step} style={{ animationPlayState: paused ? 'paused' : 'running' }} />
              </button>
            ))}
          </div>
          <div className="tourBody">
            <div className="stepnum mono">
              {(step + 1).toString().padStart(2, '0')} / {tour.length}
            </div>
            <div className="tourCopy fade" key={step}>
              <b>{tour[step][3]}</b>
              <span>{tour[step][4]}</span>
            </div>
            <div className="buttons">
              <button
                aria-label={muted ? 'Enable narration' : 'Mute narration'}
                title={muted ? 'Enable narration' : 'Mute narration'}
                onClick={() => setMuted(!muted)}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
              <button disabled={step === 0} title="Previous" onClick={() => follow(-1)}>
                <ChevronLeft />
              </button>
              <button
                className="playPause"
                aria-label={paused ? 'Resume demo' : 'Pause demo'}
                onClick={() => (paused && step === tour.length - 1 ? play(0) : setPaused(!paused))}
              >
                {paused ? step === tour.length - 1 ? <RotateCcw /> : <Play /> : <Pause />}
              </button>
              <button title={step === tour.length - 1 ? 'Finish' : 'Next'} onClick={() => follow(1)}>
                {step === tour.length - 1 ? <Check /> : <ChevronRight />}
              </button>
              <button title="Close demo" onClick={stop}>
                <X />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
function App() {
  const isLanding = () => (!location.hash || location.hash === '#landing') &&
    new URLSearchParams(location.search).get('demo') !== '1'
  const [landing, setLanding] = useState(isLanding)
  const [openedFromLanding, setOpenedFromLanding] = useState(false)
  useEffect(() => {
    const changeRoute = () => setLanding(isLanding())
    window.addEventListener('hashchange', changeRoute)
    return () => window.removeEventListener('hashchange', changeRoute)
  }, [])
  if (!landing) return <Shell promptTour={openedFromLanding} />
  const supplier = recording.suppliers.find((row) => row.id === dong) || recording.suppliers[0]
  return <main className="landing"><WalterIntro data={recording} selected={supplier} landing
    onOpenWorkspace={() => setOpenedFromLanding(true)} /></main>
}

createRoot(document.getElementById('root')).render(<App />)
