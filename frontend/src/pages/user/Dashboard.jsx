// THE KEY FEATURE: amount spent vs budget per category for a month, over-budget categories highlighted.
// Every number here comes from /api/summary.php (added up by PHP/SQL). React only draws it:
// there is no "spent" or "over budget" value in this file that a user could change.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api.js'
import Notice from '../../components/Notice.jsx'
import { budgetLabel, fmtMonth, peso, thisMonth } from '../../util.js'

const ORDER = { over: 0, near: 1, ok: 2 }

export default function Dashboard() {
  const [month, setMonth] = useState(thisMonth())
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    setData(null); setError('')
    api.get(`summary.php?month=${month}`)
      .then((d) => { if (!ignore) setData(d) })
      .catch((e) => { if (!ignore) setError(e.message) })
    return () => { ignore = true }
  }, [month])

  const cards = useMemo(
    () => [...(data?.categories || [])].sort((a, b) => ORDER[a.status] - ORDER[b.status]),
    [data],
  )

  const t = data?.totals

  return (
    <>
      <div className="page-head row">
        <div><h1>Dashboard</h1><p className="muted">{fmtMonth(month)}</p></div>
        <label className="inline-field">Month
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
      </div>

      <Notice kind="error">{error}</Notice>
      {!data && !error && <div className="loading">Loading…</div>}

      {data && (
        <>
          {t.over_count > 0 && (
            <Notice kind="warn">
              <b>{t.over_count} {t.over_count === 1 ? 'category is' : 'categories are'} over budget</b> this month. Check the red cards below.
            </Notice>
          )}

          <div className="tiles">
            <div className="tile t-income"><span>Income</span><strong>{peso(t.income)}</strong></div>
            <div className="tile t-expense"><span>Expenses</span><strong>{peso(t.expense)}</strong></div>
            <div className={`tile ${t.income - t.expense < 0 ? 't-over' : 't-balance'}`}><span>Balance</span><strong>{peso(t.income - t.expense)}</strong></div>
            <div className={`tile ${t.over_count > 0 ? 't-over' : 't-ok'}`}><span>Over budget</span><strong>{t.over_count}</strong></div>
          </div>

          <section>
            <div className="section-head">
              <h2>Spent vs budget</h2>
              {t.budgeted > 0 && <span className="muted">{peso(t.spent_budgeted)} of {peso(t.budgeted)} budgeted</span>}
            </div>
            {cards.length === 0 ? (
              <div className="card empty">
                <p>You have no budgets for {fmtMonth(month)} yet.</p>
                <Link className="btn primary" to="/budgets">Set a budget</Link>
              </div>
            ) : (
              <div className="budget-grid">
                {cards.map((c) => (
                  <article key={c.budget_id} className={`card budget-card is-${c.status}`}>
                    <div className="budget-top">
                      <h3>{c.category}</h3>
                      <span className={`pill pill-${c.status}`}>{budgetLabel[c.status]}</span>
                    </div>
                    <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100}
                      aria-valuenow={Math.min(100, Math.round(c.percent))} aria-label={`${c.category} budget used`}>
                      <span style={{ width: `${Math.min(100, c.percent)}%` }} />
                    </div>
                    <div className="budget-nums">
                      <span><b>{peso(c.spent)}</b> <span className="muted">of {peso(c.budget_limit)}</span></span>
                      <span className="pct">{c.percent}%</span>
                    </div>
                    <p className={c.over_budget ? 'over-text' : 'muted'}>
                      {c.over_budget ? `${peso(Math.abs(c.remaining))} over the limit` : `${peso(c.remaining)} left`}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {data.unbudgeted.length > 0 && (
            <section className="card">
              <h2>Spending with no budget</h2>
              <p className="muted">These categories have expenses this month but no limit. <Link to="/budgets">Add a budget</Link></p>
              <ul className="rows compact">
                {data.unbudgeted.map((u) => (
                  <li key={u.category_id}><span>{u.category}</span><b>{peso(u.spent)}</b></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  )
}
