import { useMemo, useState } from 'react'
import { Outlet, useSearchParams } from 'react-router-dom'
import { useExtensions } from './hooks/useExtensions'
import { ExtensionsContext } from './contexts/ExtensionsContext'
import { RegistryContext, type RegistryValue } from './contexts/RegistryContext'
import { UserContext } from './contexts/UserContext'
import TooltipLayer from './components/ui/Tooltip'

const USERNAME_STORAGE_KEY = 'vscode-ext-analytics-username'

export default function App() {
  const [searchParams] = useSearchParams()
  const urlUsername = searchParams.get('username')

  const [username, setUsernameState] = useState<string | null>(() => {
    const stored = localStorage.getItem(USERNAME_STORAGE_KEY)
    if (stored) return stored
    if (urlUsername) {
      localStorage.setItem(USERNAME_STORAGE_KEY, urlUsername)
      return urlUsername
    }
    return null
  })

  // The one and only registry fetch (P9-02). Everything below reads it from
  // context instead of loading `data/extensions.json` again.
  const { extensions, all, loading, error } = useExtensions(username ?? undefined)

  const setUsername = (name: string) => {
    localStorage.setItem(USERNAME_STORAGE_KEY, name)
    setUsernameState(name)
  }

  const clearUsername = () => {
    localStorage.removeItem(USERNAME_STORAGE_KEY)
    setUsernameState(null)
  }

  const userValue = { username, setUsername, clearUsername }

  const registryValue = useMemo<RegistryValue>(
    () => ({ scoped: extensions, all, loading, error }),
    [extensions, all, loading, error]
  )

  if (loading) {
    return (
      <div role="status" aria-label="Loading indicator" className="loading">
        Loading extensions…
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="error">
        {error}
      </div>
    )
  }

  return (
    <UserContext.Provider value={userValue}>
      <RegistryContext.Provider value={registryValue}>
        <ExtensionsContext.Provider value={extensions}>
          <Outlet />
          {/* One themed tooltip bubble for every [data-tooltip] trigger. */}
          <TooltipLayer />
        </ExtensionsContext.Provider>
      </RegistryContext.Provider>
    </UserContext.Provider>
  )
}

