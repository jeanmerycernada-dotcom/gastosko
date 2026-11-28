// Small formatting helpers shared by the pages.

export const peso = (n) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(n) || 0)

const pad = (n) => String(n).padStart(2, '0')

// "2026-11" for this month, "2026-11-29" for today (local time, not UTC)
export const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }
export const today = () => { const d = new Date(); return `${thisMonth()}-${pad(d.getDate())}` }

export function fmtDate(d) {
  if (!d) return ''
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function fmtMonth(ym) {
  if (!ym) return ''
  const [y, m] = String(ym).split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function fmtDateTime(d) {
  if (!d) return 'Never'
  return new Date(String(d).replace(' ', 'T')).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// Words for the budget status the SERVER decides ('ok' | 'near' | 'over'). React only paints it.
export const budgetLabel = { ok: 'On track', near: 'Near the limit', over: 'Over budget' }
