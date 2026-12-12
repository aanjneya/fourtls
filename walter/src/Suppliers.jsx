import { Title } from './UI'
import { Routes } from './Routes'
import { Profiles } from './Profiles'
import { ConnectedSupplierProfiles } from './ConnectedSupplierProfiles'

export function Suppliers(props) {
  const profiles = props.section === 'profiles'
  return <>
    <Title>{profiles ? 'Supplier Profiles' : 'Supplier Risks'}</Title>
    {!profiles ? <Routes {...props} view="map" embedded /> : !props.data.offline && !props.demo ? <ConnectedSupplierProfiles {...props} /> :
      <div className="supplierCombinedLayout">
        <aside className="panel supplierPicker" aria-label="Suppliers">
          {props.data.suppliers.map((supplier) => <button key={supplier.id}
            className={supplier.id === props.s.id ? 'selectedSupplier' : ''} aria-pressed={supplier.id === props.s.id} onClick={() => props.select(supplier.id)}>
            <span className="supplierInitial">{supplier.name.slice(0, 1)}</span>
            <span><b>{supplier.name}</b><small>{supplier.city} · {supplier.country}</small></span>
          </button>)}
        </aside>
        <div>
          <p className="supplierPreviewNote">Profile preview · Existing snapshot data</p>
          <Profiles {...props} embedded />
        </div>
      </div>}
  </>
}
