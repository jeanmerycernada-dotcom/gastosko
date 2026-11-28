// Previous / Next buttons for a paginated list (the API sends page, total_pages and total).
export default function Pager({ page, totalPages, total, onPage }) {
  if (total === 0) return null
  return (
    <div className="pager">
      <button className="btn ghost sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Previous</button>
      <span className="muted">Page {page} of {totalPages} · {total} record{total === 1 ? '' : 's'}</span>
      <button className="btn ghost sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next →</button>
    </div>
  )
}
