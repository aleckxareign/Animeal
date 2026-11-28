import { supabase, isSupabaseConfigured, setAuthPersistence } from '../lib/supabase'
import type { User, Session, AuthError, AuthChangeEvent } from '@supabase/supabase-js'

export type AuthResponse = {
  user: User | null
  session: Session | null
  error: AuthError | Error | null
}

export type ProfileData = {
  id: string
  email: string
  fullName?: string
  avatarUrl?: string
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Maps raw Supabase Auth errors into clear, actionable user-facing messages.
 */
export function formatAuthError(
  error: AuthError | Error | null,
  action: 'signin' | 'signup' | 'google' | 'reset' | 'update_password'
): Error | null {
  if (!error) return null

  const rawMsg = error.message || 'Authentication failed.'
  const lower = rawMsg.toLowerCase()
  const code = 'code' in error && typeof error.code === 'string' ? error.code.toLowerCase() : ''

  if (code === 'captcha_failed' || lower.includes('captcha')) {
    return new Error(
      'Supabase Captcha protection blocked this request. Go to Supabase Dashboard -> Authentication -> Attack Protection, toggle OFF "Enable Captcha protection", click Save, and try again.'
    )
  }

  if (lower.includes('invalid login credentials') || code === 'invalid_credentials') {
    return new Error(
      'Incorrect email or password. If you originally registered with Google, use "Sign in with Google" or click "Forgot password?" to set a password for your email.'
    )
  }

  if (lower.includes('email not confirmed') || code === 'email_not_confirmed') {
    return new Error(
      'Email is not confirmed yet. Check your inbox for the confirmation link (or disable "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email).'
    )
  }

  if (
    lower.includes('user already registered') ||
    lower.includes('already been registered') ||
    code === 'user_already_exists'
  ) {
    return new Error(
      'An account with this email already exists. Try signing in with your password, clicking "Forgot password?", or using "Sign in with Google".'
    )
  }

  if (lower.includes('rate limit') || code === 'over_email_send_rate_limit') {
    return new Error(
      'Supabase email rate limit reached. Wait a few minutes or disable "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email.'
    )
  }

  if (
    lower.includes('password should be at least') ||
    lower.includes('weak password') ||
    code === 'weak_password'
  ) {
    return new Error('Password must be at least 6 characters long.')
  }

  if (
    action === 'google' &&
    (lower.includes('provider is not enabled') || lower.includes('unsupported provider'))
  ) {
    return new Error(
      'Google Sign-In is not enabled yet in Supabase. Go to Supabase Dashboard -> Authentication -> Providers -> Google, toggle it ON, and save your Google Client ID & Secret.'
    )
  }

  if (action === 'signup' && lower.includes('signups not allowed')) {
    return new Error(
      'New user signups are currently disabled in Supabase Dashboard -> Authentication -> Providers -> Email.'
    )
  }

  return error instanceof Error ? error : new Error(rawMsg)
}

/**
 * Service for Supabase Authentication operations.
 * Handles user sign-up, sign-in, sign-out, password reset, session restoration,
 * and user profile synchronization.
 */
export const supabaseAuth = {
  /**
   * Register a new user with email and password
   */
  async signUp(email: string, password: string, fullName?: string): Promise<AuthResponse> {
    if (!isSupabaseConfigured) {
      return {
        user: null,
        session: null,
        error: new Error('Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'),
      }
    }

    const cleanEmail = normalizeEmail(email)
    const cleanName = fullName?.trim() || cleanEmail.split('@')[0]
    setAuthPersistence(true)

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: cleanName,
          avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanEmail)}`,
        },
      },
    })

    if (error) {
      return {
        user: null,
        session: null,
        error: formatAuthError(error, 'signup'),
      }
    }

    // Supabase returns a user with empty identities (and no error) when email confirmation is ON
    // and the email is already registered (via password or Google OAuth).
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        user: null,
        session: null,
        error: new Error(
          'An account with this email already exists. Try signing in with your password, clicking "Forgot password?", or using "Sign in with Google".'
        ),
      }
    }

    return {
      user: data.user,
      session: data.session,
      error: null,
    }
  },

  /**
   * Sign in an existing user with email and password
   */
  async signIn(email: string, password: string, rememberMe = true): Promise<AuthResponse> {
    if (!isSupabaseConfigured) {
      return {
        user: null,
        session: null,
        error: new Error('Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'),
      }
    }

    const cleanEmail = normalizeEmail(email)
    setAuthPersistence(rememberMe)

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    })

    return {
      user: data.user,
      session: data.session,
      error: formatAuthError(error, 'signin'),
    }
  },

  /**
   * Send a password reset email via Supabase Auth
   */
  async resetPasswordForEmail(email: string): Promise<{ error: Error | null }> {
    if (!isSupabaseConfigured) {
      return {
        error: new Error('Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'),
      }
    }

    const cleanEmail = normalizeEmail(email)
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/login?type=recovery`,
    })

    return { error: formatAuthError(error, 'reset') }
  },

  /**
   * Update the currently authenticated (or recovery-session) user's password
   */
  async updatePassword(newPassword: string): Promise<{ error: Error | null }> {
    if (!isSupabaseConfigured) {
      return {
        error: new Error('Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'),
      }
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword })
    return { error: formatAuthError(error, 'update_password') }
  },

  /**
   * Sign in or Sign up with Google OAuth via Supabase
   * Works for both existing users (Sign In) and new users (Sign Up)
   */
  async signInWithGoogle(): Promise<{ error: AuthError | Error | null }> {
    if (!isSupabaseConfigured) {
      return {
        error: new Error(
          'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'
        ),
      }
    }

    setAuthPersistence(true)
    const redirectTo = `${window.location.origin}/`

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    })

    return { error: formatAuthError(error, 'google') }
  },

  /**
   * Sign in using a Google ID token from Google Identity Services (GIS).
   * Runs client-side so the prompt appears directly on https://animeal-livid.vercel.app,
   * completely avoiding the raw Supabase URL screen.
   */
  async signInWithGoogleIdToken(idToken: string, nonce?: string): Promise<AuthResponse> {
    if (!isSupabaseConfigured) {
      return {
        user: null,
        session: null,
        error: new Error(
          'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'
        ),
      }
    }

    setAuthPersistence(true)
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      nonce: nonce || undefined,
    })

    return {
      user: data.user,
      session: data.session,
      error: formatAuthError(error, 'google'),
    }
  },

  /**
   * Sign out the active user session
   */
  async signOut(): Promise<{ error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { error: null }
    }

    const { error } = await supabase.auth.signOut()
    return { error }
  },

  /**
   * Get the current active session
   */
  async getSession(): Promise<Session | null> {
    if (!isSupabaseConfigured) return null
    const { data } = await supabase.auth.getSession()
    return data.session
  },

  /**
   * Get the currently logged-in user
   */
  async getUser(): Promise<User | null> {
    if (!isSupabaseConfigured) return null
    const { data } = await supabase.auth.getUser()
    return data.user
  },

  /**
   * Subscribe to Supabase auth state transitions (SIGNED_IN, SIGNED_OUT, PASSWORD_RECOVERY, TOKEN_REFRESHED)
   */
  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: Session | null, user: User | null) => void
  ) {
    if (!isSupabaseConfigured) {
      return { unsubscribe: () => {} }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      callback(event, session, session?.user ?? null)
    })

    return {
      unsubscribe: () => subscription.unsubscribe(),
    }
  },

  /**
   * Fetch user profile from public.profiles
   */
  async getProfile(userId: string): Promise<ProfileData | null> {
    if (!isSupabaseConfigured) return null
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error || !data) return null
      return {
        id: data.id,
        email: data.email,
        fullName: data.full_name,
        avatarUrl: data.avatar_url,
      }
    } catch {
      return null
    }
  },
}

/**
 * Generate a cryptographically secure random nonce and its SHA-256 hash.
 * Used for Google Identity Services: Google receives the hashed nonce,
 * while Supabase receives the raw nonce to verify against the ID token claim.
 */
export async function generateNonce(): Promise<{ rawNonce: string; hashedNonce: string }> {
  try {
    const rawNonce = crypto.randomUUID()
    const encoder = new TextEncoder()
    const encodedNonce = encoder.encode(rawNonce)
    const hashBuffer = await crypto.subtle.digest('SHA-256', encodedNonce)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    const hashedNonce = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
    return { rawNonce, hashedNonce }
  } catch (e) {
    console.warn('Nonce generation fallback triggered:', e)
    const rawNonce = Math.random().toString(36).substring(2) + Date.now().toString(36)
    return { rawNonce, hashedNonce: rawNonce }
  }
}
