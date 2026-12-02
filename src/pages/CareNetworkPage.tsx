import { useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Users,
  UserPlus,
  Utensils,
  Droplets,
  Scale,
  CheckCircle2,
  Copy,
  Check,
  Trash2,
  Activity,
  ShieldCheck,
  ArrowRight,
  Mail,
  RefreshCw,
  LogOut,
  X,
  Clock,
  Plus,
  KeyRound,
  Share2,
  Settings,
  ShieldOff,
  Loader2,
  AlertCircle,
  PawPrint,
  Database,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { timeAgo } from '../utils/formatters'
import {
  CARE_MEMBER_TYPES,
  MEMBER_TYPE_META,
  ROLE_META,
  formatCodeInput,
  scopeDataToNetwork,
  shareNetworkInvitation,
  validateInvitationCode,
} from '../utils/care-network'
import PetAvatar from '../components/meal-tracker/PetAvatar'
import CareNetworkSelector from '../components/care-network/CareNetworkSelector'
import {
  CreateNetworkModal,
  JoinNetworkModal,
  InviteMemberModal,
  NetworkSettingsModal,
  ConnectPetsModal,
} from '../components/care-network/CareNetworkModals'
import type { CareMemberType, CareNetworkRole } from '../types'

type ActivityFilter = 'all' | 'meal' | 'water' | 'weight' | 'task'

export default function CareNetworkPage() {
  const {
    pets,
    setActivePet,
    careNetworks,
    activeNetwork,
    careNetworksLoading,
    careNetworkMigrationNeeded,
    incomingInvites,
    selectCareNetwork,
    createCareNetwork,
    joinCareNetworkByCode,
    regenerateNetworkCode,
    revokeNetworkCode,
    updateCareNetworkDetails,
    deleteCareNetwork,
    inviteNetworkMember,
    updateNetworkMember,
    removeNetworkMember,
    acceptIncomingInvite,
    declineIncomingInvite,
    leaveCareNetwork,
    syncNetworkPets,
    refreshCareNetwork,
    getRecentActivity,
    canEditPet,
    canLogCareForPet,
  } = useApp()
  const { user } = useAuth()
  const { addToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const codeFromUrl = searchParams.get('code')?.trim() || ''

  const defaultNetworkName = user?.fullName
    ? `${user.fullName.split(' ')[0]}'s Care Network`
    : 'My Care Network'

  // Entry Experience (0-network) Form States
  const [entryCreateName, setEntryCreateName] = useState(defaultNetworkName)
  const [entryConnectPets, setEntryConnectPets] = useState(true)
  const [isEntryCreating, setIsEntryCreating] = useState(false)
  const [entryCreateError, setEntryCreateError] = useState<string | null>(null)

  const [entryJoinCode, setEntryJoinCode] = useState(() =>
    codeFromUrl ? formatCodeInput(codeFromUrl) : '',
  )
  const [isEntryJoining, setIsEntryJoining] = useState(false)
  const [entryJoinError, setEntryJoinError] = useState<string | null>(null)

  // Newly created celebration banner state
  const [justCreatedBanner, setJustCreatedBanner] = useState<{
    networkName: string
    inviteCode: string
  } | null>(null)
  const [copiedCreatedCode, setCopiedCreatedCode] = useState(false)

  // Dashboard Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false)
  const [isInviteMemberOpen, setIsInviteMemberOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isConnectPetsOpen, setIsConnectPetsOpen] = useState(false)

  // Dashboard Action States
  const [copiedOverviewCode, setCopiedOverviewCode] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [processingInviteId, setProcessingInviteId] = useState<string | null>(null)
  const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState<string | null>(null)
  const [confirmLeaveNetwork, setConfirmLeaveNetwork] = useState(false)

  // Activity Feed Filters
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all')
  const [activityPetFilter, setActivityPetFilter] = useState<string>('all')

  const ownManageablePets = useMemo(
    () => pets.filter((p) => !p.isShared || canEditPet(p)),
    [pets, canEditPet],
  )

  const allActivities = getRecentActivity(undefined, 60)

  const { networkPets, networkActivities } = useMemo(
    () => scopeDataToNetwork(activeNetwork, pets, allActivities),
    [activeNetwork, pets, allActivities],
  )

  const filteredActivities = useMemo(() => {
    return networkActivities.filter((act) => {
      if (activityFilter !== 'all' && act.kind !== activityFilter) return false
      if (activityPetFilter !== 'all' && act.petId !== activityPetFilter) {
        return false
      }
      return true
    })
  }, [networkActivities, activityFilter, activityPetFilter])

  const activeMembers = useMemo(
    () =>
      activeNetwork
        ? activeNetwork.members.filter((m) => m.status === 'active')
        : [],
    [activeNetwork],
  )

  const pendingMembers = useMemo(
    () =>
      activeNetwork
        ? activeNetwork.members.filter((m) => m.status === 'invited')
        : [],
    [activeNetwork],
  )

  const canManageActiveNetwork = Boolean(
    activeNetwork && ROLE_META[activeNetwork.myRole].canManageNetwork,
  )

  const handleManualSync = async () => {
    setIsSyncing(true)
    await refreshCareNetwork()
    setIsSyncing(false)
    addToast('Care Network synchronized.', 'info')
  }

  const handleEntryCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = entryCreateName.trim() || defaultNetworkName
    if (clean.length < 2 || isEntryCreating) return

    setEntryCreateError(null)
    setIsEntryCreating(true)
    const res = await createCareNetwork({
      name: clean,
      connectExistingPets: entryConnectPets,
    })
    setIsEntryCreating(false)

    if (!res.ok) {
      setEntryCreateError(res.message || 'Unable to create Care Network.')
      return
    }

    if (res.inviteCode) {
      setJustCreatedBanner({
        networkName: res.name || clean,
        inviteCode: res.inviteCode,
      })
    }
    addToast(`Created "${res.name || clean}"!`, 'success')
  }

  const handleEntryJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isEntryJoining) return

    const check = validateInvitationCode(entryJoinCode)
    if (!check.valid) {
      setEntryJoinError(check.error || 'Enter a valid invitation code.')
      return
    }

    setEntryJoinError(null)
    setIsEntryJoining(true)
    const res = await joinCareNetworkByCode(check.normalized)
    setIsEntryJoining(false)

    if (!res.ok) {
      setEntryJoinError(
        res.message ||
          'Invitation code not found. Please double-check and try again.',
      )
      return
    }

    if (codeFromUrl) {
      setSearchParams({}, { replace: true })
    }
    setEntryJoinCode('')
    addToast(`Joined "${res.networkName || 'Care Network'}"!`, 'success')
  }

  const handleAcceptEmailInvite = async (inviteId: string) => {
    setProcessingInviteId(inviteId)
    const res = await acceptIncomingInvite(inviteId)
    setProcessingInviteId(null)
    if (res.ok) {
      addToast(res.message, 'success')
    } else {
      addToast(res.message, 'warning')
    }
  }

  const handleDeclineEmailInvite = async (inviteId: string) => {
    setProcessingInviteId(inviteId)
    await declineIncomingInvite(inviteId)
    setProcessingInviteId(null)
    addToast('Member Invitation declined.', 'info')
  }

  const handleCopyCode = async (
    code: string,
    setFlag: (val: boolean) => void,
  ) => {
    try {
      await navigator.clipboard.writeText(code)
      setFlag(true)
      addToast(`Invitation code ${code} copied to clipboard!`, 'success')
      window.setTimeout(() => setFlag(false), 2200)
    } catch {
      addToast(`Invitation code: ${code}`, 'info')
    }
  }

  const renderActivityIcon = (kind: 'meal' | 'water' | 'weight' | 'task') => {
    switch (kind) {
      case 'water':
        return <Droplets className="size-4 text-cyan-600 dark:text-cyan-300" />
      case 'weight':
        return <Scale className="size-4 text-amber-600 dark:text-amber-300" />
      case 'task':
        return (
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-300" />
        )
      case 'meal':
      default:
        return <Utensils className="size-4 text-brand-accent" />
    }
  }

  /* ────────────────────────────────────────────────────────────────────────
   * LOADING SKELETON STATE
   * ──────────────────────────────────────────────────────────────────────── */
  if (careNetworksLoading) {
    return (
      <div className="min-h-screen bg-background/40 dark:bg-background py-12 px-4 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="h-8 w-36 rounded-full bg-muted animate-pulse" />
          <div className="h-10 w-80 max-w-full rounded-2xl bg-muted animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
            <div className="h-72 rounded-3xl border border-border/70 bg-card animate-pulse" />
            <div className="h-72 rounded-3xl border border-border/70 bg-card animate-pulse" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background/40 dark:bg-background py-10 px-4 sm:px-8 lg:px-12 transition-colors">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* ── Top Header Area ── */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-sage/25 bg-brand-sage/10 dark:bg-brand-sage/20 px-3.5 py-1 text-xs font-bold text-brand-accent mb-3">
              <Users className="size-3.5" />
              <span>Care Network</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-foreground tracking-tight leading-tight">
              Shared Pet Care Management
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2.5 leading-relaxed">
              Bring everyone involved in your pet&apos;s care together. Coordinate
              feeding schedules, share health updates, manage responsibilities,
              and keep every authorized member connected in one place.
            </p>
          </div>

          {/* Right Header Controls: Network Selector + Actions when user belongs to >= 1 network */}
          {activeNetwork ? (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <CareNetworkSelector
                networks={careNetworks}
                activeNetwork={activeNetwork}
                onSelectNetwork={(id) => {
                  selectCareNetwork(id)
                  setActivityPetFilter('all')
                  setConfirmLeaveNetwork(false)
                }}
                onOpenCreate={() => setIsCreateModalOpen(true)}
                onOpenJoin={() => setIsJoinModalOpen(true)}
              />

              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                title="Synchronize Care Network"
                className="inline-flex items-center justify-center size-10 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`size-4 ${isSyncing ? 'animate-spin' : ''}`}
                />
              </button>

              {canManageActiveNetwork && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    title="Care Network & Code Settings"
                    aria-label="Care Network & Code Settings"
                    className="inline-flex items-center justify-center size-10 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                  >
                    <Settings className="size-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsInviteMemberOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-dark hover:bg-brand-sage px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
                  >
                    <UserPlus className="size-4" />
                    <span>Invite Member</span>
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>

        {/* ── Subtle Supabase Migration Notice (only if SQL tables not yet applied in Supabase Dashboard) ── */}
        {careNetworkMigrationNeeded && (
          <div className="rounded-2xl border border-amber-300/70 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-amber-950 dark:text-amber-200">
              <Database className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                <strong>Supabase SQL Migration Ready:</strong> Run{' '}
                <code className="font-mono font-bold">supabase/schema.sql</code>{' '}
                in your Supabase SQL Editor to enable full PostgreSQL RLS
                enforcement across accounts (server bridge is currently active).
              </span>
            </div>
          </div>
        )}

        {/* ── Pending Incoming Member Invitations (Shown for both 0-network and active-network users) ── */}
        {incomingInvites.length > 0 && (
          <div className="rounded-3xl border border-brand-sage/40 bg-card p-5 sm:p-6 shadow-xs space-y-4 animate-fade-in">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-sage/15 text-brand-accent">
                <Mail className="size-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Pending Member Invitations ({incomingInvites.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Care Networks that invited {user?.email || 'your account'} to
                  join
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {incomingInvites.map((inv) => {
                const roleMeta = ROLE_META[inv.role] || ROLE_META.member
                const typeMeta =
                  MEMBER_TYPE_META[inv.memberType] ||
                  MEMBER_TYPE_META.family_member
                const busy = processingInviteId === inv.id
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/70 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-foreground truncate">
                          {inv.networkName}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.2 text-[10px] font-bold ${typeMeta.badgeCls}`}
                        >
                          {typeMeta.shortLabel}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.2 text-[10px] font-bold ${roleMeta.badgeCls}`}
                        >
                          {roleMeta.shortLabel}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Invited by <strong>{inv.invitedBy}</strong> ·{' '}
                        {timeAgo(inv.invitedAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeclineEmailInvite(inv.id)}
                        className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-muted-foreground hover:text-foreground transition cursor-pointer"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAcceptEmailInvite(inv.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                      >
                        <Check className="size-3.5" />
                        <span>Accept</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
         * ENTRY EXPERIENCE: FIRST-TIME USER WITHOUT A CARE NETWORK (Section 4)
         * ════════════════════════════════════════════════════════════════════ */}
        {!activeNetwork ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch pt-1">
            {/* OPTION A: CREATE A CARE NETWORK */}
            <div className="flex flex-col justify-between rounded-3xl border border-border/85 bg-card p-6 sm:p-8 shadow-xs">
              <div className="space-y-4">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-[#164040] text-white shadow-xs">
                  <Plus className="size-6" />
                </div>

                <div>
                  <span className="inline-block rounded-full bg-brand-sage/12 px-2.5 py-0.5 text-[11px] font-bold text-brand-accent mb-2">
                    Start Fresh
                  </span>
                  <h2 className="font-display text-2xl font-extrabold text-foreground">
                    Create a Care Network
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Start a shared space for everyone involved in your pet&apos;s
                    care. Manage members, coordinate responsibilities, and keep
                    important pet information connected.
                  </p>
                </div>

                {entryCreateError && (
                  <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <span>{entryCreateError}</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleEntryCreate} className="mt-6 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Care Network Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={entryCreateName}
                    onChange={(e) => {
                      setEntryCreateName(e.target.value)
                      if (entryCreateError) setEntryCreateError(null)
                    }}
                    placeholder="e.g. Santos Family Care Network"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
                  />
                </div>

                {pets.length > 0 && (
                  <label className="flex items-center gap-2.5 rounded-xl border border-border/75 bg-background/50 px-3.5 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={entryConnectPets}
                      onChange={(e) => setEntryConnectPets(e.target.checked)}
                      className="size-4 rounded accent-brand-sage"
                    />
                    <span className="text-xs font-semibold text-foreground">
                      Connect my {pets.length} existing{' '}
                      {pets.length === 1 ? 'pet' : 'pets'} automatically
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={isEntryCreating || entryCreateName.trim().length < 2}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-dark hover:bg-brand-sage px-5 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] cursor-pointer disabled:opacity-50"
                >
                  {isEntryCreating ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Creating Care Network...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="size-4" />
                      <span>Create Care Network</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* OPTION B: JOIN A CARE NETWORK */}
            <div className="flex flex-col justify-between rounded-3xl border border-border/85 bg-card p-6 sm:p-8 shadow-xs">
              <div className="space-y-4">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-amber-100/90 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 shadow-2xs">
                  <KeyRound className="size-6" />
                </div>

                <div>
                  <span className="inline-block rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 mb-2">
                    Have an Invite Code?
                  </span>
                  <h2 className="font-display text-2xl font-extrabold text-foreground">
                    Join a Care Network
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Already have a Care Network? Enter its invitation code to
                    connect with an existing group and collaborate on pet care.
                  </p>
                </div>

                {entryJoinError && (
                  <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <span>{entryJoinError}</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleEntryJoin} className="mt-6 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Invitation Code
                  </label>
                  <input
                    type="text"
                    required
                    value={entryJoinCode}
                    onChange={(e) => {
                      setEntryJoinCode(formatCodeInput(e.target.value))
                      if (entryJoinError) setEntryJoinError(null)
                    }}
                    placeholder="Enter Care Network Code"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono text-base font-bold uppercase tracking-wider text-foreground placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
                  />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Spaces are trimmed and codes are formatted automatically.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isEntryJoining || !entryJoinCode.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-sage hover:bg-emerald-700 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] cursor-pointer disabled:opacity-50"
                >
                  {isEntryJoining ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Joining Care Network...</span>
                    </>
                  ) : (
                    <>
                      <ArrowRight className="size-4" />
                      <span>Join Care Network</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* ════════════════════════════════════════════════════════════════════
           * ACTIVE CARE NETWORK DASHBOARD (Sections 6 & 7)
           * ════════════════════════════════════════════════════════════════════ */
          <>
            {/* Newly Created Celebration Banner (Section 6) */}
            {justCreatedBanner && (
              <div className="relative rounded-3xl border-2 border-brand-sage/45 bg-[#eef5ef]/90 dark:bg-[#10261f] p-6 sm:p-7 shadow-sm animate-fade-in">
                <button
                  type="button"
                  onClick={() => setJustCreatedBanner(null)}
                  aria-label="Dismiss banner"
                  className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10 hover:text-foreground cursor-pointer"
                >
                  <X className="size-4" />
                </button>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-1.5 pr-6">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-sage text-white px-3 py-0.5 text-[11px] font-bold">
                      <CheckCircle2 className="size-3.5" />
                      <span>Care Network Created Successfully!</span>
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-foreground">
                      {justCreatedBanner.networkName} is ready
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Your Care Network is ready. Share the invitation code with
                      people you want to connect with.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand-sage/30 bg-card px-4 py-3 shadow-2xs shrink-0">
                    <div>
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-brand-accent">
                        Care Network Invitation Code
                      </span>
                      <span className="font-mono text-xl font-black tracking-widest text-foreground select-all">
                        {justCreatedBanner.inviteCode}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyCode(
                            justCreatedBanner.inviteCode,
                            setCopiedCreatedCode,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
                      >
                        {copiedCreatedCode ? (
                          <Check className="size-3.5" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        <span>{copiedCreatedCode ? 'Copied' : 'Copy Code'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          shareNetworkInvitation({
                            networkName: justCreatedBanner.networkName,
                            inviteCode: justCreatedBanner.inviteCode,
                            addToast,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-bold text-foreground transition cursor-pointer"
                      >
                        <Share2 className="size-3.5 text-brand-accent" />
                        <span>Share Invitation</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* URL Code Prompt if visiting /care-network?code=... while already in another network */}
            {codeFromUrl &&
              activeNetwork.inviteCode?.toUpperCase() !==
                codeFromUrl.toUpperCase() && (
                <div className="rounded-3xl border border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/25 p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-800 dark:text-amber-300">
                      <KeyRound className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        Join Care Network with code{' '}
                        <span className="font-mono">{codeFromUrl.toUpperCase()}</span>?
                      </p>
                      <p className="text-xs text-muted-foreground">
                        You opened a Care Network invitation link.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSearchParams({}, { replace: true })}
                      className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await joinCareNetworkByCode(codeFromUrl)
                        setSearchParams({}, { replace: true })
                        if (res.ok) {
                          addToast(
                            `Joined "${res.networkName || 'Care Network'}"!`,
                            'success',
                          )
                        } else {
                          addToast(
                            res.message || 'Unable to join with that code.',
                            'warning',
                          )
                        }
                      }}
                      className="rounded-xl bg-brand-sage hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Join Care Network
                    </button>
                  </div>
                </div>
              )}

            {/* ── SECTION 1: Network Overview & Shared Pet Management + Member Management ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (7 cols): A. Network Overview + C. Shared Pet Management */}
              <div className="lg:col-span-7 space-y-6">
                {/* A. Network Overview Card */}
                <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className="flex size-12 shrink-0 items-center justify-center rounded-2xl text-white font-display font-bold text-base shadow-xs"
                        style={{
                          backgroundColor:
                            activeNetwork.avatarColor || '#164040',
                        }}
                      >
                        {activeNetwork.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-2xl font-bold text-foreground truncate">
                            {activeNetwork.name}
                          </h2>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                              ROLE_META[activeNetwork.myRole].badgeCls
                            }`}
                          >
                            {ROLE_META[activeNetwork.myRole].label}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                          {activeNetwork.description ||
                            `Managed by ${activeNetwork.ownerName} · Shared pet care workspace`}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 dark:bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300 shrink-0">
                      <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Synced</span>
                    </span>
                  </div>

                  {/* Overview KPI Pills */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-border/75 bg-background/60 p-3.5">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Network Owner
                      </span>
                      <p className="mt-1 text-sm font-bold text-foreground truncate">
                        {activeNetwork.ownerName}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-border/75 bg-background/60 p-3.5">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Members
                      </span>
                      <p className="mt-1 text-sm font-bold text-foreground">
                        {activeNetwork.memberCount}{' '}
                        {activeNetwork.memberCount === 1 ? 'Member' : 'Members'}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-border/75 bg-background/60 p-3.5">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Connected Pets
                      </span>
                      <p className="mt-1 text-sm font-bold text-foreground">
                        {networkPets.length}{' '}
                        {networkPets.length === 1 ? 'Pet' : 'Pets'}
                      </p>
                    </div>
                  </div>

                  {/* Invitation Code Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-sage/30 bg-[#eef5ef]/75 dark:bg-[#10261f] p-4">
                    <div>
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-brand-accent">
                        Care Network Invitation Code
                      </span>
                      {activeNetwork.inviteCode &&
                      activeNetwork.inviteCodeStatus === 'active' ? (
                        <span className="font-mono text-lg font-black tracking-widest text-foreground select-all">
                          {activeNetwork.inviteCode}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mt-0.5">
                          <ShieldOff className="size-3.5 text-amber-600 dark:text-amber-400" />
                          Invitation code revoked
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeNetwork.inviteCode &&
                        activeNetwork.inviteCodeStatus === 'active' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyCode(
                                  activeNetwork.inviteCode!,
                                  setCopiedOverviewCode,
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-card border border-border px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted transition cursor-pointer"
                            >
                              {copiedOverviewCode ? (
                                <Check className="size-3.5 text-brand-accent" />
                              ) : (
                                <Copy className="size-3.5 text-brand-accent" />
                              )}
                              <span>
                                {copiedOverviewCode ? 'Copied' : 'Copy Code'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                shareNetworkInvitation({
                                  networkName: activeNetwork.name,
                                  inviteCode: activeNetwork.inviteCode!,
                                  addToast,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
                            >
                              <Share2 className="size-3.5" />
                              <span>Share Invitation</span>
                            </button>
                          </>
                        )}

                      {canManageActiveNetwork && (
                        <button
                          type="button"
                          onClick={() => setIsSettingsOpen(true)}
                          className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-muted-foreground hover:text-foreground transition cursor-pointer"
                        >
                          <Settings className="size-3.5" />
                          <span>Manage Code</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Leave Network Action for Non-Owner Members */}
                  {activeNetwork.myRole !== 'owner' && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70 text-xs">
                      <span className="text-muted-foreground">
                        Your permissions:{' '}
                        <strong>
                          {ROLE_META[activeNetwork.myRole].permissionsSummary}
                        </strong>
                      </span>
                      {confirmLeaveNetwork ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmLeaveNetwork(false)}
                            className="rounded-lg border border-border px-2.5 py-1 font-semibold text-muted-foreground cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setConfirmLeaveNetwork(false)
                              const ok = await leaveCareNetwork(
                                activeNetwork.id,
                              )
                              if (ok) {
                                addToast(
                                  `Left "${activeNetwork.name}".`,
                                  'info',
                                )
                              }
                            }}
                            className="rounded-lg bg-destructive px-3 py-1 font-bold text-white cursor-pointer"
                          >
                            Confirm Leave
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmLeaveNetwork(true)}
                          className="inline-flex items-center gap-1 font-bold text-muted-foreground hover:text-destructive shrink-0 cursor-pointer"
                        >
                          <LogOut className="size-3.5" />
                          <span>Leave Network</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* C. Shared Pet Management Card */}
                <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl font-bold text-foreground">
                        Connected Pets ({networkPets.length})
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Pets shared exclusively within{' '}
                        <strong>{activeNetwork.name}</strong>
                      </p>
                    </div>

                    {canManageActiveNetwork && (
                      <button
                        type="button"
                        onClick={() => setIsConnectPetsOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-bold text-foreground transition cursor-pointer"
                      >
                        <PawPrint className="size-3.5 text-brand-accent" />
                        <span>Connect Pets</span>
                      </button>
                    )}
                  </div>

                  {networkPets.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border p-7 text-center space-y-3">
                      <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-brand-sage/10 text-brand-accent">
                        <PawPrint className="size-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          No pets connected to this Care Network yet
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                          {canManageActiveNetwork
                            ? 'Connect an existing pet profile or register a new pet in Meal Tracker so members can coordinate care.'
                            : 'Once the Network Owner or Admin connects a pet profile, it will appear here automatically.'}
                        </p>
                      </div>

                      {canManageActiveNetwork && (
                        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                          {ownManageablePets.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setIsConnectPetsOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <Plus className="size-3.5" />
                              <span>Connect Existing Pet</span>
                            </button>
                          )}
                          <Link
                            to="/meal-tracker"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:bg-muted px-4 py-2 text-xs font-bold text-foreground"
                          >
                            <span>Add Pet in Meal Tracker</span>
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {networkPets.map((pet) => {
                        const canLog = canLogCareForPet(pet)
                        return (
                          <div
                            key={pet.id}
                            className="rounded-2xl border border-border/80 bg-background/60 p-4 space-y-3.5"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <PetAvatar
                                  avatarUrl={pet.avatarUrl}
                                  avatarEmoji={pet.avatarEmoji}
                                  species={pet.species}
                                  name={pet.name}
                                  size="md"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-foreground truncate">
                                    {pet.name}
                                  </p>
                                  <p className="text-xs text-muted-foreground truncate capitalize">
                                    {pet.species} · {pet.breed || 'Mixed'} (
                                    {pet.weight} kg)
                                  </p>
                                </div>
                              </div>
                              <span className="rounded-full bg-brand-sage/12 px-2 py-0.5 text-[10px] font-bold text-brand-accent shrink-0">
                                {pet.dailyCalorieTarget} kcal/day
                              </span>
                            </div>

                            {/* Authorized Members with Access */}
                            <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="flex -space-x-2">
                                  {activeMembers.slice(0, 4).map((m) => (
                                    <span
                                      key={m.id}
                                      title={`${m.name} (${ROLE_META[m.role].shortLabel})`}
                                      style={{
                                        backgroundColor: m.color || '#44632f',
                                      }}
                                      className="flex size-6 items-center justify-center rounded-full border-2 border-card text-[9px] font-bold text-white"
                                    >
                                      {m.name.slice(0, 2).toUpperCase()}
                                    </span>
                                  ))}
                                </div>
                                <span className="text-[11px] text-muted-foreground truncate">
                                  {activeMembers.length} authorized{' '}
                                  {activeMembers.length === 1
                                    ? 'member'
                                    : 'members'}
                                </span>
                              </div>

                              <Link
                                to="/meal-tracker"
                                onClick={() => setActivePet(pet.id)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-brand-accent hover:underline shrink-0"
                              >
                                <span>{canLog ? 'Care Log' : 'View'}</span>
                                <ArrowRight className="size-3" />
                              </Link>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column (5 cols): B. Member Management */}
              <div className="lg:col-span-5 rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-foreground">
                      Network Members
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Roles, member types, and access permissions
                    </p>
                  </div>

                  {canManageActiveNetwork && (
                    <button
                      type="button"
                      onClick={() => setIsInviteMemberOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage/12 hover:bg-brand-sage hover:text-white px-3 py-1.5 text-xs font-bold text-brand-accent transition cursor-pointer"
                    >
                      <UserPlus className="size-3.5" />
                      <span>Add Member</span>
                    </button>
                  )}
                </div>

                {/* Active Members List */}
                <div className="space-y-3">
                  {activeMembers.map((member) => {
                    const roleMeta = ROLE_META[member.role] || ROLE_META.member
                    const typeMeta =
                      MEMBER_TYPE_META[member.memberType] ||
                      MEMBER_TYPE_META.family_member
                    const canModifyThisMember =
                      !member.isOwner &&
                      (activeNetwork.myRole === 'owner' ||
                        (activeNetwork.myRole === 'admin' &&
                          member.role !== 'admin'))
                    const isConfirmingRemove =
                      confirmRemoveMemberId === member.id

                    return (
                      <div
                        key={member.id}
                        className="rounded-2xl border border-border/80 bg-background/60 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {member.avatarUrl ? (
                              <img
                                src={member.avatarUrl}
                                alt={member.name}
                                className="size-10 rounded-full object-cover ring-2 ring-brand-sage/20 shrink-0"
                              />
                            ) : (
                              <div
                                className="flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-2xs"
                                style={{
                                  backgroundColor: member.color || '#44632f',
                                }}
                              >
                                {member.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-bold text-foreground truncate">
                                  {member.name}
                                </p>
                                <span className="rounded-full bg-emerald-100/90 dark:bg-emerald-500/15 px-2 py-0.2 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                                  Active
                                </span>
                              </div>
                              {member.email && (
                                <p className="text-xs text-muted-foreground truncate">
                                  {member.email}
                                </p>
                              )}
                            </div>
                          </div>

                          {canModifyThisMember && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmRemoveMemberId((prev) =>
                                  prev === member.id ? null : member.id,
                                )
                              }
                              aria-label={`Remove ${member.name}`}
                              title="Remove member"
                              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition cursor-pointer"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>

                        {/* Role & Member Type Badges / Selectors */}
                        {canModifyThisMember ? (
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label={`Member type for ${member.name}`}
                              value={member.memberType}
                              onChange={async (e) => {
                                const nextType =
                                  e.target.value as CareMemberType
                                const ok = await updateNetworkMember(
                                  member.id,
                                  { memberType: nextType },
                                )
                                if (ok) {
                                  addToast(
                                    `Updated ${member.name} to ${MEMBER_TYPE_META[nextType].label}`,
                                    'success',
                                  )
                                }
                              }}
                              className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40 cursor-pointer"
                            >
                              {CARE_MEMBER_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {MEMBER_TYPE_META[t].label}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label={`Role for ${member.name}`}
                              value={
                                member.role === 'owner' ? 'member' : member.role
                              }
                              onChange={async (e) => {
                                const nextRole = e.target.value as Exclude<
                                  CareNetworkRole,
                                  'owner'
                                >
                                const ok = await updateNetworkMember(
                                  member.id,
                                  { role: nextRole },
                                )
                                if (ok) {
                                  addToast(
                                    `Updated ${member.name}'s role to ${ROLE_META[nextRole].label}`,
                                    'success',
                                  )
                                }
                              }}
                              className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40 cursor-pointer"
                            >
                              {activeNetwork.myRole === 'owner' && (
                                <option value="admin">Admin</option>
                              )}
                              <option value="member">Member (Care)</option>
                              <option value="viewer">Viewer (Read-Only)</option>
                            </select>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${roleMeta.badgeCls}`}
                            >
                              {roleMeta.label}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${typeMeta.badgeCls}`}
                            >
                              {typeMeta.label}
                            </span>
                          </div>
                        )}

                        {/* Permissions Line */}
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {roleMeta.permissionsSummary}
                        </p>

                        {isConfirmingRemove && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
                            <span className="font-semibold text-destructive">
                              Remove {member.name}?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveMemberId(null)}
                                className="rounded-lg border border-border bg-card px-2.5 py-1 font-semibold text-muted-foreground cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setConfirmRemoveMemberId(null)
                                  const ok = await removeNetworkMember(
                                    member.id,
                                  )
                                  if (ok) {
                                    addToast(
                                      `Removed ${member.name} from ${activeNetwork.name}.`,
                                      'info',
                                    )
                                  }
                                }}
                                className="rounded-lg bg-destructive px-2.5 py-1 font-bold text-white cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Sent Pending Member Invitations */}
                {pendingMembers.length > 0 && (
                  <div className="pt-4 border-t border-border/80 space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Pending Member Invitations ({pendingMembers.length})
                    </h4>

                    {pendingMembers.map((inv) => {
                      const roleMeta = ROLE_META[inv.role] || ROLE_META.member
                      const typeMeta =
                        MEMBER_TYPE_META[inv.memberType] ||
                        MEMBER_TYPE_META.family_member
                      return (
                        <div
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/45 dark:bg-amber-950/15 p-3.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-bold text-foreground truncate">
                                {inv.email || inv.name}
                              </p>
                              <span
                                className={`rounded-full border px-2 py-0.2 text-[10px] font-bold ${typeMeta.badgeCls}`}
                              >
                                {typeMeta.shortLabel}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.2 text-[10px] font-bold ${roleMeta.badgeCls}`}
                              >
                                {roleMeta.shortLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Clock className="size-3 text-amber-600 dark:text-amber-400" />
                              <span>
                                Pending acceptance
                                {inv.createdAt
                                  ? ` · ${timeAgo(inv.createdAt)}`
                                  : ''}
                              </span>
                            </p>
                          </div>

                          {canManageActiveNetwork && (
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await removeNetworkMember(inv.id)
                                if (ok) {
                                  addToast(
                                    'Member Invitation revoked.',
                                    'info',
                                  )
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:border-destructive/40 hover:text-destructive transition cursor-pointer"
                            >
                              <X className="size-3" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ── SECTION 2: D. Care Network Activity Feed (Scoped to Selected Network) ── */}
            <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Activity className="size-5 text-brand-accent" />
                    <h3 className="font-display text-xl font-bold text-foreground">
                      Care Network Activity Feed
                    </h3>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Shared meal logs, hydration updates, weight records, and
                    completed care tasks for{' '}
                    <strong>{activeNetwork.name}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {networkPets.length > 1 && (
                    <select
                      aria-label="Filter activity by pet"
                      value={activityPetFilter}
                      onChange={(e) => setActivityPetFilter(e.target.value)}
                      className="rounded-full border border-border bg-background px-3 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40 cursor-pointer"
                    >
                      <option value="all">All Network Pets</option>
                      {networkPets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All Activity' },
                        { id: 'meal', label: 'Meals' },
                        { id: 'water', label: 'Hydration' },
                        { id: 'weight', label: 'Weight' },
                        { id: 'task', label: 'Care Tasks' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActivityFilter(tab.id)}
                        className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                          activityFilter === tab.id
                            ? 'bg-brand-dark text-white shadow-2xs'
                            : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                {networkPets.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs sm:text-sm text-muted-foreground">
                    Connect a pet profile to <strong>{activeNetwork.name}</strong>{' '}
                    to start tracking shared meals, hydration, weight, and care
                    tasks here.
                  </div>
                ) : filteredActivities.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs sm:text-sm text-muted-foreground">
                    No matching care activities recorded yet for{' '}
                    <strong>{activeNetwork.name}</strong>.
                  </div>
                ) : (
                  filteredActivities.map((act) => (
                    <div
                      key={act.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/50 hover:bg-background p-3.5 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-sage/12">
                          {renderActivityIcon(act.kind)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground truncate">
                            {act.summary} ·{' '}
                            <span className="text-brand-accent">
                              {act.petName}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            Logged by{' '}
                            <strong className="text-foreground">
                              {act.actor}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <span className="text-xs font-medium text-muted-foreground shrink-0">
                        {timeAgo(act.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* ── Security & RLS Notice ── */}
            <div className="flex items-start sm:items-center gap-3 rounded-2xl border border-brand-sage/20 bg-brand-sage/5 p-4">
              <ShieldCheck className="size-5 shrink-0 text-brand-accent mt-0.5 sm:mt-0" />
              <p className="text-xs text-foreground/80 leading-relaxed">
                <strong>Row Level Security &amp; Role Protection:</strong>{' '}
                Network invitation codes, member rosters, and connected pet
                records are isolated per Care Network and restricted to
                authorized members according to their assigned role.
              </p>
            </div>
          </>
        )}
      </div>

      {/* ── Modals ── */}
      <CreateNetworkModal
        key={isCreateModalOpen ? 'create-open' : 'create-closed'}
        isOpen={isCreateModalOpen}
        defaultName={
          careNetworks.length === 0
            ? defaultNetworkName
            : `${user?.fullName?.split(' ')[0] || 'My'} Network ${careNetworks.length + 1}`
        }
        hasExistingPets={ownManageablePets.length > 0}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={createCareNetwork}
      />

      <JoinNetworkModal
        key={isJoinModalOpen ? 'join-open' : 'join-closed'}
        isOpen={isJoinModalOpen}
        onClose={() => setIsJoinModalOpen(false)}
        onJoin={joinCareNetworkByCode}
      />

      {activeNetwork && (
        <>
          <InviteMemberModal
            key={
              isInviteMemberOpen
                ? `invite-${activeNetwork.id}`
                : 'invite-closed'
            }
            isOpen={isInviteMemberOpen}
            network={activeNetwork}
            currentUserEmail={user?.email}
            onClose={() => setIsInviteMemberOpen(false)}
            onInvite={inviteNetworkMember}
          />

          <NetworkSettingsModal
            key={
              isSettingsOpen
                ? `settings-${activeNetwork.id}`
                : 'settings-closed'
            }
            isOpen={isSettingsOpen}
            network={activeNetwork}
            onClose={() => setIsSettingsOpen(false)}
            onRegenerateCode={regenerateNetworkCode}
            onRevokeCode={revokeNetworkCode}
            onUpdateDetails={updateCareNetworkDetails}
            onDeleteNetwork={deleteCareNetwork}
          />

          <ConnectPetsModal
            key={
              isConnectPetsOpen
                ? `pets-${activeNetwork.id}-${activeNetwork.petIds.join(',')}`
                : 'pets-closed'
            }
            isOpen={isConnectPetsOpen}
            network={activeNetwork}
            manageablePets={ownManageablePets}
            onClose={() => setIsConnectPetsOpen(false)}
            onSavePets={syncNetworkPets}
          />
        </>
      )}
    </div>
  )
}
