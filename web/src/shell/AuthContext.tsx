import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { forgetDrafts } from '../chat/composerDrafts.ts'
import { forgetThreadDeletes } from '../chat/threadDeletes.ts'
import { forgetThreadHistories } from '../chat/threadHistoryCache.ts'
import { forgetUserData } from '../fetch/resource.ts'
import { AuthContext, DEFAULT_MOCK_SESSION, type AuthContextValue, type AuthSession } from './authTypes'

// Mock in-memory auth provider. P0.1.2 deliberately does not commit to a real
// identity backend (bead fra-6al.1.2); the real provider is wired in later
// without changing the ProtectedSurface / AuthGate contract.
export function AuthProvider({
  children,
  initialSession = null,
}: {
  children: ReactNode
  initialSession?: AuthSession | null
}) {
  const [session, setSession] = useState<AuthSession | null>(initialSession)

  const signIn = useCallback((next?: AuthSession) => {
    forgetUserData()
    forgetThreadDeletes()
    forgetThreadHistories()
    setSession(next ?? DEFAULT_MOCK_SESSION)
  }, [])

  const signOut = useCallback(() => {
    forgetUserData()
    forgetThreadDeletes()
    forgetThreadHistories()
    forgetDrafts()
    setSession(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ session, signIn, signOut }),
    [session, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
