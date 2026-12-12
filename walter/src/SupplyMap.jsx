import { Globe2, Maximize, Minimize, Radio } from 'lucide-react'
import { SupplierRouteMap } from '../../frontend/src/SupplierRouteMap'
import portRecords from '../../challenge/acme-data/acme/master/ports.csv?raw'

const ports = new Map(
  portRecords.trim().split(/\r?\n/).slice(1).map((row) => {
    const [id, name, , lat, lon] = row.split(',')
    return [id, { id, name, lat: Number(lat), lon: Number(lon) }]
  }),
)
const hamburg = ports.get('DEHAM')

export function SupplyMap({ data, s, select, go, stress, setStress, big, setBig, atlas, onPlant }) {
  const routes = atlas ? atlas.vendors.flatMap((vendor) => {
    const inbound = atlas.parts.flatMap((part) => part.inbound.filter((row) => row.supplier_id === vendor.id))
    const origins = atlas.locations.filter((location) => inbound.some((row) => row.origin === location.id))
    if (!origins.length) return []
    return [{ v: { id: vendor.id, name: vendor.name, caption: origins.map((origin) => origin.name).join(' · '),
      urgent: atlas.issues.some((issue) => issue.supplier_id === vendor.id && issue.status !== 'resolved' && issue.severity >= 4) },
      origins }]
  }) : data.suppliers.flatMap((supplier) => {
    const origins = Object.keys(supplier.ports).flatMap((id) => ports.has(id) ? [ports.get(id)] : [])
    if (!origins.length) return []
    return [{
      v: {
        id: supplier.id,
        name: supplier.name,
        caption: origins.map((origin) => origin.id).join(' · '),
        urgent: stress === supplier.id || (stress === 'yantian' && Boolean(supplier.ports.CNYTN)),
      },
      origins,
    }]
  }).sort((a, b) => a.origins[0].lon - b.origins[0].lon)

  return (
    <section className={'panel supplyMap' + (big ? ' worldBig' : '')} aria-label="2D supplier map">
      <div className="supplyMapTools buttons wrap">
        <button className="secondary" aria-pressed={stress === 'normal'} onClick={() => setStress('normal')}>
          <Globe2 size={15} /> Supplier network
        </button>
        <button
          className="secondary"
          aria-pressed={stress === 'yantian'}
          onClick={() => setStress(stress === 'yantian' ? 'normal' : 'yantian')}
          data-tour="stress"
        >
          <Radio size={15} /> Yantian outage <small className="integrationBadge">Simulation</small>
        </button>
        <button
          className="secondary"
          aria-label={big ? 'Collapse map' : 'Expand map'}
          onClick={() => setBig(!big)}
        >
          {big ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>
      </div>
      <SupplierRouteMap
        site={atlas?.locations.find((location) => location.id === atlas.site) || hamburg}
        routes={routes}
        selected={s.id}
        onPlant={onPlant || (() => go('profiles', 'buyer'))}
        onSupplier={(id) => {
          select(id)
          setStress('normal')
        }}
      />
      <p className="supplyMapCaption mono">Recorded origins · Routes are schematic</p>
    </section>
  )
}
