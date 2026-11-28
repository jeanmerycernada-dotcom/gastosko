// Who is logged in, shared with every page through React context.
// On load it asks the server (auth.php?action=me), so a page refresh keeps you logged in.
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('auth.php?action=me')
      .then((d) => setUser(d.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])                                       // [] = run once, never in a loop

  const login = useCallback(async (email, password) => {
    const d = await api.post('auth.php?action=login', { email, password })
    setUser(d.user)
    return d.user
  }, [])

  // Rule 9: the server always makes a new account a "user". Registering does not log you in, so we log in right after.
  const register = useCallback(async (name, email, password) => {
    await api.post('auth.php?action=register', { name, email, password })
    return login(email, password)
  }, [login])

  const logout = useCallback(async () => {
    await api.post('auth.php?action=logout').catch(() => {})
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
