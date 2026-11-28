// Transactions: full CRUD + search + filters + pagination (20 per page, decided by the server).
import { useEffect, useState } from 'react'
import { api } from '../../api.js'
import Modal from '../../components/Modal.jsx'
import Notice from '../../components/Notice.jsx'
import Pager from '../../components/Pager.jsx'
import { fmtDate, fmtMonth, peso, today } from '../../util.js'

const EMPTY = () => ({ type: 'expense', amount: '', transaction_date: today(), category_id: '', notes: '' })

// The server tells us whether the expense put a category over its limit (rule 7). We only show it.
function budgetMessage(b, category) {
  if (!b) return null
  const where = `${category} in ${fmtMonth(b.month_year)}`
  if (b.over_budget) {
    return { kind: 'warn', text: `Saved, but ${where} is now over budget: ${peso(b.spent_after)} spent of ${peso(b.budget_limit)}.` }
  }
  return { kind: 'ok', text: `Saved. ${peso(b.remaining)} left in the ${where} budget.` }
}

export default function Transactions() {
  const [filters, setFilters] = useState({ q: '', type: '', category_id: '', month: '' })
  const [debouncedQ, setDebouncedQ] = useState('')
  const [page, setPage] = useState(1)
  const [res, setRes] = useState(null)
  const [cats, setCats] = useState([])
  const [editing, setEditing] = useState(null)             // null = closed, {} = form values
  const [msg, setMsg] = useState({ kind: '', text: '' })
  const [tick, setTick] = useState(0)                      // bump to reload the list

  useEffect(() => { api.get('categories.php').then(setCats).catch(() => {}) }, [])

  // wait 300 ms after typing before searching
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(filters.q); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [filters.q])

  useEffect(() => {
    let ignore = false
    const p = new URLSearchParams({ page })
    if (debouncedQ) p.set('q', debouncedQ)
    if (filters.type) p.set('type', filters.type)
    if (filters.category_id) p.set('category_id', filters.category_id)
    if (filters.month) p.set('month', filters.month)
    api.get(`transactions.php?${p}`)
      .then((d) => {
        if (ignore) return
        if (d.data.length === 0 && d.page > 1) setPage(d.total_pages)   // deleted the last row of the last page
        else setRes(d)
      })
      .catch((e) => { if (!ignore) setMsg({ kind: 'error', text: e.message }) })
    return () => { ignore = true }
  }, [debouncedQ, filters.type, filters.category_id, filters.month, page, tick])

  const setFilter = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1) }
  const reload = () => setTick((n) => n + 1)
  const hasFilter = filters.q || filters.type || filters.category_id || filters.month
  const clearFilters = () => { setFilters({ q: '', type: '', category_id: '', month: '' }); setPage(1) }

  async function remove(t) {
    if (!confirm(`Delete this ${t.type} of ${peso(t.amount)}?`)) return
    try { await api.del(`transactions.php?id=${t.id}`); setMsg({ kind: 'ok', text: 'Transaction deleted.' }); reload() }
    catch (e) { setMsg({ kind: 'error', text: e.message }) }
  }

  return (
    <>
      <div className="page-head row">
        <div><h1>Transactions</h1><p className="muted">Your income and expenses.</p></div>
        <button className="btn primary" onClick={() => setEditing(EMPTY())}>+ Add transaction</button>
      </div>
      <Notice kind={msg.kind} onClose={() => setMsg({ kind: '', text: '' })}>{msg.text}</Notice>

      <div className="card toolbar">
        <label>Search
          <input type="search" placeholder="Note or category…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        </label>
        <label>Type
          <select value={filters.type} onChange={setFilter('type')}>
            <option value="">All</option><option value="expense">Expense</option><option value="income">Income</option>
          </select>
        </label>
        <label>Category
          <select value={filters.category_id} onChange={setFilter('category_id')}>
            <option value="">All</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Month
          <input type="month" value={filters.month} onChange={setFilter('month')} />
        </label>
        {hasFilter && <button className="btn ghost sm clear" onClick={clearFilters}>Clear filters</button>}
      </div>

      {!res ? <div className="loading">Loading…</div> : (
        <section className="card">
          <div className="totals">
            <span>Income <b className="income">{peso(res.totals.income)}</b></span>
            <span>Expenses <b className="expense">{peso(res.totals.expense)}</b></span>
            <span className="muted">{hasFilter ? 'matching your filters' : 'all time'}</span>
          </div>
          {res.data.length === 0 ? (
            <p className="muted empty-line">{hasFilter ? 'No transactions match your filters.' : 'No transactions yet. Add your first one.'}</p>
          ) : (
            <ul className="rows tx-rows">
              {res.data.map((t) => (
                <li key={t.id}>
                  <span className="tx-date">{fmtDate(t.transaction_date)}</span>
                  <span className="tx-main"><b>{t.category}</b>{t.notes && <small className="muted">{t.notes}</small>}</span>
                  <span className={`tx-amount ${t.type}`}>{t.type === 'income' ? '+' : '−'}{peso(t.amount)}</span>
                  <span className="btn-pair">
                    <button className="btn ghost sm" onClick={() => setEditing({ ...t, amount: String(t.amount), notes: t.notes || '' })}>Edit</button>
                    <button className="btn danger-ghost sm" onClick={() => remove(t)}>Delete</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Pager page={res.page} totalPages={res.total_pages} total={res.total} onPage={setPage} />
        </section>
      )}

      {editing && (
        <TxForm value={editing} cats={cats} onClose={() => setEditing(null)}
          onSaved={(m) => { setEditing(null); setMsg(m); reload() }} />
      )}
    </>
  )
}

function TxForm({ value, cats, onClose, onSaved }) {
  const [f, setF] = useState(value)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isNew = !value.id
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const defaults = cats.filter((c) => c.is_default)
  const mine = cats.filter((c) => !c.is_default)

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError('')
    // user_id is NOT sent: the server takes it from the login session (rules 1 and 2)
    const body = { type: f.type, amount: f.amount, transaction_date: f.transaction_date, category_id: Number(f.category_id), notes: f.notes }
    try {
      const saved = isNew ? await api.post('transactions.php', body) : await api.put(`transactions.php?id=${f.id}`, body)
      onSaved(budgetMessage(saved.budget, saved.category) || { kind: 'ok', text: isNew ? 'Transaction added.' : 'Transaction updated.' })
    } catch (err) {
      const b = err.data?.budget
      setError(b ? `${err.message} (${peso(b.spent_after)} of ${peso(b.budget_limit)})` : err.message)   // 409 / 422 messages come from PHP
    } finally { setBusy(false) }
  }

  return (
    <Modal title={isNew ? 'Add transaction' : 'Edit transaction'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Notice kind="error">{error}</Notice>
        <div className="seg" role="group" aria-label="Type">
          {['expense', 'income'].map((t) => (
            <button type="button" key={t} className={`${f.type === t ? 'on' : ''} seg-${t}`} onClick={() => setF({ ...f, type: t })}>
              {t === 'expense' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>
        <div className="grid2">
          <label>Amount (₱)
            <input type="number" inputMode="decimal" min="0.01" step="0.01" value={f.amount} onChange={set('amount')} placeholder="0.00" required autoFocus />
          </label>
          <label>Date
            <input type="date" min="2000-01-01" value={f.transaction_date} onChange={set('transaction_date')} required />
          </label>
        </div>
        <label>Category
          <select value={f.category_id} onChange={set('category_id')} required>
            <option value="" disabled>Choose a category…</option>
            {defaults.length > 0 && <optgroup label="Default">{defaults.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
            {mine.length > 0 && <optgroup label="My categories">{mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
          </select>
        </label>
        <label>Notes
          <input value={f.notes} onChange={set('notes')} maxLength={255} placeholder="optional" />
        </label>
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
