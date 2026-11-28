// Monthly budgets: full CRUD. One budget per category per month (rule 6, checked by PHP: you get a 409 if you break it).
import { useEffect, useState } from 'react'
import { api } from '../../api.js'
import Modal from '../../components/Modal.jsx'
import Notice from '../../components/Notice.jsx'
import { fmtMonth, peso, thisMonth } from '../../util.js'

export default function Budgets() {
  const [month, setMonth] = useState(thisMonth())          // '' = every month
  const [budgets, setBudgets] = useState(null)
  const [cats, setCats] = useState([])
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState({ kind: '', text: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => { api.get('categories.php').then(setCats).catch(() => {}) }, [])

  useEffect(() => {
    let ignore = false
    api.get(month ? `budgets.php?month=${month}` : 'budgets.php')
      .then((d) => { if (!ignore) setBudgets(d) })
      .catch((e) => { if (!ignore) setMsg({ kind: 'error', text: e.message }) })
    return () => { ignore = true }
  }, [month, tick])

  const reload = () => setTick((n) => n + 1)

  async function remove(b) {
    if (!confirm(`Delete the ${b.category} budget for ${fmtMonth(b.month_year)}?`)) return
    try { await api.del(`budgets.php?id=${b.id}`); setMsg({ kind: 'ok', text: 'Budget deleted.' }); reload() }
    catch (e) { setMsg({ kind: 'error', text: e.message }) }
  }

  return (
    <>
      <div className="page-head row">
        <div><h1>Budgets</h1><p className="muted">A spending limit for a category, for one month.</p></div>
        <button className="btn primary" onClick={() => setEditing({ category_id: '', budget_limit: '', month_year: month || thisMonth() })}>+ Add budget</button>
      </div>
      <Notice kind={msg.kind} onClose={() => setMsg({ kind: '', text: '' })}>{msg.text}</Notice>

      <div className="card toolbar one">
        <label>Month
          <input type="month" value={month} onChange={(e) => { setBudgets(null); setMonth(e.target.value) }} />
        </label>
        {month && <button className="btn ghost sm clear" onClick={() => { setBudgets(null); setMonth('') }}>Show all months</button>}
      </div>

      {!budgets ? <div className="loading">Loading…</div> : (
        <section className="card">
          {budgets.length === 0 ? (
            <p className="muted empty-line">No budgets {month ? `for ${fmtMonth(month)}` : 'yet'}. Add one to start tracking.</p>
          ) : (
            <ul className="rows bud-rows">
              {budgets.map((b) => (
                <li key={b.id}>
                  <b>{b.category}</b>
                  <span className="muted">{fmtMonth(b.month_year)}</span>
                  <span className="bud-limit">{peso(b.budget_limit)}</span>
                  <span className="btn-pair">
                    <button className="btn ghost sm" onClick={() => setEditing({ ...b, budget_limit: String(b.budget_limit) })}>Edit</button>
                    <button className="btn danger-ghost sm" onClick={() => remove(b)}>Delete</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <BudgetForm value={editing} cats={cats} onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); setMsg({ kind: 'ok', text }); reload() }} />
      )}
    </>
  )
}

function BudgetForm({ value, cats, onClose, onSaved }) {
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
    const body = { category_id: Number(f.category_id), budget_limit: f.budget_limit, month_year: f.month_year }
    try {
      if (isNew) await api.post('budgets.php', body)
      else await api.put(`budgets.php?id=${f.id}`, body)
      onSaved(isNew ? 'Budget added.' : 'Budget updated.')
    } catch (err) { setError(err.message) }                 // 409: "You already have a budget for that category in that month"
    finally { setBusy(false) }
  }

  return (
    <Modal title={isNew ? 'Add budget' : 'Edit budget'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Notice kind="error">{error}</Notice>
        <label>Category
          <select value={f.category_id} onChange={set('category_id')} required autoFocus>
            <option value="" disabled>Choose a category…</option>
            {defaults.length > 0 && <optgroup label="Default">{defaults.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
            {mine.length > 0 && <optgroup label="My categories">{mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
          </select>
        </label>
        <div className="grid2">
          <label>Monthly limit (₱)
            <input type="number" inputMode="decimal" min="0.01" step="0.01" value={f.budget_limit} onChange={set('budget_limit')} placeholder="0.00" required />
          </label>
          <label>Month
            <input type="month" value={f.month_year} onChange={set('month_year')} required />
          </label>
        </div>
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
