import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import Logo from '../components/Logo.jsx'
import Notice from '../components/Notice.jsx'

export default function Login() {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login')            // 'login' | 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isRegister = mode === 'register'

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const u = isRegister
        ? await register(name.trim(), email.trim(), password)
        : await login(email.trim(), password)
      navigate(u.role === 'admin' ? '/admin' : '/')
    } catch (err) {
      setError(err.message)                            // e.g. "Wrong email or password", "This account is disabled..."
    } finally {
      setBusy(false)
    }
  }

  function switchMode() {
    setMode(isRegister ? 'login' : 'register')
    setError('')
  }

  return (
    <div className="login-wrap">
      <div className="login-art" aria-hidden="true">
        <p className="login-tag">Know where your money goes <em>before</em> payday.</p>
        <div className="art-bars">
          <div><span>Food</span><i style={{ '--w': '62%' }} /></div>
          <div><span>Transport</span><i style={{ '--w': '88%' }} className="near" /></div>
          <div><span>Coffee</span><i style={{ '--w': '100%' }} className="over" /></div>
          <div><span>Bills</span><i style={{ '--w': '35%' }} /></div>
        </div>
      </div>
      <form className="card login-card" onSubmit={onSubmit}>
        <div className="login-brand"><Logo size={36} /><div><h1>GastosKo</h1><p>Personal budget tracker</p></div></div>
        <h2 className="login-title">{isRegister ? 'Create your account' : 'Log in'}</h2>
        <Notice kind="error">{error}</Notice>
        {isRegister && (
          <label>Full name
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} required autoFocus />
          </label>
        )}
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="you@example.com" maxLength={100} required autoFocus={!isRegister} />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={isRegister ? 8 : undefined} maxLength={72} required />
          {isRegister && <small className="muted">At least 8 characters.</small>}
        </label>
        <button className="btn primary block" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Register and log in' : 'Log in'}
        </button>
        <button type="button" className="link-btn" onClick={switchMode}>
          {isRegister ? 'Already have an account? Log in' : 'New here? Create an account'}
        </button>
        {!isRegister && (
          <p className="hint">Demo accounts: <code>maria@gastosko.test</code> / <code>user@123</code> · admin <code>admin@gastosko.test</code> / <code>admin@123</code></p>
        )}
      </form>
    </div>
  )
}
