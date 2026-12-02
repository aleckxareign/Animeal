import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
} from 'react'
import type { ReactNode } from 'react'
import type {
  Pet,
  FeedingEntry,
  WaterLog,
  WeightLog,
  ScheduleTask,
  HouseholdMember,
  CareNetwork,
  CareNetworkInvitation,
  CareNetworkRole,
  CareMemberType,
  FoodItem,
  ActivityTickerItem,
  DailyHydrationPoint,
} from '../types'
import { ROLE_META } from '../utils/care-network'
import { loadFromStorage, saveToStorage, generateId } from '../utils/storage'
import {
  calculateDailyCalories,
  calculateWaterGoal,
  caloriesFromPortion,
} from '../utils/calories'
import { isToday } from '../utils/formatters'
import { getFoodById, foods as builtinFoods } from '../data/foods'
import { api } from '../services/api'
import { isSupabaseConfigured } from '../lib/supabase'
import { supabaseDb } from '../services/supabase-db'
import { useAuth } from './AuthContext'

// ───────── State shape ─────────
type AppState = {
  pets: Pet[]
  activePetId: string | null
  feedingLog: FeedingEntry[]
  waterLogs: WaterLog[]
  weightLogs: WeightLog[]
  tasks: ScheduleTask[]
  household: HouseholdMember[]
  customFoods: FoodItem[]
  foodOverrides?: Record<string, Partial<FoodItem>>
  hiddenFoodIds?: string[]
}

const defaultState: AppState = {
  pets: [],
  activePetId: null,
  feedingLog: [],
  waterLogs: [],
  weightLogs: [],
  tasks: [],
  household: [
    { id: 'owner', name: 'Me', color: '#44632f', isOwner: true },
  ],
  customFoods: [],
  foodOverrides: {},
  hiddenFoodIds: [],
}

const previewDate = new Date()
const previewFeedingTime = new Date(previewDate)
previewFeedingTime.setHours(8, 30, 0, 0)
const previewState: AppState = {
  pets: [{
    id: 'preview-bruno',
    name: 'Bruno',
    species: 'dog',
    breed: 'Golden Retriever',
    weight: 12,
    age: 24,
    neutered: true,
    lifeStage: 'adult',
    avatarEmoji: '🐕',
    dailyCalorieTarget: 720,
    waterGoal: 600,
    createdAt: previewDate.toISOString(),
  }],
  activePetId: 'preview-bruno',
  feedingLog: [{
    id: 'preview-feeding',
    petId: 'preview-bruno',
    foodId: 'dog-ped-adult',
    foodName: 'Pedigree Adult Chicken & Vegetables',
    portion: 156,
    unit: 'g',
    calories: 540,
    protein: 38,
    fat: 18,
    fiber: 9,
    fedBy: 'Maria',
    timestamp: previewFeedingTime.toISOString(),
  }],
  waterLogs: [{
    id: 'preview-water',
    petId: 'preview-bruno',
    amount: 450,
    loggedBy: 'Maria',
    timestamp: previewDate.toISOString(),
  }],
  weightLogs: [{
    id: 'preview-weight',
    petId: 'preview-bruno',
    weight: 12.4,
    date: previewDate.toISOString().slice(0, 10),
    notes: 'Healthy active weight',
  }],
  tasks: [{
    id: 'preview-deworming',
    petId: 'preview-bruno',
    type: 'deworming',
    title: 'Deworming Booster',
    frequency: 'monthly',
    time: '09:00',
    dueDate: new Date(previewDate.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    completed: false,
    createdAt: previewDate.toISOString(),
  }],
  household: [
    { id: 'preview-owner', name: 'Me', color: '#44632f', isOwner: true },
    { id: 'preview-maria', name: 'Maria', color: '#164040', isOwner: false },
  ],
  customFoods: [],
  foodOverrides: {},
  hiddenFoodIds: [],
}

type LogFeedingInput = Omit<
  FeedingEntry,
  'id' | 'timestamp' | 'calories' | 'protein' | 'fat' | 'fiber'
> & {
  calories?: number
  protein?: number
  fat?: number
  fiber?: number
}

// ───────── Context type ─────────
type AppContextType = AppState & {
  activePet: Pet | null
  // Pet actions
  addPet: (pet: Omit<Pet, 'id' | 'dailyCalorieTarget' | 'waterGoal' | 'createdAt'>) => Pet
  updatePet: (id: string, data: Partial<Pet>) => void
  removePet: (id: string) => void
  setActivePet: (id: string) => void
  // Feeding actions
  logFeeding: (entry: LogFeedingInput) => void
  logMeal: (entry: LogFeedingInput) => void
  undoFeeding: (id: string) => void
  getTodayFeedings: (petId: string) => FeedingEntry[]
  getTodayCalories: (petId: string) => number
  // Water actions
  logWater: (petId: string, amount: number, loggedBy?: string) => void
  getTodayWater: (petId: string) => number
  getHydrationTrend7Days: (petId: string) => DailyHydrationPoint[]
  // Weight actions
  logWeight: (petId: string, weight: number, notes?: string, date?: string) => void
  removeWeightLog: (id: string) => void
  getWeightHistory: (petId: string) => WeightLog[]
  // Task actions
  addTask: (task: Omit<ScheduleTask, 'id' | 'completed' | 'createdAt'>) => void
  updateTask: (id: string, updates: Partial<ScheduleTask>) => void
  completeTask: (id: string, completedBy?: string) => void
  snoozeTask: (id: string, until: string) => void
  removeTask: (id: string) => void
  getPendingTasks: (petId: string) => ScheduleTask[]
  // Care Network actions & state
  careNetworks: CareNetwork[]
  activeNetworkId: string | null
  activeNetwork: CareNetwork | null
  careNetworksLoading: boolean
  careNetworkMigrationNeeded: boolean
  incomingInvites: CareNetworkInvitation[]
  selectCareNetwork: (networkId: string) => void
  createCareNetwork: (input: {
    name: string
    description?: string
    connectExistingPets?: boolean
  }) => Promise<{
    ok: boolean
    networkId?: string
    inviteCode?: string
    name?: string
    message?: string
  }>
  joinCareNetworkByCode: (code: string) => Promise<{
    ok: boolean
    reason?: string
    networkId?: string
    networkName?: string
    message?: string
  }>
  regenerateNetworkCode: (networkId: string) => Promise<{
    ok: boolean
    inviteCode?: string
    message?: string
  }>
  revokeNetworkCode: (networkId: string) => Promise<{
    ok: boolean
    message?: string
  }>
  updateCareNetworkDetails: (
    networkId: string,
    updates: { name?: string; description?: string }
  ) => Promise<boolean>
  deleteCareNetwork: (networkId: string) => Promise<boolean>
  inviteNetworkMember: (input: {
    networkId: string
    email: string
    name?: string
    role: Exclude<CareNetworkRole, 'owner'>
    memberType: CareMemberType
  }) => Promise<{ ok: boolean; message?: string }>
  updateNetworkMember: (
    memberId: string,
    updates: {
      role?: Exclude<CareNetworkRole, 'owner'>
      memberType?: CareMemberType
    }
  ) => Promise<boolean>
  removeNetworkMember: (memberId: string) => Promise<boolean>
  acceptIncomingInvite: (inviteId: string) => Promise<{
    ok: boolean
    networkId?: string
    message: string
  }>
  declineIncomingInvite: (inviteId: string) => Promise<void>
  leaveCareNetwork: (networkId: string) => Promise<boolean>
  syncNetworkPets: (networkId: string, petIds: string[]) => Promise<boolean>
  refreshCareNetwork: () => Promise<void>
  addMember: (
    name: string,
    options?: {
      role?: HouseholdMember['role']
      email?: string
      status?: HouseholdMember['status']
      avatarUrl?: string
    }
  ) => void
  removeMember: (id: string) => void
  canEditPet: (pet?: Pet | null) => boolean
  canDeletePet: (pet?: Pet | null) => boolean
  canManageSchedules: (pet?: Pet | null) => boolean
  canLogCareForPet: (pet?: Pet | null) => boolean
  // Custom food actions
  addCustomFood: (food: Omit<FoodItem, 'id' | 'verified' | 'isCustom'>) => void
  updateCustomFood: (id: string, updates: Partial<FoodItem>) => void
  removeCustomFood: (id: string) => void
  restoreHiddenFoods: () => void
  getAllFoods: () => FoodItem[]
  // Live activity ticker selector
  getRecentActivity: (petId?: string, limit?: number) => ActivityTickerItem[]
}

const AppContext = createContext<AppContextType | null>(null)

function getUserStorageKey(userId?: string | null): string | null {
  if (!userId) return null
  return userId === 'demo-user-id' ? 'app-state-demo' : `app-state-${userId}`
}

function toLocalDateKey(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getActiveNetworkPointerKey(userId?: string | null): string | null {
  if (!userId) return null
  return `active-network-id-${userId}`
}

function dedupePetsById(list: Pet[]): Pet[] {
  const seen = new Set<string>()
  const out: Pet[] = []
  for (const item of list) {
    if (!item.id || seen.has(item.id)) continue
    seen.add(item.id)
    out.push(item)
  }
  return out
}

// ───────── Provider ─────────
export function AppProvider({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const userFullName = user?.fullName ?? null
  const userEmail = user?.email ?? null

  return (
    <AppProviderInner
      key={preview ? 'preview' : (userId ?? 'anon')}
      userId={userId}
      userFullName={userFullName}
      userEmail={userEmail}
      preview={preview}
    >
      {children}
    </AppProviderInner>
  )
}

function AppProviderInner({
  children,
  userId,
  userFullName,
  userEmail,
  preview,
}: {
  children: ReactNode
  userId: string | null
  userFullName: string | null
  userEmail: string | null
  preview: boolean
}) {
  const isCloudUser = Boolean(isSupabaseConfigured && userId && userId !== 'demo-user-id')

  const [state, setState] = useState<AppState>(() => {
    if (preview) return previewState
    const key = getUserStorageKey(userId)
    const loaded = key ? loadFromStorage(key, defaultState) : defaultState
    return {
      ...loaded,
      // Shared pets are always loaded fresh from Supabase, never persisted in local cache
      pets: dedupePetsById((loaded.pets || []).filter((p) => !p.isShared)),
    }
  })
  const [verifiedCloudFoods, setVerifiedCloudFoods] = useState<FoodItem[]>([])
  const [careNetworks, setCareNetworks] = useState<CareNetwork[]>([])
  const [activeNetworkId, setActiveNetworkId] = useState<string | null>(() => {
    const ptrKey = getActiveNetworkPointerKey(userId)
    return ptrKey ? loadFromStorage<string | null>(ptrKey, null) : null
  })
  const [careNetworksLoading, setCareNetworksLoading] = useState<boolean>(() =>
    Boolean(!preview && userId && isSupabaseConfigured && userId !== 'demo-user-id'),
  )
  const [careNetworkMigrationNeeded, setCareNetworkMigrationNeeded] = useState(false)
  const [incomingInvites, setIncomingInvites] = useState<CareNetworkInvitation[]>([])

  // Persist non-membership local state (own cache only, never shared network memberships)
  useEffect(() => {
    if (preview) return
    const key = getUserStorageKey(userId)
    if (key) {
      saveToStorage(key, {
        ...state,
        pets: state.pets.filter((p) => !p.isShared),
      })
    }
  }, [state, preview, userId])

  const selectCareNetwork = useCallback(
    (networkId: string) => {
      setActiveNetworkId(networkId)
      const ptrKey = getActiveNetworkPointerKey(userId)
      if (ptrKey) {
        saveToStorage(ptrKey, networkId)
      }
      const targetNet = careNetworks.find((n) => n.id === networkId)
      if (targetNet && targetNet.petIds.length > 0) {
        setState((prev) => {
          if (prev.activePetId && targetNet.petIds.includes(prev.activePetId)) {
            return prev
          }
          return {
            ...prev,
            activePetId: targetNet.petIds[0],
          }
        })
      }
    },
    [careNetworks, userId],
  )

  const refreshCareNetwork = useCallback(async () => {
    if (preview || !userId) {
      setCareNetworksLoading(false)
      return
    }

    if (isCloudUser) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setCareNetworksLoading(false)
        return
      }
      try {
        const [
          dbPets,
          dbFeedings,
          dbFoods,
          dbWater,
          dbWeight,
          dbTasks,
          dbHousehold,
          networkBundle,
        ] = await Promise.all([
          supabaseDb.getPets(userId),
          supabaseDb.getFeedings(userId),
          supabaseDb.getFoods(userId),
          supabaseDb.getHydrationLogs(userId),
          supabaseDb.getWeightLogs(userId),
          supabaseDb.getCareTasks(userId),
          supabaseDb.getHouseholdMembers(userId),
          supabaseDb.getCareNetworksBundle(userId, userEmail),
        ])

        const ownerMember: HouseholdMember = {
          id: 'owner',
          name: userFullName || 'Me',
          color: '#44632f',
          isOwner: true,
          role: 'owner',
          email: userEmail || undefined,
          status: 'active',
        }

        const mergedPets = dedupePetsById(dbPets)

        setVerifiedCloudFoods(dbFoods.filter((f) => f.verified))
        setCareNetworks(networkBundle.networks)
        setIncomingInvites(networkBundle.incomingInvites)
        setCareNetworkMigrationNeeded(networkBundle.migrationNeeded)

        setActiveNetworkId((prevId) => {
          const validPrev =
            prevId && networkBundle.networks.some((n) => n.id === prevId)
              ? prevId
              : networkBundle.networks[0]?.id ?? null
          const ptrKey = getActiveNetworkPointerKey(userId)
          if (ptrKey) {
            saveToStorage(ptrKey, validPrev)
          }
          return validPrev
        })

        setState((prev) => ({
          ...prev,
          pets: mergedPets,
          activePetId:
            mergedPets.some((p) => p.id === prev.activePetId)
              ? prev.activePetId
              : mergedPets[0]?.id ?? null,
          feedingLog: dbFeedings,
          customFoods: dbFoods.filter((f) => f.isCustom),
          waterLogs: dbWater,
          weightLogs: dbWeight,
          tasks: dbTasks,
          household: [ownerMember, ...dbHousehold.filter((h) => !h.isOwner)],
        }))
        setCareNetworksLoading(false)
        return
      } catch (err) {
        console.warn('Supabase sync warning:', err)
        setCareNetworksLoading(false)
        return
      }
    }

    // Local development / demo mode (non-Supabase)
    try {
      const [backendPets, backendHousehold, backendTasks, backendFeedings] = await Promise.all([
        api.getPets().catch(() => [] as Pet[]),
        api.getHousehold().catch(() => [] as HouseholdMember[]),
        api.getTasks().catch(() => [] as ScheduleTask[]),
        api.getFeedings().catch(() => [] as FeedingEntry[]),
      ])

      setState((prev) => {
        const ownPets = prev.pets.filter((p) => !p.isShared)
        const mergedPets = dedupePetsById(ownPets.length > 0 ? ownPets : backendPets)
        const activePetId =
          mergedPets.some((p) => p.id === prev.activePetId)
            ? prev.activePetId
            : mergedPets[0]?.id || null

        return {
          ...prev,
          pets: mergedPets,
          activePetId,
          household:
            prev.household.length > 1
              ? prev.household
              : backendHousehold.length > 0
                ? backendHousehold
                : prev.household,
          tasks:
            prev.tasks.length > 0
              ? prev.tasks
              : backendTasks.length > 0
                ? backendTasks
                : prev.tasks,
          feedingLog:
            prev.feedingLog.length > 0
              ? prev.feedingLog
              : backendFeedings.length > 0
                ? backendFeedings
                : prev.feedingLog,
        }
      })
    } catch {
      // Ignore fallback errors
    } finally {
      setCareNetworksLoading(false)
    }
  }, [isCloudUser, preview, userEmail, userFullName, userId])

  // Fetch initial state for this mounted user session
  useEffect(() => {
    if (preview || !userId) return
    const timer = window.setTimeout(() => {
      void refreshCareNetwork()
    }, 0)
    return () => {
      window.clearTimeout(timer)
    }
  }, [preview, userId, refreshCareNetwork])

  const activeNetwork =
    careNetworks.find((n) => n.id === activeNetworkId) ??
    careNetworks[0] ??
    null

  // Keep `household` selector list aligned with the active Care Network's active members
  const effectiveHousehold: HouseholdMember[] = activeNetwork
    ? activeNetwork.members
        .filter((m) => m.status === 'active')
        .map((m) => ({
          id: m.id,
          name: m.name,
          color: m.color,
          isOwner: m.isOwner,
          role: m.role,
          memberType: m.memberType,
          email: m.email,
          status: 'active',
          avatarUrl: m.avatarUrl,
        }))
    : state.household

  const activePet =
    state.pets.find((p) => p.id === state.activePetId) ?? state.pets[0] ?? null

  const canEditPet = useCallback((pet?: Pet | null): boolean => {
    if (!pet) return false
    const role = pet.accessRole || (pet.isShared ? 'member' : 'owner')
    return ROLE_META[role]?.canEditPets ?? false
  }, [])

  const canDeletePet = useCallback((pet?: Pet | null): boolean => {
    if (!pet) return false
    const role = pet.accessRole || (pet.isShared ? 'member' : 'owner')
    return ROLE_META[role]?.canDeletePets ?? false
  }, [])

  const canManageSchedules = useCallback((pet?: Pet | null): boolean => {
    if (!pet) return true
    const role = pet.accessRole || (pet.isShared ? 'member' : 'owner')
    return ROLE_META[role]?.canManageSchedules ?? false
  }, [])

  const canLogCareForPet = useCallback((pet?: Pet | null): boolean => {
    if (!pet) return false
    const role = pet.accessRole || (pet.isShared ? 'member' : 'owner')
    return ROLE_META[role]?.canLogCare ?? true
  }, [])

  // ── Pet actions ──
  const addPet = useCallback(
    (
      data: Omit<Pet, 'id' | 'dailyCalorieTarget' | 'waterGoal' | 'createdAt'>,
    ): Pet => {
      const pet: Pet = {
        ...data,
        id: generateId(),
        dailyCalorieTarget: calculateDailyCalories(
          data.weight,
          data.species,
          data.lifeStage,
          data.neutered,
        ),
        waterGoal: calculateWaterGoal(data.weight),
        createdAt: new Date().toISOString(),
        ownerId: userId ?? undefined,
        isShared: false,
        accessRole: 'owner',
        networkIds: activeNetwork ? [activeNetwork.id] : [],
      }

      setState((s) => ({
        ...s,
        pets: dedupePetsById([...s.pets, pet]),
        activePetId: s.pets.length === 0 ? pet.id : s.activePetId,
      }))

      if (isCloudUser && userId) {
        supabaseDb.createPet(userId, pet).then(async (created) => {
          if (created) {
            if (
              activeNetwork &&
              (activeNetwork.myRole === 'owner' || activeNetwork.myRole === 'admin')
            ) {
              await supabaseDb.connectPetToNetwork(
                activeNetwork.id,
                created.id,
                userId,
              )
              void refreshCareNetwork()
            } else {
              setState((s) => ({
                ...s,
                pets: dedupePetsById(
                  s.pets.map((p) =>
                    p.id === pet.id
                      ? { ...created, accessRole: 'owner', isShared: false }
                      : p,
                  ),
                ),
                activePetId: s.activePetId === pet.id ? created.id : s.activePetId,
              }))
            }
          }
        }).catch(() => {})
      } else {
        api.createPet(data).catch(() => {})
      }

      return pet
    },
    [isCloudUser, userId, activeNetwork, refreshCareNetwork],
  )

  const updatePet = useCallback(
    (id: string, data: Partial<Pet>) => {
      const existingPet = state.pets.find((p) => p.id === id)
      if (existingPet && !canEditPet(existingPet)) return
      const nextPayload: Partial<Pet> = { ...data }

      if (
        existingPet &&
        (data.weight !== undefined ||
          data.species !== undefined ||
          data.lifeStage !== undefined ||
          data.neutered !== undefined)
      ) {
        const merged = { ...existingPet, ...data }
        nextPayload.dailyCalorieTarget = calculateDailyCalories(
          merged.weight,
          merged.species,
          merged.lifeStage,
          merged.neutered,
        )
        nextPayload.waterGoal = calculateWaterGoal(merged.weight)
      }

      setState((s) => ({
        ...s,
        pets: s.pets.map((p) => (p.id === id ? { ...p, ...nextPayload } : p)),
      }))

      if (isCloudUser) {
        supabaseDb.updatePet(id, nextPayload).catch(() => {})
      } else {
        api.updatePet(id, nextPayload).catch(() => {})
      }
    },
    [state.pets, isCloudUser, canEditPet],
  )

  const removePet = useCallback(
    (id: string) => {
      const existingPet = state.pets.find((p) => p.id === id)
      if (existingPet && !canDeletePet(existingPet)) return

      setState((s) => {
        const remaining = s.pets.filter((p) => p.id !== id)
        return {
          ...s,
          pets: remaining,
          activePetId: s.activePetId === id ? (remaining[0]?.id ?? null) : s.activePetId,
          feedingLog: s.feedingLog.filter((f) => f.petId !== id),
          waterLogs: s.waterLogs.filter((w) => w.petId !== id),
          weightLogs: s.weightLogs.filter((w) => w.petId !== id),
          tasks: s.tasks.filter((t) => t.petId !== id),
        }
      })

      if (isCloudUser) {
        supabaseDb.deletePet(id).catch(() => {})
      } else {
        api.deletePet(id).catch(() => {})
      }
    },
    [state.pets, isCloudUser, canDeletePet],
  )

  const setActivePet = useCallback((id: string) => {
    setState((s) => ({ ...s, activePetId: id }))
  }, [])

  // ── Feeding actions ──
  const logFeeding = useCallback(
    (data: LogFeedingInput) => {
      const food =
        getFoodById(data.foodId) ||
        state.customFoods.find((f) => f.id === data.foodId) ||
        verifiedCloudFoods.find((f) => f.id === data.foodId)

      let portionGrams = data.portion
      if (data.unit === 'scoop') portionGrams = data.portion * 30
      else if (data.unit === 'can') portionGrams = data.portion * (food?.servingSize ?? 100)
      else if (data.unit === 'cup') portionGrams = data.portion * 120
      else if (data.unit === 'tbsp') portionGrams = data.portion * 15
      else if (data.unit === 'piece') portionGrams = data.portion * 10

      const entry: FeedingEntry = {
        ...data,
        id: generateId(),
        brand: data.brand ?? food?.brand,
        portionAmount: data.portion,
        calories:
          data.calories ?? (food ? caloriesFromPortion(food.caloriesPer100g, portionGrams) : 0),
        protein: data.protein ?? (food ? Math.round((food.protein * portionGrams) / 100) : 0),
        fat: data.fat ?? (food ? Math.round((food.fat * portionGrams) / 100) : 0),
        fiber: data.fiber ?? (food ? Math.round((food.fiber * portionGrams) / 100) : 0),
        timestamp: new Date().toISOString(),
      }

      setState((s) => ({
        ...s,
        feedingLog: [entry, ...s.feedingLog],
      }))

      if (isCloudUser && userId) {
        supabaseDb.addFeeding(userId, entry, portionGrams).then((saved) => {
          if (saved) {
            setState((s) => ({
              ...s,
              feedingLog: s.feedingLog.map((f) => (f.id === entry.id ? saved : f)),
            }))
          }
        }).catch(() => {})
      } else {
        api.logFeeding(entry).catch(() => {})
      }
    },
    [state.customFoods, verifiedCloudFoods, isCloudUser, userId],
  )

  const undoFeeding = useCallback(
    (id: string) => {
      setState((s) => ({
        ...s,
        feedingLog: s.feedingLog.map((f) =>
          f.id === id ? { ...f, undone: true } : f,
        ),
      }))

      if (isCloudUser) {
        supabaseDb.updateFeeding(id, { undone: true }).catch(() => {})
      } else {
        api.undoFeeding(id).catch(() => {})
      }
    },
    [isCloudUser],
  )

  const getTodayFeedings = useCallback(
    (petId: string) =>
      state.feedingLog.filter(
        (f) => f.petId === petId && !f.undone && isToday(f.timestamp),
      ),
    [state.feedingLog],
  )

  const getTodayCalories = useCallback(
    (petId: string) =>
      getTodayFeedings(petId).reduce((sum, f) => sum + f.calories, 0),
    [getTodayFeedings],
  )

  // ── Water actions ──
  const logWater = useCallback(
    (petId: string, amount: number, loggedBy?: string) => {
      const actor = loggedBy?.trim() || userFullName || 'Me'
      const entry: WaterLog = {
        id: generateId(),
        petId,
        amount,
        loggedBy: actor,
        timestamp: new Date().toISOString(),
      }
      setState((s) => ({
        ...s,
        waterLogs: [entry, ...s.waterLogs],
      }))

      if (isCloudUser && userId) {
        supabaseDb.addHydrationLog(userId, petId, amount, actor).then((saved) => {
          if (saved) {
            setState((s) => ({
              ...s,
              waterLogs: s.waterLogs.map((w) => (w.id === entry.id ? saved : w)),
            }))
          }
        }).catch(() => {})
      } else {
        api.logWater(petId, amount).catch(() => {})
      }
    },
    [isCloudUser, userId, userFullName],
  )

  const getTodayWater = useCallback(
    (petId: string) =>
      state.waterLogs
        .filter((w) => w.petId === petId && isToday(w.timestamp))
        .reduce((sum, w) => sum + w.amount, 0),
    [state.waterLogs],
  )

  const getHydrationTrend7Days = useCallback(
    (petId: string): DailyHydrationPoint[] => {
      const pet = state.pets.find((p) => p.id === petId)
      const goalMl = pet ? pet.waterGoal || calculateWaterGoal(pet.weight) : 500
      const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

      const totalsByDate = new Map<string, number>()
      for (const log of state.waterLogs) {
        if (log.petId !== petId) continue
        const key = toLocalDateKey(log.timestamp)
        if (!key) continue
        totalsByDate.set(key, (totalsByDate.get(key) || 0) + log.amount)
      }

      const points: DailyHydrationPoint[] = []
      const today = new Date()
      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(today)
        d.setDate(today.getDate() - offset)
        const dateKey = toLocalDateKey(d)
        points.push({
          dateKey,
          label: offset === 0 ? 'Today' : weekdayLabels[d.getDay()],
          amountMl: totalsByDate.get(dateKey) || 0,
          goalMl,
        })
      }
      return points
    },
    [state.pets, state.waterLogs],
  )

  // ── Weight actions ──
  const logWeight = useCallback(
    (petId: string, weight: number, notes?: string, date?: string) => {
      const logDate = date || new Date().toISOString()
      const newLog: WeightLog = {
        id: generateId(),
        petId,
        weight,
        date: logDate,
        notes,
      }

      const targetPet = state.pets.find((p) => p.id === petId)
      const nextCalories = targetPet
        ? calculateDailyCalories(weight, targetPet.species, targetPet.lifeStage, targetPet.neutered)
        : undefined
      const nextWaterGoal = calculateWaterGoal(weight)

      setState((s) => ({
        ...s,
        pets: s.pets.map((p) => {
          if (p.id !== petId) return p
          return {
            ...p,
            weight,
            dailyCalorieTarget: calculateDailyCalories(
              weight,
              p.species,
              p.lifeStage,
              p.neutered,
            ),
            waterGoal: nextWaterGoal,
          }
        }),
        weightLogs: [newLog, ...s.weightLogs],
      }))

      if (isCloudUser && userId) {
        supabaseDb.addWeightLog(userId, petId, weight, notes, logDate).then((saved) => {
          if (saved) {
            setState((s) => ({
              ...s,
              weightLogs: s.weightLogs.map((w) => (w.id === newLog.id ? saved : w)),
            }))
          }
        }).catch(() => {})

        if (targetPet && canEditPet(targetPet)) {
          supabaseDb
            .updatePet(petId, {
              weight,
              dailyCalorieTarget: nextCalories,
              waterGoal: nextWaterGoal,
            })
            .catch(() => {})
        }
      } else {
        api.logWeight(petId, weight, notes, logDate).catch(() => {})
      }
    },
    [state.pets, isCloudUser, userId, canEditPet],
  )

  const removeWeightLog = useCallback(
    (id: string) => {
      setState((s) => ({
        ...s,
        weightLogs: s.weightLogs.filter((w) => w.id !== id),
      }))

      if (isCloudUser) {
        supabaseDb.removeWeightLog(id).catch(() => {})
      }
    },
    [isCloudUser],
  )

  const getWeightHistory = useCallback(
    (petId: string) =>
      state.weightLogs
        .filter((w) => w.petId === petId)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [state.weightLogs],
  )

  // ── Task actions ──
  const addTask = useCallback(
    (data: Omit<ScheduleTask, 'id' | 'completed' | 'createdAt'>) => {
      const task: ScheduleTask = {
        ...data,
        id: generateId(),
        completed: false,
        createdAt: new Date().toISOString(),
      }
      setState((s) => ({
        ...s,
        tasks: [task, ...s.tasks],
      }))

      if (isCloudUser && userId) {
        supabaseDb.addCareTask(userId, task).then((saved) => {
          if (saved) {
            setState((s) => ({
              ...s,
              tasks: s.tasks.map((t) => (t.id === task.id ? saved : t)),
            }))
          }
        }).catch(() => {})
      } else {
        api.createTask(task).catch(() => {})
      }
    },
    [isCloudUser, userId],
  )

  const updateTask = useCallback(
    (id: string, updates: Partial<ScheduleTask>) => {
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
      }))

      if (isCloudUser) {
        supabaseDb.updateCareTask(id, updates).catch(() => {})
      }
    },
    [isCloudUser],
  )

  const completeTask = useCallback(
    (id: string, completedBy?: string) => {
      const actor = completedBy ?? userFullName ?? 'Me'
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                completed: true,
                completedBy: actor,
                completedAt: new Date().toISOString(),
              }
            : t,
        ),
      }))

      if (isCloudUser) {
        supabaseDb.updateCareTask(id, { completed: true, completedBy: actor }).catch(() => {})
      } else {
        api.completeTask(id, actor).catch(() => {})
      }
    },
    [isCloudUser, userFullName],
  )

  const snoozeTask = useCallback(
    (id: string, until: string) => {
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((t) =>
          t.id === id ? { ...t, snoozedUntil: until } : t,
        ),
      }))

      if (isCloudUser) {
        supabaseDb.updateCareTask(id, { snoozedUntil: until }).catch(() => {})
      }
    },
    [isCloudUser],
  )

  const removeTask = useCallback(
    (id: string) => {
      setState((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }))

      if (isCloudUser) {
        supabaseDb.deleteCareTask(id).catch(() => {})
      } else {
        api.deleteTask(id).catch(() => {})
      }
    },
    [isCloudUser],
  )

  const getPendingTasks = useCallback(
    (petId: string) =>
      state.tasks.filter(
        (t) =>
          t.petId === petId &&
          !t.completed &&
          (!t.snoozedUntil || new Date(t.snoozedUntil) <= new Date()),
      ),
    [state.tasks],
  )

  // ── Care Network actions ──
  const createCareNetwork = useCallback(
    async (input: {
      name: string
      description?: string
      connectExistingPets?: boolean
    }): Promise<{
      ok: boolean
      networkId?: string
      inviteCode?: string
      name?: string
      message?: string
    }> => {
      if (!userId) {
        return { ok: false, message: 'Please sign in to create a Care Network.' }
      }

      if (isCloudUser) {
        const res = await supabaseDb.createCareNetwork(input)
        if (res.migrationNeeded) {
          setCareNetworkMigrationNeeded(true)
        }
        if (res.ok) {
          await refreshCareNetwork()
          if (res.networkId) {
            setActiveNetworkId(res.networkId)
            const ptrKey = getActiveNetworkPointerKey(userId)
            if (ptrKey) saveToStorage(ptrKey, res.networkId)
          }
        }
        return res
      }

      // Demo / non-Supabase fallback
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const bytes = new Uint8Array(8)
      crypto.getRandomValues(bytes)
      let code = 'ANM-'
      for (let i = 0; i < 8; i++) {
        if (i === 4) code += '-'
        code += alphabet[bytes[i] % 32]
      }
      const newNet: CareNetwork = {
        id: generateId(),
        name: input.name.trim(),
        description: input.description?.trim() || undefined,
        ownerId: userId,
        ownerName: userFullName || 'Network Owner',
        inviteCode: code,
        inviteCodeStatus: 'active',
        avatarColor: '#164040',
        myRole: 'owner',
        memberCount: 1,
        petCount: input.connectExistingPets ? state.pets.length : 0,
        members: [
          {
            id: generateId(),
            networkId: 'demo',
            userId,
            name: userFullName || 'Network Owner',
            email: userEmail || undefined,
            color: '#44632f',
            role: 'owner',
            memberType: 'family_member',
            status: 'active',
            isOwner: true,
          },
        ],
        petIds: input.connectExistingPets ? state.pets.map((p) => p.id) : [],
        createdAt: new Date().toISOString(),
      }
      setCareNetworks((prev) => [...prev, newNet])
      setActiveNetworkId(newNet.id)
      return {
        ok: true,
        networkId: newNet.id,
        name: newNet.name,
        inviteCode: code,
      }
    },
    [userId, isCloudUser, refreshCareNetwork, userFullName, userEmail, state.pets],
  )

  const joinCareNetworkByCode = useCallback(
    async (
      code: string,
    ): Promise<{
      ok: boolean
      reason?: string
      networkId?: string
      networkName?: string
      message?: string
    }> => {
      if (!userId) {
        return { ok: false, message: 'Please sign in before joining a Care Network.' }
      }

      if (isCloudUser) {
        const res = await supabaseDb.joinCareNetworkByCode(code)
        if (res.migrationNeeded) {
          setCareNetworkMigrationNeeded(true)
        }
        if (res.ok) {
          await refreshCareNetwork()
          if (res.networkId) {
            setActiveNetworkId(res.networkId)
            const ptrKey = getActiveNetworkPointerKey(userId)
            if (ptrKey) saveToStorage(ptrKey, res.networkId)
          }
        }
        return res
      }

      const existing = careNetworks.find(
        (n) =>
          n.inviteCode &&
          n.inviteCodeStatus === 'active' &&
          n.inviteCode.toUpperCase() === code.trim().toUpperCase(),
      )
      if (existing) {
        return {
          ok: false,
          reason: 'already_member',
          networkId: existing.id,
          networkName: existing.name,
          message: `You are already a member of "${existing.name}".`,
        }
      }

      return {
        ok: false,
        reason: 'invalid_code',
        message: 'Invitation code not found. Please check the code and try again.',
      }
    },
    [userId, isCloudUser, refreshCareNetwork, careNetworks],
  )

  const regenerateNetworkCode = useCallback(
    async (
      networkId: string,
    ): Promise<{ ok: boolean; inviteCode?: string; message?: string }> => {
      if (isCloudUser) {
        const res = await supabaseDb.regenerateCareNetworkCode(networkId)
        if (res.ok) {
          await refreshCareNetwork()
        }
        return res
      }

      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const bytes = new Uint8Array(8)
      crypto.getRandomValues(bytes)
      let code = 'ANM-'
      for (let i = 0; i < 8; i++) {
        if (i === 4) code += '-'
        code += alphabet[bytes[i] % 32]
      }
      setCareNetworks((prev) =>
        prev.map((n) =>
          n.id === networkId
            ? { ...n, inviteCode: code, inviteCodeStatus: 'active' }
            : n,
        ),
      )
      return { ok: true, inviteCode: code }
    },
    [isCloudUser, refreshCareNetwork],
  )

  const revokeNetworkCode = useCallback(
    async (networkId: string): Promise<{ ok: boolean; message?: string }> => {
      if (isCloudUser) {
        const res = await supabaseDb.revokeCareNetworkCode(networkId)
        if (res.ok) {
          await refreshCareNetwork()
        }
        return res
      }

      setCareNetworks((prev) =>
        prev.map((n) =>
          n.id === networkId
            ? { ...n, inviteCode: null, inviteCodeStatus: 'revoked' }
            : n,
        ),
      )
      return { ok: true }
    },
    [isCloudUser, refreshCareNetwork],
  )

  const updateCareNetworkDetails = useCallback(
    async (
      networkId: string,
      updates: { name?: string; description?: string },
    ): Promise<boolean> => {
      if (isCloudUser) {
        const ok = await supabaseDb.updateCareNetwork(networkId, updates)
        if (ok) {
          await refreshCareNetwork()
        }
        return ok
      }

      setCareNetworks((prev) =>
        prev.map((n) =>
          n.id === networkId
            ? {
                ...n,
                name: updates.name !== undefined ? updates.name.trim() : n.name,
                description:
                  updates.description !== undefined
                    ? updates.description.trim() || undefined
                    : n.description,
              }
            : n,
        ),
      )
      return true
    },
    [isCloudUser, refreshCareNetwork],
  )

  const deleteCareNetwork = useCallback(
    async (networkId: string): Promise<boolean> => {
      if (isCloudUser) {
        const ok = await supabaseDb.deleteCareNetwork(networkId)
        if (ok) {
          await refreshCareNetwork()
        }
        return ok
      }

      setCareNetworks((prev) => prev.filter((n) => n.id !== networkId))
      return true
    },
    [isCloudUser, refreshCareNetwork],
  )

  const inviteNetworkMember = useCallback(
    async (input: {
      networkId: string
      email: string
      name?: string
      role: Exclude<CareNetworkRole, 'owner'>
      memberType: CareMemberType
    }): Promise<{ ok: boolean; message?: string }> => {
      if (!userId) {
        return { ok: false, message: 'Please sign in first.' }
      }
      const colors = ['#44632f', '#164040', '#b5432f', '#8b6914', '#6b21a8', '#0e7490']
      const targetNet = careNetworks.find((n) => n.id === input.networkId)
      const color = colors[(targetNet?.members.length ?? 1) % colors.length]
      const inviterName = userFullName || 'Network Owner'

      if (isCloudUser) {
        const res = await supabaseDb.inviteNetworkMember({
          networkId: input.networkId,
          email: input.email,
          name: input.name,
          role: input.role,
          memberType: input.memberType,
          color,
          invitedByUserId: userId,
          invitedByName: inviterName,
        })
        if (res.ok) {
          await refreshCareNetwork()
        }
        return { ok: res.ok, message: res.message }
      }

      const cleanEmail = input.email.trim().toLowerCase()
      setCareNetworks((prev) =>
        prev.map((n) =>
          n.id === input.networkId
            ? {
                ...n,
                members: [
                  ...n.members,
                  {
                    id: generateId(),
                    networkId: n.id,
                    name: input.name?.trim() || cleanEmail.split('@')[0],
                    email: cleanEmail,
                    color,
                    role: input.role,
                    memberType: input.memberType,
                    status: 'invited',
                    isOwner: false,
                    invitedByName: inviterName,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : n,
        ),
      )
      return { ok: true }
    },
    [userId, careNetworks, userFullName, isCloudUser, refreshCareNetwork],
  )

  const updateNetworkMember = useCallback(
    async (
      memberId: string,
      updates: {
        role?: Exclude<CareNetworkRole, 'owner'>
        memberType?: CareMemberType
      },
    ): Promise<boolean> => {
      if (isCloudUser) {
        const ok = await supabaseDb.updateNetworkMember(memberId, updates)
        if (ok) {
          await refreshCareNetwork()
        }
        return ok
      }

      setCareNetworks((prev) =>
        prev.map((n) => ({
          ...n,
          members: n.members.map((m) =>
            m.id === memberId && !m.isOwner ? { ...m, ...updates } : m,
          ),
        })),
      )
      return true
    },
    [isCloudUser, refreshCareNetwork],
  )

  const removeNetworkMember = useCallback(
    async (memberId: string): Promise<boolean> => {
      if (isCloudUser) {
        const ok = await supabaseDb.removeNetworkMember(memberId)
        if (ok) {
          await refreshCareNetwork()
        }
        return ok
      }

      setCareNetworks((prev) =>
        prev.map((n) => ({
          ...n,
          members: n.members.filter((m) => m.id !== memberId || m.isOwner),
        })),
      )
      return true
    },
    [isCloudUser, refreshCareNetwork],
  )

  const acceptIncomingInvite = useCallback(
    async (
      inviteId: string,
    ): Promise<{ ok: boolean; networkId?: string; message: string }> => {
      if (!userId) {
        return { ok: false, message: 'Please sign in first.' }
      }
      if (isCloudUser) {
        const res = await supabaseDb.acceptNetworkInvite(inviteId)
        if (res.ok) {
          await refreshCareNetwork()
          if (res.networkId) {
            setActiveNetworkId(res.networkId)
            const ptrKey = getActiveNetworkPointerKey(userId)
            if (ptrKey) saveToStorage(ptrKey, res.networkId)
          }
          return {
            ok: true,
            networkId: res.networkId,
            message: `Joined "${res.networkName || 'Care Network'}"!`,
          }
        }
        return {
          ok: false,
          message: res.message || 'Unable to accept Member Invitation.',
        }
      }
      return { ok: false, message: 'Supabase connection required.' }
    },
    [userId, isCloudUser, refreshCareNetwork],
  )

  const declineIncomingInvite = useCallback(
    async (inviteId: string): Promise<void> => {
      if (isCloudUser) {
        await supabaseDb.declineNetworkInvite(inviteId)
      }
      setIncomingInvites((prev) => prev.filter((inv) => inv.id !== inviteId))
    },
    [isCloudUser],
  )

  const leaveCareNetwork = useCallback(
    async (networkId: string): Promise<boolean> => {
      const targetNet = careNetworks.find((n) => n.id === networkId)
      const myMemberRow = targetNet?.members.find(
        (m) => m.userId === userId && !m.isOwner,
      )
      if (!myMemberRow) return false

      if (isCloudUser) {
        const ok = await supabaseDb.removeNetworkMember(myMemberRow.id)
        if (ok) {
          await refreshCareNetwork()
        }
        return ok
      }

      setCareNetworks((prev) => prev.filter((n) => n.id !== networkId))
      return true
    },
    [careNetworks, userId, isCloudUser, refreshCareNetwork],
  )

  const syncNetworkPets = useCallback(
    async (networkId: string, petIds: string[]): Promise<boolean> => {
      if (!userId) return false
      if (isCloudUser) {
        const ok = await supabaseDb.setNetworkPets(networkId, petIds, userId)
        if (ok) {
          await refreshCareNetwork()
        }
        return ok
      }

      setCareNetworks((prev) =>
        prev.map((n) =>
          n.id === networkId ? { ...n, petIds, petCount: petIds.length } : n,
        ),
      )
      return true
    },
    [userId, isCloudUser, refreshCareNetwork],
  )

  // Legacy addMember / removeMember compatibility
  const addMember = useCallback(
    (
      name: string,
      options?: {
        role?: HouseholdMember['role']
        email?: string
        status?: HouseholdMember['status']
        avatarUrl?: string
      },
    ) => {
      const colors = ['#44632f', '#164040', '#b5432f', '#8b6914', '#6b21a8', '#0e7490']
      const memberColor = colors[state.household.length % colors.length]
      const tempMember: HouseholdMember = {
        id: generateId(),
        name,
        color: memberColor,
        isOwner: false,
        role: options?.role || 'member',
        email: options?.email,
        status: options?.status || 'active',
        avatarUrl: options?.avatarUrl,
      }

      setState((s) => ({
        ...s,
        household: [...s.household, tempMember],
      }))

      if (isCloudUser && userId) {
        supabaseDb
          .addHouseholdMember(userId, name, memberColor, false, options)
          .then((created) => {
            if (created) {
              setState((s) => ({
                ...s,
                household: s.household.map((h) => (h.id === tempMember.id ? created : h)),
              }))
            }
          })
          .catch(() => {})
      } else {
        api.addHouseholdMember(name).catch(() => {})
      }
    },
    [state.household.length, isCloudUser, userId],
  )

  const removeMember = useCallback(
    (id: string) => {
      setState((s) => ({
        ...s,
        household: s.household.filter((m) => m.id !== id || m.isOwner),
      }))
    },
    [],
  )

  // ── Custom food actions ──
  const addCustomFood = useCallback(
    (food: Omit<FoodItem, 'id' | 'verified' | 'isCustom'>) => {
      const customFoodItem: FoodItem = {
        ...food,
        id: generateId(),
        verified: false,
        isCustom: true,
      }

      setState((s) => ({
        ...s,
        customFoods: [...s.customFoods, customFoodItem],
      }))

      if (isCloudUser && userId) {
        supabaseDb.addCustomFood(userId, food).then((saved) => {
          if (saved) {
            setState((s) => ({
              ...s,
              customFoods: s.customFoods.map((f) => (f.id === customFoodItem.id ? saved : f)),
            }))
          }
        }).catch(() => {})
      } else {
        api.addCustomFood(customFoodItem as unknown as Record<string, unknown>).catch(() => {})
      }
    },
    [isCloudUser, userId],
  )

  const updateCustomFood = useCallback(
    (id: string, updates: Partial<FoodItem>) => {
      const isCustom = state.customFoods.some((f) => f.id === id)
      setState((s) => {
        if (s.customFoods.some((f) => f.id === id)) {
          return {
            ...s,
            customFoods: s.customFoods.map((f) => (f.id === id ? { ...f, ...updates } : f)),
          }
        }
        return {
          ...s,
          foodOverrides: {
            ...(s.foodOverrides ?? {}),
            [id]: { ...(s.foodOverrides?.[id] ?? {}), ...updates },
          },
        }
      })

      if (isCloudUser && isCustom) {
        supabaseDb.updateCustomFood(id, updates).catch(() => {})
      }
    },
    [isCloudUser, state.customFoods],
  )

  const removeCustomFood = useCallback(
    (id: string) => {
      const isCustom = state.customFoods.some((f) => f.id === id)
      setState((s) => {
        if (s.customFoods.some((f) => f.id === id)) {
          return {
            ...s,
            customFoods: s.customFoods.filter((f) => f.id !== id),
          }
        }
        const nextOverrides = { ...(s.foodOverrides ?? {}) }
        delete nextOverrides[id]
        const prevHidden = s.hiddenFoodIds ?? []
        return {
          ...s,
          foodOverrides: nextOverrides,
          hiddenFoodIds: prevHidden.includes(id) ? prevHidden : [...prevHidden, id],
        }
      })

      if (isCustom) {
        if (isCloudUser) {
          supabaseDb.deleteCustomFood(id).catch(() => {})
        } else {
          api.deleteCustomFood(id).catch(() => {})
        }
      }
    },
    [isCloudUser, state.customFoods],
  )

  const restoreHiddenFoods = useCallback(() => {
    setState((s) => ({
      ...s,
      hiddenFoodIds: [],
    }))
  }, [])

  const getAllFoods = useCallback((): FoodItem[] => {
    const hiddenSet = new Set(state.hiddenFoodIds ?? [])
    const overrides = state.foodOverrides ?? {}
    const seenKeys = new Set(
      builtinFoods.map((f) => `${f.brand.toLowerCase()}::${f.name.toLowerCase()}`),
    )
    const uniqueVerified = verifiedCloudFoods.filter(
      (f) => !seenKeys.has(`${f.brand.toLowerCase()}::${f.name.toLowerCase()}`),
    )
    const baseFoods = [...builtinFoods, ...uniqueVerified]
      .filter((f) => !hiddenSet.has(f.id))
      .map((f) => (overrides[f.id] ? { ...f, ...overrides[f.id] } : f))
    const visibleCustom = state.customFoods.filter((f) => !hiddenSet.has(f.id))
    return [...baseFoods, ...visibleCustom]
  }, [verifiedCloudFoods, state.customFoods, state.hiddenFoodIds, state.foodOverrides])

  // ── Live Activity Ticker selector ──
  const getRecentActivity = useCallback(
    (petId?: string, limit = 15): ActivityTickerItem[] => {
      const petNameById = new Map(state.pets.map((p) => [p.id, p.name]))
      const fallbackActor = userFullName || 'Owner'
      const items: ActivityTickerItem[] = []

      for (const f of state.feedingLog) {
        if (f.undone) continue
        if (petId && f.petId !== petId) continue
        items.push({
          id: `meal-${f.id}`,
          petId: f.petId,
          petName: petNameById.get(f.petId) || 'Pet',
          kind: 'meal',
          summary: `${f.foodName} (${f.portion}${f.unit}, ${f.calories} kcal)`,
          actor: f.fedBy || fallbackActor,
          timestamp: f.timestamp,
        })
      }

      for (const w of state.waterLogs) {
        if (petId && w.petId !== petId) continue
        items.push({
          id: `water-${w.id}`,
          petId: w.petId,
          petName: petNameById.get(w.petId) || 'Pet',
          kind: 'water',
          summary: `Logged ${w.amount}ml water`,
          actor: w.loggedBy || fallbackActor,
          timestamp: w.timestamp,
        })
      }

      for (const wl of state.weightLogs) {
        if (petId && wl.petId !== petId) continue
        items.push({
          id: `weight-${wl.id}`,
          petId: wl.petId,
          petName: petNameById.get(wl.petId) || 'Pet',
          kind: 'weight',
          summary: `Weighed ${wl.weight} kg`,
          actor: fallbackActor,
          timestamp: wl.date,
        })
      }

      for (const t of state.tasks) {
        if (!t.completed || !t.completedAt) continue
        if (petId && t.petId !== petId) continue
        items.push({
          id: `task-${t.id}`,
          petId: t.petId,
          petName: petNameById.get(t.petId) || 'Pet',
          kind: 'task',
          summary: `Completed ${t.title}`,
          actor: t.completedBy || fallbackActor,
          timestamp: t.completedAt,
        })
      }

      return items
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, limit)
    },
    [state.pets, state.feedingLog, state.waterLogs, state.weightLogs, state.tasks, userFullName],
  )

  return (
    <AppContext.Provider
      value={{
        ...state,
        household: effectiveHousehold,
        activePet,
        addPet,
        updatePet,
        removePet,
        setActivePet,
        logFeeding,
        logMeal: logFeeding,
        undoFeeding,
        getTodayFeedings,
        getTodayCalories,
        logWater,
        getTodayWater,
        getHydrationTrend7Days,
        logWeight,
        removeWeightLog,
        getWeightHistory,
        addTask,
        updateTask,
        completeTask,
        snoozeTask,
        removeTask,
        getPendingTasks,
        careNetworks,
        activeNetworkId,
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
        addMember,
        removeMember,
        canEditPet,
        canDeletePet,
        canManageSchedules,
        canLogCareForPet,
        addCustomFood,
        updateCustomFood,
        removeCustomFood,
        restoreHiddenFoods,
        getAllFoods,
        getRecentActivity,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
