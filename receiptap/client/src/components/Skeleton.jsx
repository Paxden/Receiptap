// Grey placeholder shapes shown while data loads, so the page keeps its layout instead of jumping.
export function Skeleton({ width = '100%', height = 16, className = '' }) {
  return <span className={`skeleton ${className}`.trim()} style={{ width, height }} aria-hidden="true" />;
}

export function PageSkeleton({ label = 'Loading' }) {
  return (
    <div role="status" aria-label={label} className="page-skeleton">
      <Skeleton width="40%" height={32} />
      <Skeleton width="25%" height={16} />
      <Skeleton height={140} />
      <Skeleton height={140} />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div role="status" aria-label="Loading documents" className="table-skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="table-skeleton-row">
          <span className="skeleton-col">
            <Skeleton width="55%" height={14} />
            <Skeleton width="38%" height={12} />
          </span>
          <span className="skeleton-col skeleton-end">
            <Skeleton width={70} height={14} />
            <Skeleton width={44} height={12} />
          </span>
        </div>
      ))}
    </div>
  );
}
