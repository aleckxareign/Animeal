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
  FoodItem,
  ActivityTickerItem,
  DailyHydrationPoint,
} from '../types'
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
  // Household actions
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

// ───────── Provider ─────────
export function AppProvider({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const userFullName = user?.fullName ?? null

  return (
    <AppProviderInner
      key={preview ? 'preview' : (userId ?? 'anon')}
      userId={userId}
      userFullName={userFullName}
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
  preview,
}: {
  children: ReactNode
  userId: string | null
  userFullName: string | null
  preview: boolean
}) {
  const isCloudUser = Boolean(isSupabaseConfigured && userId && userId !== 'demo-user-id')

  const [state, setState] = useState<AppState>(() => {
    if (preview) return previewState
    const key = getUserStorageKey(userId)
    return key ? loadFromStorage(key, defaultState) : defaultState
  })
  const [verifiedCloudFoods, setVerifiedCloudFoods] = useState<FoodItem[]>([])

  // Persist changes only to the active authenticated user's isolated cache key
  useEffect(() => {
    if (preview) return
    const key = getUserStorageKey(userId)
    if (key) {
      saveToStorage(key, state)
    }
  }, [state, preview, userId])

  // Fetch initial state for this mounted user session
  useEffect(() => {
    if (preview || !userId) return
    let cancelled = false

    async function syncData() {
      // 1. Single source of truth: Supabase PostgreSQL for authenticated users
      if (isCloudUser && userId) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return
        try {
          const [dbPets, dbFeedings, dbFoods, dbWater, dbWeight, dbTasks, dbHousehold] = await Promise.all([
            supabaseDb.getPets(userId),
            supabaseDb.getFeedings(userId),
            supabaseDb.getFoods(userId),
            supabaseDb.getHydrationLogs(userId),
            supabaseDb.getWeightLogs(userId),
            supabaseDb.getCareTasks(userId),
            supabaseDb.getHouseholdMembers(userId),
          ])

          if (cancelled) return

          const ownerMember: HouseholdMember = {
            id: 'owner',
            name: userFullName || 'Me',
            color: '#44632f',
            isOwner: true,
            role: 'owner',
            status: 'active',
          }

          setVerifiedCloudFoods(dbFoods.filter((f) => f.verified))
          setState((prev) => ({
            ...prev,
            pets: dbPets,
            activePetId:
              dbPets.some((p) => p.id === prev.activePetId)
                ? prev.activePetId
                : dbPets[0]?.id ?? null,
            feedingLog: dbFeedings,
            customFoods: dbFoods.filter((f) => f.isCustom),
            waterLogs: dbWater,
            weightLogs: dbWeight,
            tasks: dbTasks,
            household:
              dbHousehold.length > 0
                ? [ownerMember, ...dbHousehold.filter((h) => !h.isOwner)]
                : [ownerMember],
          }))
          return
        } catch (err) {
          console.warn('Supabase initial fetch fallback to user local cache:', err)
          return
        }
      }

      // 2. Fallback to Express backend strictly for offline/demo mode
      try {
        const [backendPets, backendHousehold, backendTasks, backendFeedings] = await Promise.all([
          api.getPets().catch(() => [] as Pet[]),
          api.getHousehold().catch(() => [] as HouseholdMember[]),
          api.getTasks().catch(() => [] as ScheduleTask[]),
          api.getFeedings().catch(() => [] as FeedingEntry[]),
        ])
        if (cancelled) return

        setState((prev) => {
          const hasLocalPets = prev.pets.length > 0
          const mergedPets = hasLocalPets ? prev.pets : backendPets.length > 0 ? backendPets : prev.pets
          const activePetId = prev.activePetId || mergedPets[0]?.id || null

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
        // Fallback to local storage state seamlessly
      }
    }

    syncData()
    return () => {
      cancelled = true
    }
  }, [isCloudUser, userId, userFullName, preview])

  const activePet =
    state.pets.find((p) => p.id === state.activePetId) ?? state.pets[0] ?? null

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
      }

      setState((s) => ({
        ...s,
        pets: [...s.pets, pet],
        activePetId: s.pets.length === 0 ? pet.id : s.activePetId,
      }))

      if (isCloudUser && userId) {
        supabaseDb.createPet(userId, pet).then((created) => {
          if (created) {
            setState((s) => ({
              ...s,
              pets: s.pets.map((p) => (p.id === pet.id ? created : p)),
              activePetId: s.activePetId === pet.id ? created.id : s.activePetId,
            }))
          }
        }).catch(() => {})
      } else {
        api.createPet(data).catch(() => {})
      }

      return pet
    },
    [isCloudUser, userId],
  )

  const updatePet = useCallback(
    (id: string, data: Partial<Pet>) => {
      const existingPet = state.pets.find((p) => p.id === id)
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
    [state.pets, isCloudUser],
  )

  const removePet = useCallback(
    (id: string) => {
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
    [isCloudUser],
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

        if (targetPet) {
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
    [state.pets, isCloudUser, userId],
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

  // ── Household actions ──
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
        role: options?.role || 'caregiver',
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

      if (isCloudUser) {
        supabaseDb.removeHouseholdMember(id).catch(() => {})
      } else {
        api.deleteHouseholdMember(id).catch(() => {})
      }
    },
    [isCloudUser],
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
        addMember,
        removeMember,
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
