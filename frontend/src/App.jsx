import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/user/Dashboard.jsx'
import Transactions from './pages/user/Transactions.jsx'
import Budgets from './pages/user/Budgets.jsx'
import Categories from './pages/Categories.jsx'
import Users from './pages/admin/Users.jsx'

// Sends people away from pages that are not for their role.
// This is only for convenience: the real check is require_role() in the PHP API.
function RequireRole({ role, children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  return children
}

export default function App() {
  const { user, loading } = useAuth()
  if (loading) return <div className="boot"><span className="spinner" aria-label="Loading" /></div>

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace /> : <Login />} />
      <Route element={<Layout />}>
        <Route path="/" element={<RequireRole role="user"><Dashboard /></RequireRole>} />
        <Route path="/transactions" element={<RequireRole role="user"><Transactions /></RequireRole>} />
        <Route path="/budgets" element={<RequireRole role="user"><Budgets /></RequireRole>} />
        <Route path="/categories" element={<RequireRole role="user"><Categories /></RequireRole>} />
        <Route path="/admin" element={<RequireRole role="admin"><Categories /></RequireRole>} />
        <Route path="/admin/users" element={<RequireRole role="admin"><Users /></RequireRole>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
