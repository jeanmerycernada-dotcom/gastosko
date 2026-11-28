// Categories: full CRUD. The same page serves both roles; the PHP API decides what each may see and change.
//   user  -> default categories (read only) + their own (editable)
//   admin -> the default categories only (editable)
import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import Modal from '../components/Modal.jsx'
import Notice from '../components/Notice.jsx'

export default function Categories() {
  const { user } = useAuth()
  const isAdmin = user.role === 'admin'
  const [cats, setCats] = useState(null)
  const [editing, setEditing] = useState(null)              // null = closed, {} = form values
  const [msg, setMsg] = useState({ kind: '', text: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let ignore = false
    api.get('categories.php')
      .then((d) => { if (!ignore) setCats(d) })
      .catch((e) => { if (!ignore) setMsg({ kind: 'error', text: e.message }) })
    return () => { ignore = true }
  }, [tick])

  const reload = () => setTick((n) => n + 1)
  // Convenience only: the API still refuses (403/404) if someone tries to change a category they may not.
  const canEdit = (c) => (isAdmin ? c.is_default : c.is_mine && !c.is_default)

  async function remove(c) {
    if (!confirm(`Delete the category "${c.name}"?`)) return
    try { await api.del(`categories.php?id=${c.id}`); setMsg({ kind: 'ok', text: `"${c.name}" deleted.` }); reload() }
    catch (e) { setMsg({ kind: 'error', text: e.message }) }     // 409 when a transaction or budget still uses it
  }

  const defaults = (cats || []).filter((c) => c.is_default)
  const mine = (cats || []).filter((c) => !c.is_default)

  return (
    <>
      <div className="page-head row">
        <div>
          <h1>{isAdmin ? 'Default categories' : 'Categories'}</h1>
          <p className="muted">{isAdmin ? 'Every user can use these.' : 'Default categories are shared. You can add your own private ones.'}</p>
        </div>
        <button className="btn primary" onClick={() => setEditing({ name: '' })}>+ Add {isAdmin ? 'default ' : ''}category</button>
      </div>
      <Notice kind={msg.kind} onClose={() => setMsg({ kind: '', text: '' })}>{msg.text}</Notice>

      {!cats ? <div className="loading">Loading…</div> : (
        <>
          <CatList title={isAdmin ? 'All default categories' : 'Default categories'} list={defaults} canEdit={canEdit} onEdit={setEditing} onDelete={remove}
            empty="No default categories yet." />
          {!isAdmin && (
            <CatList title="My categories" list={mine} canEdit={canEdit} onEdit={setEditing} onDelete={remove}
              empty="You have not added any categories yet." />
          )}
        </>
      )}

      {editing && (
        <CatForm value={editing} isAdmin={isAdmin} onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); setMsg({ kind: 'ok', text }); reload() }} />
      )}
    </>
  )
}

function CatList({ title, list, canEdit, onEdit, onDelete, empty }) {
  return (
    <section className="card">
      <h2>{title} <span className="count">{list.length}</span></h2>
      {list.length === 0 ? <p className="muted">{empty}</p> : (
        <ul className="rows cat-rows">
          {list.map((c) => (
            <li key={c.id}>
              <span className="cat-name">{c.name}{c.is_default && <span className="pill pill-default">Default</span>}</span>
              {canEdit(c) ? (
                <span className="btn-pair">
                  <button className="btn ghost sm" onClick={() => onEdit({ id: c.id, name: c.name })}>Rename</button>
                  <button className="btn danger-ghost sm" onClick={() => onDelete(c)}>Delete</button>
                </span>
              ) : <span className="muted lock">Admin only</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function CatForm({ value, isAdmin, onClose, onSaved }) {
  const [name, setName] = useState(value.name)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isNew = !value.id

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      if (isNew) await api.post('categories.php', { name })
      else await api.put(`categories.php?id=${value.id}`, { name })
      onSaved(`"${name.trim()}" saved.`)
    } catch (err) { setError(err.message) }                  // 409: the same name already exists (rule 8)
    finally { setBusy(false) }
  }

  return (
    <Modal title={isNew ? (isAdmin ? 'Add default category' : 'Add category') : 'Rename category'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Notice kind="error">{error}</Notice>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="e.g. Groceries" required autoFocus />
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
