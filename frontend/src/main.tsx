import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Box, BriefcaseBusiness, CloudUpload, Database, RefreshCw, Search, Upload } from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import { Overview } from './Overview'
import { api, active, type Atlas, type OpenItem } from './data'
import { Cases, DataHub, Drawer, readDrop } from './Workspace'
import './styles.css'
import './workspace.css'
const tabs = [
  { name: 'Overview', Icon: Box },
  { name: 'Recovery', Icon: BriefcaseBusiness },
  { name: 'Data hub', Icon: Database },
]
function App() {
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
      setData(await api<Atlas>('atlas'))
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
      if (e.key === 'Escape') close()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setStack([{ kind: 'search' }])
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])
  const pageTo = (i: number) => {
    setPage(i)
    close()
    window.scrollTo(0, 0)
  }
  if (!data)
    return (
      <main className="loading">
        <RefreshCw className="spin" />
        {error || 'Connecting to LineGuard…'}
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
            <svg width="35" height="33" viewBox="0 0 38 34" fill="currentColor">
              <path d="M1 22 13 2h8L9 22zM10 31 27 2h8L18 31zm13 0 10-17 4 7-6 10z" />
            </svg>
            {data.brand}
          </button>
          <nav>
            {tabs.map(({ name, Icon }, i) => (
              <button className={page === i ? 'active' : ''} key={name} onClick={() => pageTo(i)}>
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
            <button
              className="primary upload"
              onClick={() => {
                setFiles([])
                open({ kind: 'import' })
              }}
            >
              <Upload size={15} />
              Import data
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
createRoot(document.getElementById('root')!).render(<App />)
