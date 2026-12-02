import type {
  ActivityTickerItem,
  CareMemberType,
  CareNetwork,
  CareNetworkRole,
  HouseholdMember,
  Pet,
} from '../types'

export const MEMBER_TYPE_META: Record<
  CareMemberType,
  {
    label: string
    pluralLabel: string
    shortLabel: string
    suggestedRole: Exclude<CareNetworkRole, 'owner'>
    badgeCls: string
    description: string
  }
> = {
  family_member: {
    label: 'Family Member',
    pluralLabel: 'Family Members',
    shortLabel: 'Family',
    suggestedRole: 'member',
    badgeCls:
      'bg-emerald-100/85 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30',
    description: 'Household or family members coordinating daily meals and care.',
  },
  pet_sitter: {
    label: 'Pet Sitter',
    pluralLabel: 'Pet Sitters',
    shortLabel: 'Pet Sitter',
    suggestedRole: 'member',
    badgeCls:
      'bg-amber-100/85 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
    description: 'Trusted sitters logging meals, hydration, and scheduled tasks.',
  },
  veterinarian: {
    label: 'Veterinarian',
    pluralLabel: 'Veterinarians',
    shortLabel: 'Veterinarian',
    suggestedRole: 'viewer',
    badgeCls:
      'bg-sky-100/85 dark:bg-sky-500/15 text-sky-900 dark:text-sky-300 border-sky-200/70 dark:border-sky-500/30',
    description: 'Licensed veterinarian reviewing nutrition, weight, and health history.',
  },
  vet_clinic: {
    label: 'Veterinary Clinic',
    pluralLabel: 'Veterinary Clinics',
    shortLabel: 'Vet Clinic',
    suggestedRole: 'viewer',
    badgeCls:
      'bg-cyan-100/85 dark:bg-cyan-500/15 text-cyan-900 dark:text-cyan-300 border-cyan-200/70 dark:border-cyan-500/30',
    description: 'Clinic care team monitoring checkups, boosters, and dietary plans.',
  },
  groomer: {
    label: 'Groomer',
    pluralLabel: 'Groomers',
    shortLabel: 'Groomer',
    suggestedRole: 'viewer',
    badgeCls:
      'bg-purple-100/85 dark:bg-purple-500/15 text-purple-900 dark:text-purple-300 border-purple-200/70 dark:border-purple-500/30',
    description: 'Grooming specialist tracking coat care appointments and notes.',
  },
  other_provider: {
    label: 'Other Pet Care Provider',
    pluralLabel: 'Other Providers',
    shortLabel: 'Provider',
    suggestedRole: 'member',
    badgeCls:
      'bg-stone-100 dark:bg-stone-500/15 text-stone-800 dark:text-stone-300 border-stone-200/80 dark:border-stone-500/30',
    description: 'Trainer, walker, boarding staff, or specialist care partner.',
  },
}

export const CARE_MEMBER_TYPES: CareMemberType[] = [
  'family_member',
  'pet_sitter',
  'veterinarian',
  'vet_clinic',
  'groomer',
  'other_provider',
]

export const ROLE_META: Record<
  CareNetworkRole,
  {
    label: string
    shortLabel: string
    badgeCls: string
    permissionsSummary: string
    permissionsList: string[]
    canManageNetwork: boolean
    canEditPets: boolean
    canManageSchedules: boolean
    canLogCare: boolean
    canDeletePets: boolean
  }
> = {
  owner: {
    label: 'Network Owner',
    shortLabel: 'Owner',
    badgeCls:
      'bg-[#164040] text-white border-[#164040] dark:bg-emerald-500/25 dark:text-emerald-200 dark:border-emerald-400/40',
    permissionsSummary: 'Full control over network settings, codes, members, pets, and care logs.',
    permissionsList: [
      'Manage invitation codes & network settings',
      'Invite, edit roles, & remove members',
      'Connect, edit, & manage pet profiles',
      'Create schedules & log meals, water, and weight',
    ],
    canManageNetwork: true,
    canEditPets: true,
    canManageSchedules: true,
    canLogCare: true,
    canDeletePets: true,
  },
  admin: {
    label: 'Admin',
    shortLabel: 'Admin',
    badgeCls:
      'bg-brand-sage/15 text-brand-accent border-brand-sage/35 dark:text-emerald-300',
    permissionsSummary: 'Invite members, edit connected pets, manage schedules, and log care.',
    permissionsList: [
      'Invite members & regenerate invitation codes',
      'Connect & edit shared pet profiles',
      'Create & manage care schedules',
      'Log meals, hydration, weight & complete tasks',
    ],
    canManageNetwork: true,
    canEditPets: true,
    canManageSchedules: true,
    canLogCare: true,
    canDeletePets: false,
  },
  member: {
    label: 'Member (Care Access)',
    shortLabel: 'Member',
    badgeCls:
      'bg-amber-100/80 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
    permissionsSummary: 'View connected pets, log meals, water, weight, and complete tasks.',
    permissionsList: [
      'View connected pet profiles & targets',
      'Log daily meals, water intake & weight',
      'Mark scheduled care tasks completed',
    ],
    canManageNetwork: false,
    canEditPets: false,
    canManageSchedules: false,
    canLogCare: true,
    canDeletePets: false,
  },
  viewer: {
    label: 'Viewer (Read-Only)',
    shortLabel: 'Viewer',
    badgeCls:
      'bg-muted text-muted-foreground border-border',
    permissionsSummary: 'View shared pet profiles, nutrition history, weight trends, and schedules.',
    permissionsList: [
      'View connected pet profiles & targets',
      'Review feeding, hydration & weight history',
      'View upcoming care schedules',
    ],
    canManageNetwork: false,
    canEditPets: false,
    canManageSchedules: false,
    canLogCare: false,
    canDeletePets: false,
  },
}

/**
 * Normalizes user-entered Care Network invitation codes:
 * - Trims whitespace & converts to uppercase
 * - Formats 11-char `ANMXXXXXXXX` or 8-char `XXXXXXXX` codes into `ANM-XXXX-XXXX`
 */
export function normalizeInvitationCode(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, '')
  if (!compact) return ''

  const alnumOnly = compact.replace(/[^A-Z0-9]/g, '')
  if (alnumOnly.length === 11 && alnumOnly.startsWith('ANM')) {
    return `ANM-${alnumOnly.slice(3, 7)}-${alnumOnly.slice(7, 11)}`
  }
  if (alnumOnly.length === 8) {
    return `ANM-${alnumOnly.slice(0, 4)}-${alnumOnly.slice(4, 8)}`
  }
  return compact
}

/**
 * Formats input cleanly while typing or pasting in an invitation code input.
 */
export function formatCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16)
}

/**
 * Validates a Care Network invitation code before submitting to Supabase.
 */
export function validateInvitationCode(raw: string): {
  valid: boolean
  normalized: string
  error?: string
} {
  const normalized = normalizeInvitationCode(raw)
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a Care Network invitation code.',
    }
  }

  if (!/^ANM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid code in the format ANM-XXXX-XXXX.',
    }
  }

  return { valid: true, normalized }
}

/**
 * Strictly scopes pets and activity logs to the currently selected Care Network
 * so data from other networks never leaks across views.
 */
export function scopeDataToNetwork(
  network: CareNetwork | null,
  allPets: Pet[],
  allActivities: ActivityTickerItem[],
): {
  networkPets: Pet[]
  networkActivities: ActivityTickerItem[]
} {
  if (!network) {
    return { networkPets: [], networkActivities: [] }
  }

  const allowedPetIds = new Set(network.petIds)
  const networkPets = allPets.filter((pet) => allowedPetIds.has(pet.id))
  const networkActivities = allActivities.filter((act) =>
    allowedPetIds.has(act.petId),
  )

  return { networkPets, networkActivities }
}

/**
 * Shares a Care Network invitation code via Web Share API when available,
 * falling back cleanly to copying the invitation text + join URL to clipboard.
 */
export async function shareNetworkInvitation(params: {
  networkName: string
  inviteCode: string
  addToast: (
    msg: string,
    type?: 'success' | 'info' | 'warning' | 'error',
  ) => void
}): Promise<void> {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://animeal.app'
  const joinUrl = `${origin}/care-network?code=${encodeURIComponent(params.inviteCode)}`
  const shareText = `Join "${params.networkName}" on Animeal! Enter Care Network Invitation Code: ${params.inviteCode}`

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${params.networkName} · Animeal Care Network`,
        text: shareText,
        url: joinUrl,
      })
      return
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${joinUrl}`)
      params.addToast(
        'Invitation details & join link copied to clipboard!',
        'success',
      )
      return
    } catch {
      // Fallback toast below
    }
  }

  params.addToast(`Share code: ${params.inviteCode}`, 'info')
}

export interface AssignableCareMember {
  id: string
  name: string
  avatarUrl?: string
  color: string
  roleLabel: string
  isCurrentUser: boolean
}

/**
 * Resolves active Care Network members who can be assigned care tasks or mark tasks completed
 * for a given pet (excluding read-only 'viewer' accounts), always including the signed-in user.
 */
export function getAssignableNetworkMembers(params: {
  petId?: string | null
  careNetworks: CareNetwork[]
  activeNetwork: CareNetwork | null
  household?: HouseholdMember[]
  currentUser?: {
    id?: string
    fullName?: string
    email?: string
    avatarUrl?: string
  } | null
}): AssignableCareMember[] {
  const { petId, careNetworks, activeNetwork, household = [], currentUser } = params
  const result: AssignableCareMember[] = []
  const seenNames = new Set<string>()
  const seenUserIds = new Set<string>()

  const currentUserId = currentUser?.id || ''
  const currentEmail = (currentUser?.email || '').trim().toLowerCase()
  const currentFullName = (currentUser?.fullName || '').trim()

  const pushCandidate = (candidate: AssignableCareMember, userId?: string) => {
    const cleanName = candidate.name.trim()
    if (!cleanName) return
    const nameKey = cleanName.toLowerCase()
    if (seenNames.has(nameKey)) return
    if (userId && seenUserIds.has(userId)) return
    seenNames.add(nameKey)
    if (userId) seenUserIds.add(userId)
    result.push({ ...candidate, name: cleanName })
  }

  // Prioritize activeNetwork first, then other networks connected to petId
  const orderedNetworks: CareNetwork[] = []
  if (activeNetwork) {
    if (!petId || petId === 'all' || activeNetwork.petIds.includes(petId) || activeNetwork.petIds.length === 0) {
      orderedNetworks.push(activeNetwork)
    }
  }
  for (const net of careNetworks) {
    if (orderedNetworks.some((n) => n.id === net.id)) continue
    if (!petId || petId === 'all' || net.petIds.includes(petId)) {
      orderedNetworks.push(net)
    }
  }
  if (orderedNetworks.length === 0 && activeNetwork) {
    orderedNetworks.push(activeNetwork)
  }

  for (const net of orderedNetworks) {
    for (const m of net.members) {
      if (m.status !== 'active') continue
      if (!ROLE_META[m.role]?.canLogCare) continue

      const isSelf =
        Boolean(currentUserId && m.userId === currentUserId) ||
        Boolean(currentEmail && m.email?.toLowerCase() === currentEmail) ||
        Boolean(currentFullName && m.name.trim().toLowerCase() === currentFullName.toLowerCase())

      const typeLabel = MEMBER_TYPE_META[m.memberType]?.shortLabel || 'Member'
      const roleLabel = m.isOwner ? 'Owner' : typeLabel

      pushCandidate(
        {
          id: m.id,
          name: isSelf && currentFullName ? currentFullName : m.name,
          avatarUrl: (isSelf && currentUser?.avatarUrl) || m.avatarUrl,
          color: m.color || '#44632f',
          roleLabel,
          isCurrentUser: isSelf,
        },
        m.userId,
      )
    }
  }

  // Ensure signed-in user is always selectable even before creating a Care Network
  if (currentFullName) {
    pushCandidate(
      {
        id: currentUserId || 'current-user',
        name: currentFullName,
        avatarUrl: currentUser?.avatarUrl,
        color: '#44632f',
        roleLabel: 'Account Owner',
        isCurrentUser: true,
      },
      currentUserId || undefined,
    )
  }

  // Merge any remaining active household members
  for (const hm of household) {
    if (hm.status && hm.status !== 'active') continue
    const isSelf = Boolean(
      currentFullName && hm.name.trim().toLowerCase() === currentFullName.toLowerCase(),
    )
    pushCandidate({
      id: hm.id,
      name: hm.name,
      avatarUrl: hm.avatarUrl,
      color: hm.color || '#44632f',
      roleLabel: hm.isOwner ? 'Owner' : 'Member',
      isCurrentUser: isSelf,
    })
  }

  // Sort current user first so defaults feel natural
  result.sort((a, b) => Number(b.isCurrentUser) - Number(a.isCurrentUser))
  return result
}
