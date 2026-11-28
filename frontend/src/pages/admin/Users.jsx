// Admin: oversee user accounts. This page never shows anyone's transactions, budgets or private categories
// (the API has no way to give them to an admin).
import { useEffect, useState } from 'react'
import { api } from '../../api.js'
import { useAuth } from '../../auth.jsx'
import Modal from '../../components/Modal.jsx'
import Notice from '../../components/Notice.jsx'
import { fmtDateTime } from '../../util.js'

export default function Users() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState(null)
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState({ kind: '', text: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let ignore = false
    api.get(debouncedQ ? `users.php?q=${encodeURIComponent(debouncedQ)}` : 'users.php')
      .then((d) => { if (!ignore) setUsers(d) })
      .catch((e) => { if (!ignore) setMsg({ kind: 'error', text: e.message }) })
    return () => { ignore = true }
  }, [debouncedQ, tick])

  const reload = () => setTick((n) => n + 1)

  async function setStatus(u, status) {
    try {
      await api.put(`users.php?id=${u.id}`, { status })
      setMsg({ kind: 'ok', text: `${u.name} is now ${status}.` }); reload()
    } catch (e) { setMsg({ kind: 'error', text: e.message }) }
  }

  async function remove(u) {
    if (!confirm(`Delete the account of ${u.name}?`)) return
    try { await api.del(`users.php?id=${u.id}`); setMsg({ kind: 'ok', text: `${u.name} deleted.` }); reload() }
    catch (e) { setMsg({ kind: 'error', text: e.message }) }       // 409: "already has records. Disable the account instead."
  }

  return (
    <>
      <div className="page-head row">
        <div><h1>Users</h1><p className="muted">Manage accounts. Personal financial data is never shown to admins.</p></div>
        <button className="btn primary" onClick={() => setEditing({ name: '', email: '', password: '', role: 'user' })}>+ Add account</button>
      </div>
      <Notice kind={msg.kind} onClose={() => setMsg({ kind: '', text: '' })}>{msg.text}</Notice>

      <div className="card toolbar one">
        <label>Search
          <input type="search" placeholder="Name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {!users ? <div className="loading">Loading…</div> : (
        <section className="card">
          {users.length === 0 ? <p className="muted empty-line">No accounts match.</p> : (
            <ul className="rows user-rows">
              {users.map((u) => {
                const self = u.id === me.id
                return (
                  <li key={u.id}>
                    <span className="u-main"><b>{u.name}{self && <small className="muted"> (you)</small>}</b><small className="muted">{u.email}</small></span>
                    <span className="u-pills">
                      <span className={`pill pill-role-${u.role}`}>{u.role}</span>
                      <span className={`pill pill-${u.status}`}>{u.status}</span>
                    </span>
                    <span className="muted u-login">Last login: {fmtDateTime(u.last_login_at)}</span>
                    <span className="btn-pair">
                      {!self && (u.status === 'active'
                        ? <button className="btn ghost sm" onClick={() => setStatus(u, 'disabled')}>Disable</button>
                        : <button className="btn ghost sm" onClick={() => setStatus(u, 'active')}>Enable</button>)}
                      {!self && u.role !== 'admin' && <button className="btn danger-ghost sm" onClick={() => remove(u)}>Delete</button>}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <UserForm value={editing} onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); setMsg({ kind: 'ok', text }); reload() }} />
      )}
    </>
  )
}

function UserForm({ value, onClose, onSaved }) {
  const [f, setF] = useState(value)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await api.post('users.php', { ...f, name: f.name.trim(), email: f.email.trim() })
      onSaved(`Account for ${f.name.trim()} created.`)
    } catch (err) { setError(err.message) }                    // 409 email taken, 422 weak password...
    finally { setBusy(false) }
  }

  return (
    <Modal title="Add account" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Notice kind="error">{error}</Notice>
        <label>Full name<input value={f.name} onChange={set('name')} maxLength={100} required autoFocus /></label>
        <label>Email<input type="email" value={f.email} onChange={set('email')} maxLength={100} required /></label>
        <div className="grid2">
          <label>Password
            <input type="password" value={f.password} onChange={set('password')} minLength={8} maxLength={72} autoComplete="new-password" required />
          </label>
          <label>Role
            <select value={f.role} onChange={set('role')}><option value="user">User</option><option value="admin">Admin</option></select>
          </label>
        </div>
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Create account'}</button>
        </div>
      </form>
    </Modal>
  )
}
