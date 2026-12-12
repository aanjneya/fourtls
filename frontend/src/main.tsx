import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Clapperboard,
  Play,
  Box,
  BriefcaseBusiness,
  CloudUpload,
  Database,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import { Overview } from './Overview'
import { api, active, type Atlas, type OpenItem } from './data'
import { Cases, DataHub, Drawer, readDrop } from './Workspace'
import './styles.css'
import './workspace.css'
import './walter.css'
import { Mark } from './Handoff'
import { Demo } from './Demo'
import type { Handoff } from '../../API_CONTRACT'
const tabs = [
  { name: 'Overview', Icon: Box },
  { name: 'Recovery', Icon: BriefcaseBusiness },
  { name: 'Data hub', Icon: Database },
]
const embedded = new URLSearchParams(location.search).has('guided') && window.top !== window
if (embedded) document.documentElement.classList.add('guided')
function App() {
  const [demo, setDemo] = useState(() => new URLSearchParams(location.search).get('demo') === '1')
  const [data, setData] = useState<Atlas>(),
    [error, setError] = useState(''),
    [page, setPage] = useState(0),
    [choice, setChoice] = useState('')
  const [stack, setStack] = useState<OpenItem[]>([]),
    [drag, setDrag] = useState(false),
    [files, setFiles] = useState<File[]>([])
  const version = useRef(''),
    pending = useRef(false),
    depth = useRef(0)
  async function reload() {
    try {
      const atlas = await api<Atlas>('atlas')
      setData(atlas)
      if (atlas.counts.shipments) {
        const handoff = await api<Handoff>('atlas/handoff', { method: 'POST' }).catch(() => null)
        setData((current) => (current === atlas ? { ...atlas, handoff } : current))
      }
      setError('')
    } catch (e) {
      version.current = ''
      setError((e as Error).message)
    }
  }
  useEffect(() => {
    async function poll() {
      if (pending.current || document.hidden) return
      pending.current = true
      try {
        const h = await api<{ activity_version: string }>('health')
        if (version.current !== h.activity_version) {
          version.current = h.activity_version
          await reload()
        } else setError('')
      } catch {
        setError('Connection interrupted. Retrying…')
      } finally {
        pending.current = false
      }
    }
    void poll()
    if (embedded) return
    const id = setInterval(poll, 5000)
    return () => clearInterval(id)
  }, [])
  const close = () => {
    setStack([])
    setFiles([])
  }
  const open = (v: OpenItem) => setStack((s) => [...s, v])
  const back = () => setStack((s) => s.slice(0, -1))
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (demo) return
      if (e.key === 'Escape') close()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setStack([{ kind: 'search' }])
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [demo])
  const pageTo = (i: number) => {
    setPage(i)
    close()
    window.scrollTo(0, 0)
  }
  if (!data)
    return (
      <main className="loading">
        <RefreshCw className="spin" />
        {error || 'Connecting to Walter…'}
        {error && (
          <button className="primary" onClick={() => void reload()}>
            Retry
          </button>
        )}
      </main>
    )
  const product =
    data.products.find((p) => p.id === choice) ||
    [...data.products].sort((a, b) => (b.plan || 0) - (a.plan || 0))[0]
  return (
    <div
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          depth.current++
          setDrag(true)
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (!depth.current) setDrag(false)
      }}
      onDrop={async (e) => {
        e.preventDefault()
        depth.current = 0
        setDrag(false)
        try {
          const dropped = await readDrop(e.dataTransfer)
          setFiles(dropped)
          setStack([{ kind: 'import' }])
        } catch {
          setError('Could not read the folder. Select files instead.')
        }
      }}
    >
      <header>
        <div className="bar">
          <button className="brand" onClick={() => pageTo(0)}>
            <Mark />
            {data.brand}
          </button>
          <nav>
            {tabs.map(({ name, Icon }, i) => (
              <button
                className={page === i ? 'active' : ''}
                key={name}
                data-page={i}
                onClick={() => pageTo(i)}
              >
                <Icon size={16} />
                {name}
                {i === 1 && <span className="count">{active(data).length}</span>}
              </button>
            ))}
          </nav>
          <div className="actions">
            <button
              title="Search (⌘ K)"
              aria-label="Search all records"
              className="icon global"
              onClick={() => open({ kind: 'search' })}
            >
              <Search size={19} />
            </button>
            <button hidden={embedded} className="playDemo" onClick={() => setDemo(true)}>
              <Play size={14} fill="currentColor" /> Play demo
            </button>
            {!embedded && (
              <a
                className="launchEntry"
                href="?launch=1"
                title="Walter launch film and agent replay"
                aria-label="Walter launch film"
              >
                <Clapperboard size={18} />
              </a>
            )}
            <button
              aria-label="Import data"
              className="primary upload"
              onClick={() => {
                setFiles([])
                open({ kind: 'import' })
              }}
            >
              <Upload size={15} />
              <span>Import data</span>
            </button>
            <div className="avatar" title={data.buyer}>
              {data.buyer
                .split(' ')
                .map((s) => s[0])
                .join('')}
            </div>
          </div>
        </div>
      </header>
      {error && <div className="notice">{error}</div>}
      <main>
        {page === 0 &&
          (product ? (
            <Overview data={data} product={product} choose={setChoice} open={open} />
          ) : (
            <div className="loading">
              <CloudUpload />
              <h2>Start with your production files</h2>
              <button className="primary" onClick={() => open({ kind: 'import' })}>
                Import files
              </button>
            </div>
          ))}
        {page === 1 && <Cases data={data} open={open} />}
        {page === 2 && <DataHub data={data} open={open} />}
        <footer>
          <span>{data.offline ? 'Local mode · External services off' : 'Connected mode'}</span>
          <span>
            {data.customer} · {data.site}
          </span>
        </footer>
      </main>
      {demo && (
        <Demo
          data={data}
          exit={(item?: OpenItem) => {
            setDemo(false)
            const url = new URL(location.href)
            url.searchParams.delete('demo')
            history.replaceState(null, '', url)
            if (item) open(item)
          }}
        />
      )}
      {stack.length > 0 && (
        <Drawer
          key={stack.length + JSON.stringify(stack.at(-1))}
          item={stack.at(-1)!}
          data={data}
          open={open}
          close={close}
          back={stack.length > 1 ? back : undefined}
          reload={reload}
          files={files}
        />
      )}
      {drag && (
        <div className="dropMask">
          <CloudUpload size={45} />
          Drop files or folders to review
        </div>
      )}
    </div>
  )
}
const Launch = lazy(() => import('./launch/Launch'))
createRoot(document.getElementById('root')!).render(
  new URLSearchParams(location.search).get('launch') === '1' ? (
    <Suspense fallback={<div className="loading">Opening Walter…</div>}>
      <Launch />
    </Suspense>
  ) : (
    <App />
  ),
)
