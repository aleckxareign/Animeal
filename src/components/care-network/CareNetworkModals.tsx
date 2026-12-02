import { useState } from 'react'
import {
  X,
  Plus,
  KeyRound,
  Copy,
  Check,
  Share2,
  UserPlus,
  RefreshCw,
  ShieldOff,
  Trash2,
  Settings,
  CheckCircle2,
  AlertCircle,
  Loader2,
  PawPrint,
} from 'lucide-react'
import type {
  CareMemberType,
  CareNetwork,
  CareNetworkRole,
  Pet,
} from '../../types'
import {
  CARE_MEMBER_TYPES,
  MEMBER_TYPE_META,
  ROLE_META,
  formatCodeInput,
  shareNetworkInvitation,
  validateInvitationCode,
} from '../../utils/care-network'
import { useToast } from '../../context/ToastContext'
import PetAvatar from '../meal-tracker/PetAvatar'

/* ──────────────────────────────────────────────────────────────────────────
 * 1. CREATE CARE NETWORK MODAL (with Celebration & Generated Code View)
 * ────────────────────────────────────────────────────────────────────────── */
interface CreateNetworkModalProps {
  isOpen: boolean
  defaultName: string
  hasExistingPets: boolean
  onClose: () => void
  onCreate: (input: {
    name: string
    description?: string
    connectExistingPets: boolean
  }) => Promise<{
    ok: boolean
    networkId?: string
    inviteCode?: string
    name?: string
    message?: string
  }>
}

export function CreateNetworkModal({
  isOpen,
  defaultName,
  hasExistingPets,
  onClose,
  onCreate,
}: CreateNetworkModalProps) {
  const { addToast } = useToast()
  const [name, setName] = useState(defaultName)
  const [description, setDescription] = useState('')
  const [connectPets, setConnectPets] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [createdResult, setCreatedResult] = useState<{
    name: string
    code: string
  } | null>(null)
  const [copied, setCopied] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || isSubmitting) return
    setErrorMsg(null)
    setIsSubmitting(true)

    const res = await onCreate({
      name: name.trim(),
      description: description.trim() || undefined,
      connectExistingPets: connectPets,
    })
    setIsSubmitting(false)

    if (!res.ok) {
      setErrorMsg(res.message || 'Failed to create Care Network.')
      return
    }

    if (res.inviteCode) {
      setCreatedResult({
        name: res.name || name.trim(),
        code: res.inviteCode,
      })
      addToast(`Created "${res.name || name.trim()}"!`, 'success')
    } else {
      addToast('Care Network created!', 'success')
      onClose()
    }
  }

  const handleCopy = async () => {
    if (!createdResult) return
    try {
      await navigator.clipboard.writeText(createdResult.code)
      setCopied(true)
      addToast('Invitation code copied to clipboard!', 'success')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      addToast(`Code: ${createdResult.code}`, 'info')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-4" />
        </button>

        {createdResult ? (
          <div className="space-y-5 text-center py-2">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-brand-accent">
              <CheckCircle2 className="size-8" />
            </div>

            <div>
              <h3 className="font-display text-2xl font-extrabold text-foreground">
                Care Network Created Successfully!
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                Your Care Network is ready. Share the invitation code with people
                you want to connect with.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-brand-sage/35 bg-[#eef5ef]/80 dark:bg-[#10261f] p-5 space-y-2">
              <span className="block text-[11px] font-extrabold uppercase tracking-widest text-brand-accent">
                Care Network Invitation Code
              </span>
              <p className="font-mono text-2xl sm:text-3xl font-black tracking-widest text-foreground select-all">
                {createdResult.code}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-sage hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition cursor-pointer"
              >
                {copied ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
                <span>{copied ? 'Copied!' : 'Copy Code'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  shareNetworkInvitation({
                    networkName: createdResult.name,
                    inviteCode: createdResult.code,
                    addToast,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-background hover:bg-muted px-4 py-2.5 text-xs sm:text-sm font-bold text-foreground transition cursor-pointer"
              >
                <Share2 className="size-4 text-brand-accent" />
                <span>Share Invitation</span>
              </button>
            </div>

            <div className="pt-2 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-brand-dark hover:bg-brand-sage py-2.5 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
              >
                Open Network Dashboard
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-sage/15 text-brand-accent">
                <Plus className="size-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-foreground">
                  Create a Care Network
                </h3>
                <p className="text-xs text-muted-foreground">
                  Set up a shared space and generate a unique invitation code
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Care Network Name <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Santos Family Care, Weekend Sitter Group"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Description <span className="font-normal normal-case">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={140}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Daily feeding, checkups, and sitter coordination"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
              />
            </div>

            {hasExistingPets && (
              <label className="flex items-center gap-2.5 rounded-2xl border border-border/80 bg-background/60 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={connectPets}
                  onChange={(e) => setConnectPets(e.target.checked)}
                  className="size-4 rounded accent-brand-sage"
                />
                <span className="text-xs font-semibold text-foreground">
                  Connect my existing pet profiles to this Care Network
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-border px-4 py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || name.trim().length < 2}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-dark hover:bg-brand-sage px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <span>Create Care Network</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────
 * 2. JOIN CARE NETWORK BY INVITE CODE MODAL
 * ────────────────────────────────────────────────────────────────────────── */
interface JoinNetworkModalProps {
  isOpen: boolean
  initialCode?: string
  onClose: () => void
  onJoin: (code: string) => Promise<{
    ok: boolean
    reason?: string
    networkId?: string
    networkName?: string
    message?: string
  }>
}

export function JoinNetworkModal({
  isOpen,
  initialCode = '',
  onClose,
  onJoin,
}: JoinNetworkModalProps) {
  const { addToast } = useToast()
  const [codeInput, setCodeInput] = useState(initialCode)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return

    const check = validateInvitationCode(codeInput)
    if (!check.valid) {
      setErrorMsg(check.error || 'Enter a valid invitation code.')
      return
    }

    setErrorMsg(null)
    setIsSubmitting(true)
    const res = await onJoin(check.normalized)
    setIsSubmitting(false)

    if (!res.ok) {
      setErrorMsg(
        res.message ||
          'Unable to join Care Network. Please check the invitation code.',
      )
      return
    }

    addToast(
      `Joined "${res.networkName || 'Care Network'}"!`,
      'success',
    )
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="relative w-full max-w-md rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-4" />
        </button>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-3 pr-8">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100/80 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
              <KeyRound className="size-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-foreground">
                Join a Care Network
              </h3>
              <p className="text-xs text-muted-foreground">
                Enter an active invitation code to connect and collaborate
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
              Invitation Code
            </label>
            <input
              type="text"
              required
              autoFocus
              value={codeInput}
              onChange={(e) => {
                setCodeInput(formatCodeInput(e.target.value))
                if (errorMsg) setErrorMsg(null)
              }}
              placeholder="Enter Care Network Code"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono text-base font-bold uppercase tracking-wider text-foreground placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
            />
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Codes look like <span className="font-mono font-semibold">ANM-XXXX-XXXX</span>. Spaces are trimmed automatically.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !codeInput.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-sage hover:bg-emerald-700 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Validating...</span>
                </>
              ) : (
                <span>Join Care Network</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────
 * 3. INVITE MEMBER MODAL (Supports All 6 Member Types + Role Permissions)
 * ────────────────────────────────────────────────────────────────────────── */
interface InviteMemberModalProps {
  isOpen: boolean
  network: CareNetwork
  currentUserEmail?: string
  onClose: () => void
  onInvite: (input: {
    networkId: string
    email: string
    name?: string
    role: Exclude<CareNetworkRole, 'owner'>
    memberType: CareMemberType
  }) => Promise<{ ok: boolean; message?: string }>
}

export function InviteMemberModal({
  isOpen,
  network,
  currentUserEmail,
  onClose,
  onInvite,
}: InviteMemberModalProps) {
  const { addToast } = useToast()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [memberType, setMemberType] = useState<CareMemberType>('family_member')
  const [role, setRole] = useState<Exclude<CareNetworkRole, 'owner'>>('member')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)

  if (!isOpen) return null

  const handleSelectMemberType = (nextType: CareMemberType) => {
    setMemberType(nextType)
    setRole(MEMBER_TYPE_META[nextType].suggestedRole)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.')
      return
    }
    if (
      currentUserEmail &&
      cleanEmail === currentUserEmail.trim().toLowerCase()
    ) {
      setErrorMsg('You are already a member of this Care Network.')
      return
    }

    setErrorMsg(null)
    setIsSubmitting(true)
    const res = await onInvite({
      networkId: network.id,
      email: cleanEmail,
      name: name.trim() || undefined,
      role,
      memberType,
    })
    setIsSubmitting(false)

    if (!res.ok) {
      setErrorMsg(res.message || 'Could not send Member Invitation.')
      return
    }

    addToast(`Member Invitation sent to ${cleanEmail}!`, 'success')
    onClose()
  }

  const handleCopyCode = async () => {
    if (!network.inviteCode) return
    try {
      await navigator.clipboard.writeText(network.inviteCode)
      setCopiedCode(true)
      addToast('Invitation code copied to clipboard!', 'success')
      window.setTimeout(() => setCopiedCode(false), 2200)
    } catch {
      addToast(`Code: ${network.inviteCode}`, 'info')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="relative w-full max-w-xl rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto custom-scrollbar">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-3 pr-8 mb-5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-sage/15 text-brand-accent">
            <UserPlus className="size-5" />
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-foreground">
              Invite Member
            </h3>
            <p className="text-xs text-muted-foreground">
              Add family, sitters, veterinarians, or care providers to{' '}
              <strong>{network.name}</strong>
            </p>
          </div>
        </div>

        {/* Quick Code Share Strip */}
        {network.inviteCode && network.inviteCodeStatus === 'active' && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brand-sage/30 bg-[#eef5ef]/70 dark:bg-[#10261f] px-4 py-3">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-accent">
                Quick Join with Network Code
              </span>
              <span className="font-mono text-sm font-extrabold tracking-wider text-foreground">
                {network.inviteCode}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-card border border-border px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted transition cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="size-3.5 text-brand-accent" />
                ) : (
                  <Copy className="size-3.5 text-brand-accent" />
                )}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  shareNetworkInvitation({
                    networkName: network.name,
                    inviteCode: network.inviteCode!,
                    addToast,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
              >
                <Share2 className="size-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Member Email <span className="text-destructive">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (errorMsg) setErrorMsg(null)
                }}
                placeholder="e.g. dr.reyes@vetclinic.ph"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Display Name <span className="font-normal normal-case">(optional)</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dr. Reyes, Ate Maria"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
              />
            </div>
          </div>

          {/* Member Type Selector (6 Supported Types) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
              Member Type
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CARE_MEMBER_TYPES.map((typeKey) => {
                const meta = MEMBER_TYPE_META[typeKey]
                const active = memberType === typeKey
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => handleSelectMemberType(typeKey)}
                    className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                      active
                        ? 'border-brand-sage bg-brand-sage/10 ring-1 ring-brand-sage/30'
                        : 'border-border bg-background/60 hover:bg-muted/60'
                    }`}
                  >
                    <p className="text-xs font-bold text-foreground truncate">
                      {meta.label}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Role & Access Permissions Selector */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
              Assigned Role &amp; Permissions
            </label>
            <div className="space-y-2">
              {(['member', 'admin', 'viewer'] as const).map((roleOption) => {
                const meta = ROLE_META[roleOption]
                const selected = role === roleOption
                return (
                  <button
                    key={roleOption}
                    type="button"
                    onClick={() => setRole(roleOption)}
                    className={`w-full rounded-2xl border p-3 text-left transition cursor-pointer ${
                      selected
                        ? 'border-brand-sage bg-brand-sage/10 ring-1 ring-brand-sage/30'
                        : 'border-border bg-background/50 hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">
                        {meta.label}
                      </span>
                      <span
                        className={`flex size-4 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-brand-sage bg-brand-sage text-white'
                            : 'border-muted-foreground/40'
                        }`}
                      >
                        {selected && <Check className="size-2.5" strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {meta.permissionsSummary}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-dark hover:bg-brand-sage px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <UserPlus className="size-4" />
                  <span>Send Member Invitation</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────
 * 4. NETWORK SETTINGS & INVITATION CODE MANAGEMENT MODAL (Flow E)
 * ────────────────────────────────────────────────────────────────────────── */
interface NetworkSettingsModalProps {
  isOpen: boolean
  network: CareNetwork
  onClose: () => void
  onRegenerateCode: (networkId: string) => Promise<{
    ok: boolean
    inviteCode?: string
    message?: string
  }>
  onRevokeCode: (networkId: string) => Promise<{
    ok: boolean
    message?: string
  }>
  onUpdateDetails: (
    networkId: string,
    updates: { name?: string; description?: string }
  ) => Promise<boolean>
  onDeleteNetwork: (networkId: string) => Promise<boolean>
}

export function NetworkSettingsModal({
  isOpen,
  network,
  onClose,
  onRegenerateCode,
  onRevokeCode,
  onUpdateDetails,
  onDeleteNetwork,
}: NetworkSettingsModalProps) {
  const { addToast } = useToast()
  const [name, setName] = useState(network.name)
  const [description, setDescription] = useState(network.description || '')
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [confirmRegen, setConfirmRegen] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [copied, setCopied] = useState(false)

  if (!isOpen) return null

  const isOwner = network.myRole === 'owner'

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusyAction('save')
    const ok = await onUpdateDetails(network.id, {
      name: name.trim(),
      description: description.trim(),
    })
    setBusyAction(null)
    if (ok) {
      addToast('Care Network settings updated!', 'success')
      onClose()
    } else {
      addToast('Unable to update network settings.', 'error')
    }
  }

  const handleCopy = async () => {
    if (!network.inviteCode) return
    try {
      await navigator.clipboard.writeText(network.inviteCode)
      setCopied(true)
      addToast('Invitation code copied!', 'success')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      addToast(`Code: ${network.inviteCode}`, 'info')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto space-y-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-sage/15 text-brand-accent">
            <Settings className="size-5" />
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-foreground">
              Care Network &amp; Code Settings
            </h3>
            <p className="text-xs text-muted-foreground">
              Manage invitation code security and network details
            </p>
          </div>
        </div>

        {/* Invitation Code Management Box */}
        <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Invitation Code Status
            </span>
            {network.inviteCodeStatus === 'active' && network.inviteCode ? (
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                Active
              </span>
            ) : (
              <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                Revoked
              </span>
            )}
          </div>

          {network.inviteCodeStatus === 'active' && network.inviteCode ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5">
              <span className="font-mono text-lg font-extrabold tracking-widest text-foreground select-all">
                {network.inviteCode}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-lg bg-muted hover:bg-brand-sage hover:text-white px-2.5 py-1.5 text-xs font-bold text-foreground transition cursor-pointer"
                >
                  {copied ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    shareNetworkInvitation({
                      networkName: network.name,
                      inviteCode: network.inviteCode!,
                      addToast,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-sage/12 hover:bg-brand-sage hover:text-white px-2.5 py-1.5 text-xs font-bold text-brand-accent transition cursor-pointer"
                >
                  <Share2 className="size-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground rounded-xl border border-dashed border-border p-3">
              The invitation code is currently revoked. Nobody can join via code
              until you generate a new code below.
            </p>
          )}

          {/* Regenerate / Revoke Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {confirmRegen ? (
              <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/25 p-3 text-xs">
                <span className="font-semibold text-amber-950 dark:text-amber-200">
                  Generate a new code? The previous code will stop working immediately.
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmRegen(false)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1 font-semibold text-muted-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'regen'}
                    onClick={async () => {
                      setBusyAction('regen')
                      const res = await onRegenerateCode(network.id)
                      setBusyAction(null)
                      setConfirmRegen(false)
                      if (res.ok) {
                        addToast(
                          `New invitation code generated: ${res.inviteCode || ''}`,
                          'success',
                        )
                      } else {
                        addToast(
                          res.message || 'Could not regenerate code.',
                          'error',
                        )
                      }
                    }}
                    className="rounded-lg bg-brand-sage px-3 py-1 font-bold text-white cursor-pointer"
                  >
                    {busyAction === 'regen' ? 'Generating...' : 'Confirm'}
                  </button>
                </div>
              </div>
            ) : confirmRevoke ? (
              <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs">
                <span className="font-semibold text-destructive">
                  Revoke active code? New members will not be able to join via code.
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmRevoke(false)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1 font-semibold text-muted-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'revoke'}
                    onClick={async () => {
                      setBusyAction('revoke')
                      const res = await onRevokeCode(network.id)
                      setBusyAction(null)
                      setConfirmRevoke(false)
                      if (res.ok) {
                        addToast('Invitation code revoked.', 'info')
                      } else {
                        addToast(res.message || 'Could not revoke code.', 'error')
                      }
                    }}
                    className="rounded-lg bg-destructive px-3 py-1 font-bold text-white cursor-pointer"
                  >
                    {busyAction === 'revoke' ? 'Revoking...' : 'Revoke Code'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmRegen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-muted px-3 py-2 text-xs font-bold text-foreground transition cursor-pointer"
                >
                  <RefreshCw className="size-3.5 text-brand-accent" />
                  <span>
                    {network.inviteCodeStatus === 'revoked'
                      ? 'Generate New Code'
                      : 'Regenerate Code'}
                  </span>
                </button>

                {network.inviteCodeStatus === 'active' && network.inviteCode && (
                  <button
                    type="button"
                    onClick={() => setConfirmRevoke(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:border-destructive/40 hover:text-destructive px-3 py-2 text-xs font-bold text-muted-foreground transition cursor-pointer"
                  >
                    <ShieldOff className="size-3.5" />
                    <span>Revoke Code</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Network Name & Description Form */}
        <form onSubmit={handleSaveDetails} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
              Network Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shared care coordination details"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
            {isOwner ? (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-muted-foreground cursor-pointer"
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'delete'}
                    onClick={async () => {
                      setBusyAction('delete')
                      const ok = await onDeleteNetwork(network.id)
                      setBusyAction(null)
                      if (ok) {
                        addToast(`Deleted "${network.name}".`, 'info')
                        onClose()
                      }
                    }}
                    className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-destructive hover:underline cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                  <span>Delete Network</span>
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={busyAction === 'save'}
                className="rounded-xl bg-brand-dark hover:bg-brand-sage px-4 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer"
              >
                {busyAction === 'save' ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────
 * 5. CONNECT PETS TO NETWORK MODAL
 * ────────────────────────────────────────────────────────────────────────── */
interface ConnectPetsModalProps {
  isOpen: boolean
  network: CareNetwork
  manageablePets: Pet[]
  onClose: () => void
  onSavePets: (networkId: string, petIds: string[]) => Promise<boolean>
}

export function ConnectPetsModal({
  isOpen,
  network,
  manageablePets,
  onClose,
  onSavePets,
}: ConnectPetsModalProps) {
  const { addToast } = useToast()
  const [selectedIds, setSelectedIds] = useState<string[]>(network.petIds)
  const [isSaving, setIsSaving] = useState(false)

  if (!isOpen) return null

  const togglePet = (petId: string) => {
    setSelectedIds((prev) =>
      prev.includes(petId)
        ? prev.filter((id) => id !== petId)
        : [...prev, petId],
    )
  }

  const handleSave = async () => {
    setIsSaving(true)
    const ok = await onSavePets(network.id, selectedIds)
    setIsSaving(false)
    if (ok) {
      addToast('Updated connected pets for this Care Network!', 'success')
      onClose()
    } else {
      addToast('Could not update connected pets.', 'error')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="relative w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-sage/15 text-brand-accent">
            <PawPrint className="size-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              Connected Pets
            </h3>
            <p className="text-xs text-muted-foreground">
              Choose which pets are shared inside <strong>{network.name}</strong>
            </p>
          </div>
        </div>

        {manageablePets.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
            You do not have any pet profiles yet. Create a pet in Meal Tracker
            first to connect it to this Care Network.
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
            {manageablePets.map((pet) => {
              const checked = selectedIds.includes(pet.id)
              return (
                <label
                  key={pet.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 cursor-pointer transition ${
                    checked
                      ? 'border-brand-sage bg-brand-sage/10'
                      : 'border-border bg-background/50 hover:bg-muted/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PetAvatar
                      avatarUrl={pet.avatarUrl}
                      avatarEmoji={pet.avatarEmoji}
                      species={pet.species}
                      name={pet.name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">
                        {pet.name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate capitalize">
                        {pet.species} · {pet.breed || 'Mixed'} ({pet.weight} kg)
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePet(pet.id)}
                    className="size-4 rounded accent-brand-sage"
                  />
                </label>
              )
            })}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving || manageablePets.length === 0}
            onClick={handleSave}
            className="rounded-xl bg-brand-sage hover:bg-emerald-700 px-5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Pet Access'}
          </button>
        </div>
      </div>
    </div>
  )
}
