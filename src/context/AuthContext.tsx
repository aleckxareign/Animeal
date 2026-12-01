import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured, isAuthPersisted } from '../lib/supabase'
import { supabaseAuth } from '../services/supabase-auth'

export type AuthUser = {
  id: string
  email: string
  fullName: string
  avatarUrl?: string
}

type AuthContextType = {
  isLoggedIn: boolean
  isPasswordRecovery: boolean
  user: AuthUser | null
  rawUser: User | null
  session: Session | null
  loading: boolean
  login: () => void
  logout: () => Promise<void>
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string, fullName?: string) => Promise<{ error: Error | null; needsEmailConfirmation?: boolean }>
  signInWithGoogle: () => Promise<{ error: Error | null }>
  signInWithGoogleIdToken: (idToken: string, nonce?: string) => Promise<{ error: Error | null }>
  resetPassword: (email: string) => Promise<{ error: Error | null }>
  completePasswordRecovery: (newPassword: string) => Promise<{ error: Error | null }>
  clearPasswordRecovery: () => void
  demoLogin: () => void
  updateProfile: (updates: { fullName?: string; avatarUrl?: string }) => Promise<{ error: Error | null }>
}

const AuthContext = createContext<AuthContextType | null>(null)

const DEMO_USER: AuthUser = {
  id: 'demo-user-id',
  email: 'petparent@animeal.ph',
  fullName: 'Pinoy Pet Parent',
  avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AnimealOwner',
}

function mapSupabaseUser(authUser: User, fallbackEmail?: string, fallbackName?: string): AuthUser {
  const email = authUser.email || fallbackEmail || ''
  return {
    id: authUser.id,
    email,
    fullName:
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      fallbackName ||
      email.split('@')[0] ||
      'Pet Parent',
    avatarUrl: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture,
  }
}

function isRecoveryUrl(): boolean {
  try {
    return (
      window.location.search.includes('type=recovery') ||
      window.location.hash.includes('type=recovery')
    )
  } catch {
    return false
  }
}

function setLoggedInFlag(rememberMe: boolean): void {
  try {
    if (rememberMe) {
      localStorage.setItem('animeal-logged-in', 'true')
      sessionStorage.removeItem('animeal-logged-in')
    } else {
      sessionStorage.setItem('animeal-logged-in', 'true')
      localStorage.removeItem('animeal-logged-in')
    }
  } catch {
    // Ignore storage quota errors
  }
}

function clearAuthFlags(): void {
  try {
    localStorage.removeItem('animeal-logged-in')
    localStorage.removeItem('animeal-demo-session')
    sessionStorage.removeItem('animeal-logged-in')
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [rawUser, setRawUser] = useState<User | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => isRecoveryUrl())

  // Initialize auth state once on mount (never flip global `loading` during form submissions,
  // otherwise AppRoutes unmounts LoginPage and wipes out errors/form state).
  useEffect(() => {
    let mounted = true

    async function initAuth() {
      try {
        if (isSupabaseConfigured) {
          const activeSession = await supabaseAuth.getSession()
          if (!mounted) return

          if (activeSession?.user) {
            setSession(activeSession)
            setRawUser(activeSession.user)
            setUser(mapSupabaseUser(activeSession.user))
            if (isRecoveryUrl()) {
              setIsPasswordRecovery(true)
            }
          } else if (localStorage.getItem('animeal-demo-session') === 'true') {
            setUser(DEMO_USER)
          }
        } else {
          // Offline / local development mode
          const wasLoggedIn =
            localStorage.getItem('animeal-logged-in') === 'true' ||
            sessionStorage.getItem('animeal-logged-in') === 'true' ||
            localStorage.getItem('animeal-demo-session') === 'true'
          if (wasLoggedIn) {
            setUser(DEMO_USER)
          }
        }
      } catch (err) {
        console.warn('Auth initialization warning:', err)
      } finally {
        if (mounted) setLoading(false)
      }
    }

    initAuth()

    // Listen for auth changes if Supabase is active
    const { unsubscribe } = supabaseAuth.onAuthStateChange((event, newSession, authUser) => {
      if (!mounted) return
      setSession(newSession)
      setRawUser(authUser)

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
      }

      if (authUser) {
        setUser(mapSupabaseUser(authUser))
        localStorage.removeItem('animeal-demo-session')
      } else if (localStorage.getItem('animeal-demo-session') === 'true') {
        setUser(DEMO_USER)
      } else {
        setUser(null)
        setIsPasswordRecovery(false)
      }
      setLoading(false)
    })

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  const applySignedInUser = useCallback(
    (
      nextSession: Session | null,
      authUser: User,
      fallbackEmail?: string,
      fallbackName?: string,
      rememberMe = isAuthPersisted()
    ) => {
      setSession(nextSession)
      setRawUser(authUser)
      setUser(mapSupabaseUser(authUser, fallbackEmail, fallbackName))
      localStorage.removeItem('animeal-demo-session')
      setLoggedInFlag(rememberMe)
    },
    []
  )

  const signIn = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      const res = await supabaseAuth.signIn(email, password, rememberMe)
      if (!res.error && res.user) {
        applySignedInUser(res.session, res.user, email, undefined, rememberMe)
      }
      return { error: res.error }
    },
    [applySignedInUser]
  )

  const signUp = useCallback(
    async (email: string, password: string, fullName?: string) => {
      const res = await supabaseAuth.signUp(email, password, fullName)
      if (!res.error && res.user && res.session) {
        applySignedInUser(res.session, res.user, email, fullName, true)
      }
      return {
        error: res.error,
        needsEmailConfirmation: !res.session && !res.error && Boolean(res.user),
      }
    },
    [applySignedInUser]
  )

  const signInWithGoogle = useCallback(async () => {
    const res = await supabaseAuth.signInWithGoogle()
    if (res.error) {
      return { error: res.error }
    }
    return { error: null }
  }, [])

  const signInWithGoogleIdToken = useCallback(
    async (idToken: string, nonce?: string) => {
      const res = await supabaseAuth.signInWithGoogleIdToken(idToken, nonce)
      if (!res.error && res.user) {
        applySignedInUser(res.session, res.user, undefined, undefined, true)
      }
      return { error: res.error }
    },
    [applySignedInUser]
  )

  const resetPassword = useCallback(async (email: string) => {
    return supabaseAuth.resetPasswordForEmail(email)
  }, [])

  const completePasswordRecovery = useCallback(async (newPassword: string) => {
    const res = await supabaseAuth.updatePassword(newPassword)
    if (!res.error) {
      setIsPasswordRecovery(false)
      try {
        // Strip recovery tokens/params from the URL after password reset finishes
        window.history.replaceState({}, document.title, window.location.pathname)
      } catch {
        // Ignore history errors
      }
    }
    return res
  }, [])

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false)
  }, [])

  const demoLogin = useCallback(() => {
    localStorage.setItem('animeal-logged-in', 'true')
    localStorage.setItem('animeal-demo-session', 'true')
    setUser(DEMO_USER)
  }, [])

  const login = useCallback(() => {
    demoLogin()
  }, [demoLogin])

  const logout = useCallback(async () => {
    clearAuthFlags()
    setIsPasswordRecovery(false)
    setUser(null)
    setSession(null)
    setRawUser(null)
    await supabaseAuth.signOut()
  }, [])

  const userId = user?.id ?? null
  const userEmail = user?.email ?? ''

  const updateProfile = useCallback(
    async (updates: { fullName?: string; avatarUrl?: string }) => {
      try {
        setUser((prev) => {
          if (!prev) return null
          return {
            ...prev,
            fullName: updates.fullName !== undefined ? updates.fullName : prev.fullName,
            avatarUrl: updates.avatarUrl !== undefined ? updates.avatarUrl : prev.avatarUrl,
          }
        })

        if (isSupabaseConfigured && supabase) {
          const { error } = await supabase.auth.updateUser({
            data: {
              full_name: updates.fullName,
              avatar_url: updates.avatarUrl,
            },
          })
          if (error) return { error }

          if (userId && userId !== 'demo-user-id') {
            const { error: profileError } = await supabase.from('profiles').upsert(
              {
                id: userId,
                email: userEmail,
                ...(updates.fullName !== undefined ? { full_name: updates.fullName } : {}),
                ...(updates.avatarUrl !== undefined ? { avatar_url: updates.avatarUrl } : {}),
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'id' }
            )
            if (profileError) {
              console.warn('Could not sync profile update to public.profiles:', profileError.message)
            }
          }
        }
        return { error: null }
      } catch (err: unknown) {
        return { error: err instanceof Error ? err : new Error(String(err)) }
      }
    },
    [userId, userEmail]
  )

  const isLoggedIn = Boolean(user)

  return (
    <AuthContext.Provider
      value={{
        isLoggedIn,
        isPasswordRecovery,
        user,
        rawUser,
        session,
        loading,
        login,
        logout,
        signIn,
        signUp,
        signInWithGoogle,
        signInWithGoogleIdToken,
        resetPassword,
        completePasswordRecovery,
        clearPasswordRecovery,
        demoLogin,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
