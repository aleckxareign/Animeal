import { createClient, SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl !== 'https://your-project-id.supabase.co' &&
    supabaseAnonKey !== 'your_supabase_anon_key_here'
)

const REMEMBER_ME_KEY = 'animeal-remember-me'

function getRememberMePreference(): boolean {
  try {
    return localStorage.getItem(REMEMBER_ME_KEY) !== 'false'
  } catch {
    return true
  }
}

/**
 * Configures whether the current auth session persists across browser restarts
 * (localStorage) or only for the current browser session (sessionStorage).
 */
export function setAuthPersistence(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, remember ? 'true' : 'false')
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
}

export function isAuthPersisted(): boolean {
  return getRememberMePreference()
}

/**
 * Storage adapter supporting both "Remember me" (localStorage) and session-only
 * persistence (sessionStorage) without recreating the Supabase client.
 */
const authStorage = {
  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key) ?? sessionStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (getRememberMePreference()) {
        localStorage.setItem(key, value)
        sessionStorage.removeItem(key)
      } else {
        sessionStorage.setItem(key, value)
        localStorage.removeItem(key)
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  },
  removeItem(key: string): void {
    try {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    } catch {
      // Ignore storage errors
    }
  },
}

/**
 * Singleton Supabase client for browser authentication, database queries, and storage.
 * Gracefully logs a warning if keys are not configured yet so development can continue.
 */
export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        storage: authStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : (createClient(
      'https://placeholder-project.supabase.co',
      'placeholder-anon-key'
    ) as SupabaseClient)

if (!isSupabaseConfigured) {
  console.info(
    'ℹ️ Supabase environment variables not set yet. Running in offline/mock mode.'
  )
}
