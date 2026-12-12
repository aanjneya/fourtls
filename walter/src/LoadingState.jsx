import { Title } from './UI'

export function Skeleton({ width = '100%', height = 12, className = '' }) {
  return <span aria-hidden="true" className={'skeleton ' + className} style={{ width, height }} />
}

export function Loading({ label, children }) {
  return <div className="loadingState">
    <span role="status" className="loadingAnnouncement">{label}</span>
    <div aria-hidden="true">{children}</div>
  </div>
}

export function LoadError({ title, message, retry }) {
  return <section className="panel section loadError" role="alert">
    <h2>{title}</h2>
    <p>{message}</p>
    <button className="secondary" onClick={retry}>Retry</button>
  </section>
}

export function LoadingRows({ count = 3 }) {
  return <div className="skeletonRows">
    {Array.from({ length: count }, (_, index) => <div className="skeletonRow" key={index}>
      <Skeleton width={index % 2 ? '58%' : '72%'} height={14} />
      <Skeleton width={index % 2 ? '35%' : '44%'} height={10} />
    </div>)}
  </div>
}

function SkeletonStage({ map = false }) {
  return <div className={'panel skeletonStage ' + (map ? 'skeletonMap' : '')}>
    <div className="skeletonStageToolbar">
      <Skeleton width={map ? 108 : 128} height={map ? 31 : 12} />
      <Skeleton width={map ? 138 : 85} height={map ? 31 : 12} />
    </div>
    {!map && <div className="skeletonMachine"><Skeleton height="100%" /></div>}
    <div className="skeletonStageFooter"><Skeleton width={90} height={27} /></div>
  </div>
}

function PerformanceShape() {
  return <div className="supplierScorecards">
      {[0, 1].map((index) => <div className="panel section skeletonStack" key={index}>
        <Skeleton width={155} height={17} />
        <div className="skeletonMetric"><Skeleton width={92} height={52} /><Skeleton width={112} height={13} /></div>
        <Skeleton height={index ? 20 : 10} />
        <LoadingRows count={1} />
      </div>)}
  </div>
}

export function PerformanceLoading() {
  return <Loading label="Loading supplier performance and risk"><PerformanceShape /></Loading>
}

export function WorkspaceLoading({ page, heading = true, assessment = false, listOnly = false }) {
  const title = { assembly: 'Product', home: 'Supplier Risks', profiles: 'Supplier Profiles', paths: 'Supplier recommendations' }[page]
  return <>
    {heading && <Title>{title || 'Workspace'}</Title>}
    <Loading label={title ? 'Loading ' + title.toLowerCase() : 'Loading workspace'}>
      {page === 'assembly' && <div className="networkLayout assemblyGrid">
        <SkeletonStage />
        <div className="panel section skeletonStack skeletonSide">
          <Skeleton width="62%" height={24} /><Skeleton width="42%" />
          <LoadingRows count={4} />
        </div>
      </div>}
      {page === 'home' && <>
        <div className="networkRiskSummary skeletonSummary">
          {[0, 1, 2].map((index) => <span key={index}><Skeleton width={110} height={14} /></span>)}
        </div>
        <div className={'networkLayout riskNetworkLayout' + (listOnly ? ' supplierListRisk' : '')}>
          {!listOnly && <SkeletonStage map />}
          <div className="panel section skeletonStack skeletonSide">
            <Skeleton width="64%" height={23} /><Skeleton width="45%" />
            <LoadingRows count={4} />
          </div>
        </div>
      </>}
      {page === 'profiles' && <div className="supplierCombinedLayout">
        <aside className="panel section skeletonSupplierList">
          {Array.from({ length: 5 }, (_, index) => <div key={index} className="skeletonSupplier">
            <Skeleton width={32} height={32} className="skeletonCircle" />
            <div className="skeletonStack"><Skeleton width="82%" /><Skeleton width="45%" height={9} /></div>
          </div>)}
        </aside>
        <div className="stack">
          <div className="panel section skeletonStack"><Skeleton width="42%" height={26} /><Skeleton width="24%" /><Skeleton width={192} height={18} /></div>
          <PerformanceShape />
        </div>
      </div>}
      {page === 'paths' && <div className={'sourcingQueueLayout' + (assessment ? ' hasAssessment' : '')}>
        <div className="panel section skeletonStack"><Skeleton width={175} height={19} /><LoadingRows count={5} /></div>
        {assessment && <AssessmentShape />}
      </div>}
      {!title && <div className="panel section skeletonStack"><Skeleton width={180} height={22} /><LoadingRows /></div>}
    </Loading>
  </>
}

function AssessmentShape() {
  return <div className="skeletonStack">
    <div className="panel section sourcingRecommendation skeletonStack">
      <Skeleton width={118} /><Skeleton width="60%" height={25} /><Skeleton width="44%" />
    </div>
    <Skeleton width={260} height={29} />
    <div className="panel section skeletonStack">
      <Skeleton width={142} height={18} /><Skeleton height={14} /><LoadingRows count={2} />
    </div>
  </div>
}

export function AssessmentLoading() {
  return <Loading label="Loading the sourcing assessment"><AssessmentShape /></Loading>
}
