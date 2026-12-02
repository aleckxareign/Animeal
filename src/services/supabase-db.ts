import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { normalizeInvitationCode } from '../utils/care-network'
import type {
  Pet,
  FeedingEntry,
  FoodItem,
  WaterLog,
  WeightLog,
  ScheduleTask,
  PortionUnit,
  HouseholdMember,
  CareNetwork,
  CareNetworkMember,
  CareNetworkInvitation,
  CareNetworkRole,
  CareMemberType,
  Vet,
} from '../types'

async function careNetworkBackendBridge<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T | null> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {}),
    }
    const res = await fetch(`/api/care-networks${endpoint}`, {
      ...options,
      headers: {
        ...headers,
        ...((options.headers as Record<string, string>) || {}),
      },
    })
    const json = await res.json().catch(() => null)
    return json as T | null
  } catch {
    return null
  }
}

function isMissingCareNetworkSchemaError(err: {
  code?: string
  message?: string
} | null): boolean {
  if (!err) return false
  const code = err.code || ''
  const msg = err.message || ''
  return (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    /care_networks|care_network_members|care_network_pets|create_care_network|join_care_network_by_code|regenerate_care_network_code|revoke_care_network_code|accept_care_network_invite/i.test(
      msg,
    )
  )
}

/**
 * Type-safe, high-performance database service mapping Supabase PostgreSQL tables
 * to Animeal frontend models with snake_case <-> camelCase mapping, query bounding,
 * and robust error handling.
 */
export const supabaseDb = {
  // =========================================================================
  // 1. PETS
  // =========================================================================

  async getPets(userId: string): Promise<Pet[]> {
    if (!isSupabaseConfigured || !userId) return []
    try {
      const { data, error } = await supabase
        .from('pets')
        .select('*')
        .order('created_at', { ascending: true })

      if (error) throw error
      if (!data) return []

      const roleRank: Record<CareNetworkRole, number> = {
        owner: 4,
        admin: 3,
        member: 2,
        viewer: 1,
      }
      const petRoleMap = new Map<string, CareNetworkRole>()
      const petOwnerNameMap = new Map<string, string>()
      const petNetworksMap = new Map<string, string[]>()

      try {
        const [{ data: netPets }, { data: myMemberships }, { data: networks }] =
          await Promise.all([
            supabase.from('care_network_pets').select('network_id, pet_id'),
            supabase
              .from('care_network_members')
              .select('network_id, role')
              .eq('user_id', userId)
              .eq('status', 'active'),
            supabase.from('care_networks').select('id, owner_id, owner_name'),
          ])

        const myRoleByNet = new Map<string, CareNetworkRole>()
        const netOwnerNameByNet = new Map<string, string>()

        if (networks) {
          for (const n of networks) {
            if (n.owner_id === userId) {
              myRoleByNet.set(n.id, 'owner')
            }
            if (n.owner_name) {
              netOwnerNameByNet.set(n.id, String(n.owner_name))
            }
          }
        }

        if (myMemberships) {
          for (const m of myMemberships) {
            const role: CareNetworkRole =
              m.role === 'owner' ||
              m.role === 'admin' ||
              m.role === 'viewer'
                ? m.role
                : 'member'
            const prev = myRoleByNet.get(m.network_id)
            if (!prev || roleRank[role] > roleRank[prev]) {
              myRoleByNet.set(m.network_id, role)
            }
          }
        }

        if (netPets) {
          for (const link of netPets) {
            const list = petNetworksMap.get(link.pet_id) || []
            if (!list.includes(link.network_id)) {
              list.push(link.network_id)
              petNetworksMap.set(link.pet_id, list)
            }

            const roleInNet = myRoleByNet.get(link.network_id)
            if (roleInNet) {
              const existingRole = petRoleMap.get(link.pet_id)
              if (!existingRole || roleRank[roleInNet] > roleRank[existingRole]) {
                petRoleMap.set(link.pet_id, roleInNet)
              }
            }

            const ownerLabel = netOwnerNameByNet.get(link.network_id)
            if (ownerLabel && !petOwnerNameMap.has(link.pet_id)) {
              petOwnerNameMap.set(link.pet_id, ownerLabel)
            }
          }
        }
      } catch {
        // Safe fallback before Care Networks SQL migration is run
      }

      const sharedOwnerIds = Array.from(
        new Set(
          data
            .map((r) => String(r.user_id || ''))
            .filter((uid) => Boolean(uid) && uid !== userId),
        ),
      )
      const ownerNameByOwner = new Map<string, string>()

      if (sharedOwnerIds.length > 0) {
        try {
          const { data: ownerProfiles } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', sharedOwnerIds)

          if (ownerProfiles) {
            for (const p of ownerProfiles) {
              if (p.id && p.full_name) {
                ownerNameByOwner.set(p.id, String(p.full_name))
              }
            }
          }
        } catch {
          // Ignore profile lookup errors
        }
      }

      const seenIds = new Set<string>()
      const mappedPets: Pet[] = []

      for (const row of data) {
        if (!row.id || seenIds.has(row.id)) continue
        seenIds.add(row.id)
        const isShared = Boolean(row.user_id && row.user_id !== userId)
        mappedPets.push({
          id: row.id,
          name: row.name,
          species: row.species,
          breed: row.breed,
          weight: Number(row.weight_kg),
          age: Number(row.age_years),
          neutered: Boolean(row.neutered),
          sex: row.sex || 'unknown',
          dietaryPreference: row.dietary_preference || 'any',
          preferredFoods: row.preferred_foods || [],
          avoidedFoods: row.avoided_foods || [],
          lifeStage: row.life_stage,
          avatarEmoji: row.avatar_emoji || (row.species === 'cat' ? '🐱' : '🐕'),
          avatarUrl: row.avatar_url || undefined,
          dailyCalorieTarget: Number(row.daily_rer_target),
          waterGoal: Number(row.water_goal_ml),
          createdAt: row.created_at,
          ownerId: row.user_id || userId,
          isShared,
          ownerName: isShared
            ? petOwnerNameMap.get(row.id) ||
              ownerNameByOwner.get(row.user_id) ||
              'Care Network'
            : undefined,
          accessRole: isShared
            ? petRoleMap.get(row.id) || 'member'
            : 'owner',
          networkIds: petNetworksMap.get(row.id) || [],
        })
      }

      return mappedPets
    } catch (err) {
      console.error('Failed to load pets from Supabase:', err)
      return []
    }
  },

  async createPet(
    userId: string,
    pet: Omit<Pet, 'id' | 'createdAt'> & { id?: string }
  ): Promise<Pet | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('pets')
        .insert({
          ...(pet.id ? { id: pet.id } : {}),
          user_id: userId,
          name: pet.name.trim(),
          species: pet.species,
          breed: pet.breed.trim(),
          weight_kg: pet.weight,
          age_years: pet.age,
          neutered: pet.neutered,
          sex: pet.sex || 'unknown',
          dietary_preference: pet.dietaryPreference || 'any',
          preferred_foods: pet.preferredFoods || [],
          avoided_foods: pet.avoidedFoods || [],
          life_stage: pet.lifeStage,
          avatar_emoji: pet.avatarEmoji,
          avatar_url: pet.avatarUrl || null,
          daily_rer_target: pet.dailyCalorieTarget,
          water_goal_ml: pet.waterGoal,
        })
        .select()
        .single()

      if (error) throw error
      if (!data) return null

      return {
        id: data.id,
        name: data.name,
        species: data.species,
        breed: data.breed,
        weight: Number(data.weight_kg),
        age: Number(data.age_years),
        neutered: Boolean(data.neutered),
        sex: data.sex || 'unknown',
        dietaryPreference: data.dietary_preference || 'any',
        preferredFoods: data.preferred_foods || [],
        avoidedFoods: data.avoided_foods || [],
        lifeStage: data.life_stage,
        avatarEmoji: data.avatar_emoji,
        avatarUrl: data.avatar_url || undefined,
        dailyCalorieTarget: Number(data.daily_rer_target),
        waterGoal: Number(data.water_goal_ml),
        createdAt: data.created_at,
      }
    } catch (err) {
      console.error('Failed to create pet in Supabase:', err)
      return null
    }
  },

  async updatePet(petId: string, updates: Partial<Pet>): Promise<boolean> {
    if (!isSupabaseConfigured || !petId) return false
    try {
      const payload: Record<string, unknown> = {}
      if (updates.name !== undefined) payload.name = updates.name.trim()
      if (updates.species !== undefined) payload.species = updates.species
      if (updates.breed !== undefined) payload.breed = updates.breed.trim()
      if (updates.weight !== undefined) payload.weight_kg = updates.weight
      if (updates.age !== undefined) payload.age_years = updates.age
      if (updates.neutered !== undefined) payload.neutered = updates.neutered
      if (updates.sex !== undefined) payload.sex = updates.sex
      if (updates.dietaryPreference !== undefined) payload.dietary_preference = updates.dietaryPreference
      if (updates.preferredFoods !== undefined) payload.preferred_foods = updates.preferredFoods
      if (updates.avoidedFoods !== undefined) payload.avoided_foods = updates.avoidedFoods
      if (updates.lifeStage !== undefined) payload.life_stage = updates.lifeStage
      if (updates.avatarEmoji !== undefined) payload.avatar_emoji = updates.avatarEmoji
      if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl || null
      if (updates.dailyCalorieTarget !== undefined) payload.daily_rer_target = updates.dailyCalorieTarget
      if (updates.waterGoal !== undefined) payload.water_goal_ml = updates.waterGoal
      payload.updated_at = new Date().toISOString()

      const { error } = await supabase.from('pets').update(payload).eq('id', petId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to update pet in Supabase:', err)
      return false
    }
  },

  async deletePet(petId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !petId) return false
    try {
      const { error } = await supabase.from('pets').delete().eq('id', petId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to delete pet in Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 2. FEEDING LOGS
  // =========================================================================

  /**
   * Fetches feeding logs with optional petId and limit.
   * Default limit of 100 prevents unbounded memory and payload sizes.
   */
  async getFeedings(userId: string, petId?: string, limit = 100): Promise<FeedingEntry[]> {
    if (!isSupabaseConfigured || !userId) return []
    try {
      let query = supabase
        .from('feeding_logs')
        .select('*')
        .order('fed_at', { ascending: false })
        .limit(limit)

      if (petId) {
        query = query.eq('pet_id', petId)
      }

      const { data, error } = await query
      if (error) throw error
      if (!data) return []

      return data.map((row) => ({
        id: row.id,
        petId: row.pet_id,
        foodId: row.food_id || '',
        foodName: row.food_name,
        brand: row.brand || undefined,
        portion: Number(row.portion_amount ?? row.portion_g),
        portionAmount: row.portion_amount != null ? Number(row.portion_amount) : undefined,
        unit: (row.portion_unit || 'g') as PortionUnit,
        calories: Number(row.calories_consumed),
        protein: Number(row.protein_g || 0),
        fat: Number(row.fat_g || 0),
        fiber: Number(row.fiber_g || 0),
        fedBy: row.fed_by_name || 'Owner',
        undone: Boolean(row.undone),
        timestamp: row.fed_at,
      }))
    } catch (err) {
      console.error('Failed to load feeding logs from Supabase:', err)
      return []
    }
  },

  /**
   * High-efficiency query fetching only today's feeding records for calorie calculation
   */
  async getTodayFeedings(userId: string, petId: string): Promise<FeedingEntry[]> {
    if (!isSupabaseConfigured || !userId || !petId) return []
    try {
      const startOfDay = new Date()
      startOfDay.setHours(0, 0, 0, 0)

      const { data, error } = await supabase
        .from('feeding_logs')
        .select('*')
        .eq('pet_id', petId)
        .gte('fed_at', startOfDay.toISOString())
        .order('fed_at', { ascending: false })

      if (error) throw error
      if (!data) return []

      return data.map((row) => ({
        id: row.id,
        petId: row.pet_id,
        foodId: row.food_id || '',
        foodName: row.food_name,
        brand: row.brand || undefined,
        portion: Number(row.portion_amount ?? row.portion_g),
        portionAmount: row.portion_amount != null ? Number(row.portion_amount) : undefined,
        unit: (row.portion_unit || 'g') as PortionUnit,
        calories: Number(row.calories_consumed),
        protein: Number(row.protein_g || 0),
        fat: Number(row.fat_g || 0),
        fiber: Number(row.fiber_g || 0),
        fedBy: row.fed_by_name || 'Owner',
        undone: Boolean(row.undone),
        timestamp: row.fed_at,
      }))
    } catch (err) {
      console.error('Failed to fetch today feedings from Supabase:', err)
      return []
    }
  },

  async addFeeding(
    userId: string,
    entry: Omit<FeedingEntry, 'id' | 'timestamp'> & { timestamp?: string },
    portionGrams?: number
  ): Promise<FeedingEntry | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('feeding_logs')
        .insert({
          user_id: userId,
          pet_id: entry.petId,
          food_id: entry.foodId,
          food_name: entry.foodName,
          brand: entry.brand || entry.foodName,
          portion_g: Math.max(0, portionGrams ?? entry.portion),
          portion_amount: Math.max(0, entry.portion),
          portion_unit: entry.unit || 'g',
          calories_consumed: Math.max(0, entry.calories),
          protein_g: Math.max(0, entry.protein || 0),
          fat_g: Math.max(0, entry.fat || 0),
          fiber_g: Math.max(0, entry.fiber || 0),
          fed_by_name: entry.fedBy || 'Owner',
          fed_at: entry.timestamp || new Date().toISOString(),
        })
        .select()
        .single()

      if (error) throw error
      if (!data) return null

      return {
        id: data.id,
        petId: data.pet_id,
        foodId: data.food_id || '',
        foodName: data.food_name,
        brand: data.brand || undefined,
        portion: Number(data.portion_amount ?? data.portion_g),
        portionAmount: data.portion_amount != null ? Number(data.portion_amount) : undefined,
        unit: (data.portion_unit || 'g') as PortionUnit,
        calories: Number(data.calories_consumed),
        protein: Number(data.protein_g || 0),
        fat: Number(data.fat_g || 0),
        fiber: Number(data.fiber_g || 0),
        fedBy: data.fed_by_name,
        undone: Boolean(data.undone),
        timestamp: data.fed_at,
      }
    } catch (err) {
      console.error('Failed to save feeding log in Supabase:', err)
      return null
    }
  },

  async updateFeeding(
    feedingId: string,
    updates: Partial<FeedingEntry>
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !feedingId) return false
    try {
      const payload: Record<string, unknown> = {}
      if (updates.portion !== undefined) payload.portion_g = Math.max(0, updates.portion)
      if (updates.unit !== undefined) payload.portion_unit = updates.unit
      if (updates.calories !== undefined) payload.calories_consumed = Math.max(0, updates.calories)
      if (updates.protein !== undefined) payload.protein_g = Math.max(0, updates.protein)
      if (updates.fat !== undefined) payload.fat_g = Math.max(0, updates.fat)
      if (updates.fiber !== undefined) payload.fiber_g = Math.max(0, updates.fiber)
      if (updates.foodName !== undefined) payload.food_name = updates.foodName
      if (updates.fedBy !== undefined) payload.fed_by_name = updates.fedBy
      if (updates.undone !== undefined) payload.undone = updates.undone

      const { error } = await supabase.from('feeding_logs').update(payload).eq('id', feedingId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to update feeding log in Supabase:', err)
      return false
    }
  },

  async deleteFeeding(feedingId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !feedingId) return false
    try {
      const { error } = await supabase.from('feeding_logs').delete().eq('id', feedingId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to delete feeding log in Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 3. FOOD CATALOG & CUSTOM FOODS
  // =========================================================================

  async getFoods(userId?: string): Promise<FoodItem[]> {
    if (!isSupabaseConfigured) return []
    try {
      let query = supabase.from('foods').select('*')
      if (userId) {
        query = query.or(`verified.eq.true,user_id.eq.${userId}`)
      } else {
        query = query.eq('verified', true)
      }

      const { data, error } = await query.order('brand', { ascending: true })
      if (error) throw error
      if (!data) return []

      return data.map((row) => ({
        id: row.id,
        name: row.name,
        brand: row.brand,
        species: row.species || ['dog'],
        category: row.category,
        lifeStageSuitability: row.life_stage_suitability || ['adult'],
        caloriesPer100g: Number(row.calories_per_100g),
        protein: Number(row.protein_pct),
        fat: Number(row.fat_pct),
        fiber: Number(row.fiber_pct),
        moisture: Number(row.moisture_pct),
        servingSize: Number(row.serving_size_g || 100),
        servingUnit: row.serving_unit || 'g',
        price: Number(row.price_php || 0),
        packageSize: Number(row.package_size_g || 1000),
        pricePerCalorie: row.price_per_calorie ? Number(row.price_per_calorie) : undefined,
        verified: Boolean(row.verified),
        isCustom: Boolean(row.is_custom),
      }))
    } catch (err) {
      console.error('Failed to load foods from Supabase:', err)
      return []
    }
  },

  async addCustomFood(
    userId: string,
    food: Omit<FoodItem, 'id' | 'verified' | 'isCustom'>
  ): Promise<FoodItem | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('foods')
        .insert({
          user_id: userId,
          name: food.name.trim(),
          brand: food.brand.trim(),
          species: food.species,
          category: food.category,
          life_stage_suitability: food.lifeStageSuitability,
          calories_per_100g: food.caloriesPer100g,
          protein_pct: food.protein,
          fat_pct: food.fat,
          fiber_pct: food.fiber,
          moisture_pct: food.moisture,
          serving_size_g: food.servingSize,
          serving_unit: food.servingUnit,
          price_php: food.price,
          package_size_g: food.packageSize,
          price_per_calorie: food.pricePerCalorie,
          verified: false,
          is_custom: true,
        })
        .select()
        .single()

      if (error) throw error
      if (!data) return null

      return {
        id: data.id,
        name: data.name,
        brand: data.brand,
        species: data.species,
        category: data.category,
        lifeStageSuitability: data.life_stage_suitability,
        caloriesPer100g: Number(data.calories_per_100g),
        protein: Number(data.protein_pct),
        fat: Number(data.fat_pct),
        fiber: Number(data.fiber_pct),
        moisture: Number(data.moisture_pct),
        servingSize: Number(data.serving_size_g),
        servingUnit: data.serving_unit,
        price: Number(data.price_php),
        packageSize: Number(data.package_size_g),
        pricePerCalorie: data.price_per_calorie ? Number(data.price_per_calorie) : undefined,
        verified: false,
        isCustom: true,
      }
    } catch (err) {
      console.error('Failed to save custom food in Supabase:', err)
      return null
    }
  },

  async updateCustomFood(
    foodId: string,
    updates: Partial<FoodItem>
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !foodId) return false
    try {
      const payload: Record<string, unknown> = {}
      if (updates.name !== undefined) payload.name = updates.name.trim()
      if (updates.brand !== undefined) payload.brand = updates.brand.trim()
      if (updates.species !== undefined) payload.species = updates.species
      if (updates.category !== undefined) payload.category = updates.category
      if (updates.lifeStageSuitability !== undefined) payload.life_stage_suitability = updates.lifeStageSuitability
      if (updates.caloriesPer100g !== undefined) payload.calories_per_100g = updates.caloriesPer100g
      if (updates.protein !== undefined) payload.protein_pct = updates.protein
      if (updates.fat !== undefined) payload.fat_pct = updates.fat
      if (updates.fiber !== undefined) payload.fiber_pct = updates.fiber
      if (updates.moisture !== undefined) payload.moisture_pct = updates.moisture
      if (updates.servingSize !== undefined) payload.serving_size_g = updates.servingSize
      if (updates.servingUnit !== undefined) payload.serving_unit = updates.servingUnit
      if (updates.price !== undefined) payload.price_php = updates.price
      if (updates.packageSize !== undefined) payload.package_size_g = updates.packageSize
      if (updates.pricePerCalorie !== undefined) payload.price_per_calorie = updates.pricePerCalorie

      const { error } = await supabase.from('foods').update(payload).eq('id', foodId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to update custom food in Supabase:', err)
      return false
    }
  },

  async deleteCustomFood(foodId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !foodId) return false
    try {
      const { error } = await supabase.from('foods').delete().eq('id', foodId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to delete custom food in Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 4. WELLNESS: HYDRATION
  // =========================================================================

  async getHydrationLogs(userId: string, petId?: string, limit = 100): Promise<WaterLog[]> {
    if (!isSupabaseConfigured || !userId) return []
    try {
      let query = supabase
        .from('hydration_logs')
        .select('*')
        .order('logged_at', { ascending: false })
        .limit(limit)

      if (petId) {
        query = query.eq('pet_id', petId)
      }

      const { data, error } = await query
      if (error) throw error
      if (!data) return []

      return data.map((row) => ({
        id: row.id,
        petId: row.pet_id,
        amount: Number(row.amount_ml),
        loggedBy: row.logged_by_name || 'Owner',
        timestamp: row.logged_at,
      }))
    } catch (err) {
      console.error('Failed to load hydration logs from Supabase:', err)
      return []
    }
  },

  async addHydrationLog(
    userId: string,
    petId: string,
    amount: number,
    loggedBy = 'Owner'
  ): Promise<WaterLog | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('hydration_logs')
        .insert({
          user_id: userId,
          pet_id: petId,
          amount_ml: Math.max(0, amount),
          logged_by_name: loggedBy.trim() || 'Owner',
          logged_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (error) throw error
      if (!data) return null

      return {
        id: data.id,
        petId: data.pet_id,
        amount: Number(data.amount_ml),
        loggedBy: data.logged_by_name || loggedBy,
        timestamp: data.logged_at,
      }
    } catch (err) {
      console.error('Failed to save hydration log in Supabase:', err)
      return null
    }
  },

  async deleteHydrationLog(id: string): Promise<boolean> {
    if (!isSupabaseConfigured || !id) return false
    try {
      const { error } = await supabase.from('hydration_logs').delete().eq('id', id)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to delete hydration log from Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 5. WELLNESS: WEIGHT
  // =========================================================================

  async getWeightLogs(userId: string, petId?: string, limit = 100): Promise<WeightLog[]> {
    if (!isSupabaseConfigured || !userId) return []
    try {
      let query = supabase
        .from('weight_logs')
        .select('*')
        .order('logged_at', { ascending: true })
        .limit(limit)

      if (petId) {
        query = query.eq('pet_id', petId)
      }

      const { data, error } = await query
      if (error) throw error
      if (!data) return []

      return data.map((row) => ({
        id: row.id,
        petId: row.pet_id,
        weight: Number(row.weight_kg),
        date: row.logged_at,
        notes: row.notes || undefined,
      }))
    } catch (err) {
      console.error('Failed to load weight logs from Supabase:', err)
      return []
    }
  },

  async addWeightLog(
    userId: string,
    petId: string,
    weight: number,
    notes?: string,
    date?: string
  ): Promise<WeightLog | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('weight_logs')
        .insert({
          user_id: userId,
          pet_id: petId,
          weight_kg: Math.max(0.1, weight),
          notes: notes ? notes.trim() : null,
          logged_at: date || new Date().toISOString(),
        })
        .select()
        .single()

      if (error) throw error
      if (!data) return null

      return {
        id: data.id,
        petId: data.pet_id,
        weight: Number(data.weight_kg),
        date: data.logged_at,
        notes: data.notes || undefined,
      }
    } catch (err) {
      console.error('Failed to save weight log in Supabase:', err)
      return null
    }
  },

  async removeWeightLog(id: string): Promise<boolean> {
    if (!isSupabaseConfigured || !id) return false
    try {
      const { error } = await supabase.from('weight_logs').delete().eq('id', id)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to remove weight log from Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 6. CARE TASKS & SCHEDULES
  // =========================================================================

  async getCareTasks(userId: string, petId?: string): Promise<ScheduleTask[]> {
    if (!isSupabaseConfigured || !userId) return []
    try {
      let query = supabase
        .from('care_tasks')
        .select('*')
        .order('due_date', { ascending: true })

      if (petId) {
        query = query.eq('pet_id', petId)
      }

      const { data, error } = await query
      if (error) throw error
      if (!data) return []

      return data.map((row) => ({
        id: row.id,
        petId: row.pet_id,
        type: row.task_type,
        title: row.title,
        notes: row.notes || undefined,
        frequency: row.frequency || 'once',
        time: row.time || '09:00',
        dueDate: row.due_date,
        completed: Boolean(row.completed),
        completedBy: row.completed_by || undefined,
        completedAt: row.completed_at || undefined,
        snoozedUntil: row.snoozed_until || undefined,
        assignedTo: row.assigned_to || undefined,
        createdAt: row.created_at,
      }))
    } catch (err) {
      console.error('Failed to load care tasks from Supabase:', err)
      return []
    }
  },

  async addCareTask(
    userId: string,
    task: Omit<ScheduleTask, 'id' | 'completed' | 'createdAt'>
  ): Promise<ScheduleTask | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('care_tasks')
        .insert({
          user_id: userId,
          pet_id: task.petId,
          title: task.title.trim(),
          task_type: task.type,
          notes: task.notes ? task.notes.trim() : null,
          frequency: task.frequency || 'once',
          time: task.time || '09:00',
          due_date: task.dueDate,
          assigned_to: task.assignedTo || null,
          completed: false,
        })
        .select()
        .single()

      if (error) throw error
      if (!data) return null

      return {
        id: data.id,
        petId: data.pet_id,
        type: data.task_type,
        title: data.title,
        notes: data.notes || undefined,
        frequency: data.frequency,
        time: data.time,
        dueDate: data.due_date,
        assignedTo: data.assigned_to || undefined,
        completed: false,
        createdAt: data.created_at,
      }
    } catch (err) {
      console.error('Failed to add care task in Supabase:', err)
      return null
    }
  },

  async updateCareTask(
    taskId: string,
    updates: Partial<ScheduleTask>
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !taskId) return false
    try {
      const payload: Record<string, unknown> = {}
      if (updates.completed !== undefined) {
        payload.completed = updates.completed
        payload.completed_at = updates.completed ? new Date().toISOString() : null
        if (!updates.completed && updates.completedBy === undefined) {
          payload.completed_by = null
        }
      }
      if (updates.completedBy !== undefined) payload.completed_by = updates.completedBy
      if (updates.snoozedUntil !== undefined) payload.snoozed_until = updates.snoozedUntil
      if (updates.dueDate !== undefined) payload.due_date = updates.dueDate
      if (updates.title !== undefined) payload.title = updates.title.trim()
      if (updates.notes !== undefined) payload.notes = updates.notes ? updates.notes.trim() : null
      if (updates.type !== undefined) payload.task_type = updates.type
      if (updates.frequency !== undefined) payload.frequency = updates.frequency
      if (updates.time !== undefined) payload.time = updates.time
      if (updates.assignedTo !== undefined) payload.assigned_to = updates.assignedTo || null
      payload.updated_at = new Date().toISOString()

      const { error } = await supabase.from('care_tasks').update(payload).eq('id', taskId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to update care task in Supabase:', err)
      return false
    }
  },

  async deleteCareTask(taskId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !taskId) return false
    try {
      const { error } = await supabase.from('care_tasks').delete().eq('id', taskId)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to delete care task from Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 7. MULTI-NETWORK CARE NETWORKS, MEMBERS & INVITATION CODES
  // =========================================================================

  async getCareNetworksBundle(
    userId: string,
    userEmail?: string | null
  ): Promise<{
    networks: CareNetwork[]
    incomingInvites: CareNetworkInvitation[]
    migrationNeeded: boolean
  }> {
    if (!isSupabaseConfigured || !userId) {
      return { networks: [], incomingInvites: [], migrationNeeded: false }
    }

    try {
      const [netsRes, membersRes, netPetsRes] = await Promise.all([
        supabase
          .from('care_networks')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase
          .from('care_network_members')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase.from('care_network_pets').select('network_id, pet_id'),
      ])

      if (netsRes.error) {
        if (isMissingCareNetworkSchemaError(netsRes.error)) {
          const bridge = await careNetworkBackendBridge<{
            networks?: CareNetwork[]
            incomingInvites?: CareNetworkInvitation[]
          }>('')
          return {
            networks: bridge?.networks || [],
            incomingInvites: bridge?.incomingInvites || [],
            migrationNeeded: true,
          }
        }
        throw netsRes.error
      }

      const rawNetworks = netsRes.data || []
      const rawMembers = membersRes.data || []
      const rawNetPets = netPetsRes.data || []

      const membersByNetwork = new Map<string, CareNetworkMember[]>()
      for (const m of rawMembers) {
        if (m.status === 'revoked') continue
        const role: CareNetworkRole =
          m.role === 'owner' ||
          m.role === 'admin' ||
          m.role === 'viewer'
            ? m.role
            : 'member'
        const memberType: CareMemberType =
          m.member_type === 'pet_sitter' ||
          m.member_type === 'veterinarian' ||
          m.member_type === 'vet_clinic' ||
          m.member_type === 'groomer' ||
          m.member_type === 'other_provider'
            ? m.member_type
            : 'family_member'

        const mappedMember: CareNetworkMember = {
          id: m.id,
          networkId: m.network_id,
          userId: m.user_id || undefined,
          name: m.name || 'Member',
          email: m.email || undefined,
          avatarUrl: m.avatar_url || undefined,
          color: m.color || '#44632f',
          role,
          memberType,
          status: m.status === 'invited' ? 'invited' : 'active',
          isOwner: role === 'owner',
          invitedByName: m.invited_by_name || undefined,
          createdAt: m.created_at || undefined,
        }

        const list = membersByNetwork.get(m.network_id) || []
        list.push(mappedMember)
        membersByNetwork.set(m.network_id, list)
      }

      const petIdsByNetwork = new Map<string, string[]>()
      for (const np of rawNetPets) {
        const list = petIdsByNetwork.get(np.network_id) || []
        if (!list.includes(np.pet_id)) {
          list.push(np.pet_id)
          petIdsByNetwork.set(np.network_id, list)
        }
      }

      const cleanEmail = userEmail?.trim().toLowerCase() || ''
      const networks: CareNetwork[] = []
      const incomingInvites: CareNetworkInvitation[] = []

      for (const net of rawNetworks) {
        const members = (membersByNetwork.get(net.id) || []).sort((a, b) => {
          if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1
          if (a.status !== b.status) return a.status === 'active' ? -1 : 1
          return a.name.localeCompare(b.name)
        })

        const myActiveRow = members.find(
          (m) => m.status === 'active' && m.userId === userId,
        )
        const isOwner = net.owner_id === userId

        if (isOwner || myActiveRow) {
          const activeMembersCount = Math.max(
            1,
            members.filter((m) => m.status === 'active').length,
          )
          const petIds = petIdsByNetwork.get(net.id) || []

          networks.push({
            id: net.id,
            name: net.name,
            description: net.description || undefined,
            ownerId: net.owner_id,
            ownerName: net.owner_name || 'Network Owner',
            inviteCode:
              net.invite_code_status === 'active' && net.invite_code
                ? String(net.invite_code)
                : null,
            inviteCodeStatus:
              net.invite_code_status === 'revoked' ? 'revoked' : 'active',
            inviteCodeExpiresAt: net.invite_code_expires_at || null,
            avatarColor: net.avatar_color || '#164040',
            myRole: isOwner ? 'owner' : myActiveRow?.role || 'member',
            memberCount: activeMembersCount,
            petCount: petIds.length,
            members,
            petIds,
            createdAt: net.created_at,
            updatedAt: net.updated_at || undefined,
          })
        } else if (cleanEmail) {
          const pendingInvite = members.find(
            (m) =>
              m.status === 'invited' &&
              m.email?.toLowerCase() === cleanEmail,
          )
          if (pendingInvite) {
            incomingInvites.push({
              id: pendingInvite.id,
              networkId: net.id,
              networkName: net.name,
              ownerId: net.owner_id,
              ownerName: net.owner_name || 'Network Owner',
              email: pendingInvite.email,
              role:
                pendingInvite.role === 'owner' ? 'member' : pendingInvite.role,
              memberType: pendingInvite.memberType,
              invitedBy: pendingInvite.invitedByName || net.owner_name || 'Network Owner',
              invitedAt: pendingInvite.createdAt || net.created_at,
              status: 'pending',
            })
          }
        }
      }

      return { networks, incomingInvites, migrationNeeded: false }
    } catch (err) {
      console.error('Failed to load Care Networks from Supabase:', err)
      return { networks: [], incomingInvites: [], migrationNeeded: false }
    }
  },

  async createCareNetwork(params: {
    name: string
    description?: string
    connectExistingPets?: boolean
  }): Promise<{
    ok: boolean
    networkId?: string
    name?: string
    inviteCode?: string
    message?: string
    migrationNeeded?: boolean
  }> {
    if (!isSupabaseConfigured) {
      return { ok: false, message: 'Supabase connection is not configured.' }
    }
    try {
      const { data, error } = await supabase.rpc('create_care_network', {
        p_name: params.name.trim(),
        p_description: params.description?.trim() || null,
        p_connect_existing_pets: params.connectExistingPets ?? true,
      })

      if (error) {
        if (isMissingCareNetworkSchemaError(error)) {
          let petIds: string[] = []
          if (params.connectExistingPets ?? true) {
            const { data: myPets } = await supabase.from('pets').select('id')
            petIds = (myPets || []).map((p) => String(p.id))
          }
          const bridge = await careNetworkBackendBridge<{
            ok?: boolean
            networkId?: string
            name?: string
            inviteCode?: string
            message?: string
          }>('', {
            method: 'POST',
            body: JSON.stringify({
              name: params.name.trim(),
              description: params.description?.trim() || undefined,
              petIds,
            }),
          })
          if (bridge) {
            return {
              ok: Boolean(bridge.ok),
              networkId: bridge.networkId,
              name: bridge.name,
              inviteCode: bridge.inviteCode,
              message: bridge.message,
              migrationNeeded: true,
            }
          }
          return {
            ok: false,
            migrationNeeded: true,
            message:
              'Database schema update needed: run supabase/schema.sql in your Supabase SQL Editor.',
          }
        }
        return { ok: false, message: error.message }
      }

      const res = (data || {}) as Record<string, unknown>
      if (!res.ok) {
        return {
          ok: false,
          message:
            typeof res.message === 'string'
              ? res.message
              : 'Could not create Care Network.',
        }
      }

      return {
        ok: true,
        networkId: typeof res.network_id === 'string' ? res.network_id : undefined,
        name: typeof res.name === 'string' ? res.name : params.name.trim(),
        inviteCode:
          typeof res.invite_code === 'string' ? res.invite_code : undefined,
      }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to create Care Network.',
      }
    }
  },

  async joinCareNetworkByCode(rawCode: string): Promise<{
    ok: boolean
    reason?: string
    networkId?: string
    networkName?: string
    message?: string
    migrationNeeded?: boolean
  }> {
    if (!isSupabaseConfigured) {
      return { ok: false, message: 'Supabase connection is not configured.' }
    }

    const normalized = normalizeInvitationCode(rawCode)
    try {
      const { data, error } = await supabase.rpc('join_care_network_by_code', {
        p_code: normalized,
      })

      if (error) {
        if (isMissingCareNetworkSchemaError(error)) {
          const bridge = await careNetworkBackendBridge<{
            ok?: boolean
            reason?: string
            networkId?: string
            networkName?: string
            message?: string
          }>('/join', {
            method: 'POST',
            body: JSON.stringify({ code: normalized }),
          })
          if (bridge) {
            return {
              ok: Boolean(bridge.ok),
              reason: bridge.reason,
              networkId: bridge.networkId,
              networkName: bridge.networkName,
              message: bridge.message,
              migrationNeeded: true,
            }
          }
          return {
            ok: false,
            migrationNeeded: true,
            message:
              'Database schema update needed: run supabase/schema.sql in your Supabase SQL Editor.',
          }
        }
        return { ok: false, message: error.message }
      }

      const res = (data || {}) as Record<string, unknown>
      return {
        ok: Boolean(res.ok),
        reason: typeof res.reason === 'string' ? res.reason : undefined,
        networkId:
          typeof res.network_id === 'string' ? res.network_id : undefined,
        networkName:
          typeof res.network_name === 'string' ? res.network_name : undefined,
        message: typeof res.message === 'string' ? res.message : undefined,
      }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to join Care Network.',
      }
    }
  },

  async regenerateCareNetworkCode(networkId: string): Promise<{
    ok: boolean
    inviteCode?: string
    message?: string
  }> {
    if (!isSupabaseConfigured || !networkId) {
      return { ok: false, message: 'Invalid network.' }
    }
    try {
      const { data, error } = await supabase.rpc('regenerate_care_network_code', {
        p_network_id: networkId,
      })
      if (error) {
        if (isMissingCareNetworkSchemaError(error)) {
          const bridge = await careNetworkBackendBridge<{
            ok?: boolean
            inviteCode?: string
            message?: string
          }>(`/${encodeURIComponent(networkId)}/regenerate-code`, {
            method: 'POST',
          })
          if (bridge) {
            return {
              ok: Boolean(bridge.ok),
              inviteCode: bridge.inviteCode,
              message: bridge.message,
            }
          }
        }
        return { ok: false, message: error.message }
      }
      const res = (data || {}) as Record<string, unknown>
      if (!res.ok) {
        return {
          ok: false,
          message:
            typeof res.message === 'string'
              ? res.message
              : 'Unable to regenerate invitation code.',
        }
      }
      return {
        ok: true,
        inviteCode:
          typeof res.invite_code === 'string' ? res.invite_code : undefined,
      }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to regenerate code.',
      }
    }
  },

  async revokeCareNetworkCode(networkId: string): Promise<{
    ok: boolean
    message?: string
  }> {
    if (!isSupabaseConfigured || !networkId) {
      return { ok: false, message: 'Invalid network.' }
    }
    try {
      const { data, error } = await supabase.rpc('revoke_care_network_code', {
        p_network_id: networkId,
      })
      if (error) {
        if (isMissingCareNetworkSchemaError(error)) {
          const bridge = await careNetworkBackendBridge<{
            ok?: boolean
            message?: string
          }>(`/${encodeURIComponent(networkId)}/revoke-code`, {
            method: 'POST',
          })
          if (bridge) return { ok: Boolean(bridge.ok), message: bridge.message }
        }
        return { ok: false, message: error.message }
      }
      const res = (data || {}) as Record<string, unknown>
      if (!res.ok) {
        return {
          ok: false,
          message:
            typeof res.message === 'string'
              ? res.message
              : 'Unable to revoke invitation code.',
        }
      }
      return { ok: true }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to revoke code.',
      }
    }
  },

  async updateCareNetwork(
    networkId: string,
    updates: { name?: string; description?: string }
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !networkId) return false
    try {
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      }
      if (updates.name !== undefined) payload.name = updates.name.trim()
      if (updates.description !== undefined) {
        payload.description = updates.description.trim() || null
      }
      const { error } = await supabase
        .from('care_networks')
        .update(payload)
        .eq('id', networkId)
      if (error && isMissingCareNetworkSchemaError(error)) {
        const bridge = await careNetworkBackendBridge<{ ok?: boolean }>(
          `/${encodeURIComponent(networkId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(updates),
          },
        )
        return Boolean(bridge?.ok)
      }
      return !error
    } catch {
      return false
    }
  },

  async deleteCareNetwork(networkId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !networkId) return false
    try {
      const { error } = await supabase
        .from('care_networks')
        .delete()
        .eq('id', networkId)
      if (error && isMissingCareNetworkSchemaError(error)) {
        const bridge = await careNetworkBackendBridge<{ ok?: boolean }>(
          `/${encodeURIComponent(networkId)}`,
          { method: 'DELETE' },
        )
        return Boolean(bridge?.ok)
      }
      return !error
    } catch {
      return false
    }
  },

  async inviteNetworkMember(params: {
    networkId: string
    email: string
    name?: string
    role: Exclude<CareNetworkRole, 'owner'>
    memberType: CareMemberType
    color: string
    invitedByUserId: string
    invitedByName: string
  }): Promise<{ ok: boolean; member?: CareNetworkMember; message?: string }> {
    const cleanEmail = params.email.trim().toLowerCase()
    if (!isSupabaseConfigured || !params.networkId || !cleanEmail) {
      return { ok: false, message: 'Valid email and Care Network are required.' }
    }

    try {
      // Check for duplicate active member or pending invitation on this network
      const { data: existing, error: checkErr } = await supabase
        .from('care_network_members')
        .select('id, status')
        .eq('network_id', params.networkId)
        .ilike('email', cleanEmail)
        .neq('status', 'revoked')

      if (checkErr && isMissingCareNetworkSchemaError(checkErr)) {
        const bridge = await careNetworkBackendBridge<{
          ok?: boolean
          member?: CareNetworkMember
          message?: string
        }>(`/${encodeURIComponent(params.networkId)}/members`, {
          method: 'POST',
          body: JSON.stringify({
            email: cleanEmail,
            name: params.name,
            role: params.role,
            memberType: params.memberType,
          }),
        })
        return {
          ok: Boolean(bridge?.ok),
          member: bridge?.member,
          message: bridge?.message,
        }
      }

      if (existing && existing.length > 0) {
        const isActive = existing.some((r) => r.status === 'active')
        return {
          ok: false,
          message: isActive
            ? `${cleanEmail} is already an active member of this Care Network.`
            : `A pending Member Invitation has already been sent to ${cleanEmail}.`,
        }
      }

      const displayName =
        params.name?.trim() || cleanEmail.split('@')[0] || 'Member'

      const { data, error } = await supabase
        .from('care_network_members')
        .insert({
          network_id: params.networkId,
          user_id: null,
          name: displayName,
          email: cleanEmail,
          color: params.color,
          role: params.role,
          member_type: params.memberType,
          status: 'invited',
          invited_by: params.invitedByUserId,
          invited_by_name: params.invitedByName,
        })
        .select()
        .single()

      if (error || !data) {
        return {
          ok: false,
          message: error?.message || 'Could not send Member Invitation.',
        }
      }

      return {
        ok: true,
        member: {
          id: data.id,
          networkId: data.network_id,
          name: data.name,
          email: data.email || cleanEmail,
          color: data.color || params.color,
          role: params.role,
          memberType: params.memberType,
          status: 'invited',
          isOwner: false,
          invitedByName: params.invitedByName,
          createdAt: data.created_at || new Date().toISOString(),
        },
      }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to invite member.',
      }
    }
  },

  async updateNetworkMember(
    memberId: string,
    updates: {
      role?: Exclude<CareNetworkRole, 'owner'>
      memberType?: CareMemberType
    }
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !memberId) return false
    try {
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      }
      if (updates.role !== undefined) payload.role = updates.role
      if (updates.memberType !== undefined) {
        payload.member_type = updates.memberType
      }
      const { error } = await supabase
        .from('care_network_members')
        .update(payload)
        .eq('id', memberId)
      if (error && isMissingCareNetworkSchemaError(error)) {
        const bridge = await careNetworkBackendBridge<{ ok?: boolean }>(
          `/members/${encodeURIComponent(memberId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(updates),
          },
        )
        return Boolean(bridge?.ok)
      }
      return !error
    } catch {
      return false
    }
  },

  async removeNetworkMember(memberId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !memberId) return false
    try {
      const { error } = await supabase
        .from('care_network_members')
        .delete()
        .eq('id', memberId)
      if (error && isMissingCareNetworkSchemaError(error)) {
        const bridge = await careNetworkBackendBridge<{ ok?: boolean }>(
          `/members/${encodeURIComponent(memberId)}`,
          { method: 'DELETE' },
        )
        return Boolean(bridge?.ok)
      }
      return !error
    } catch {
      return false
    }
  },

  async acceptNetworkInvite(memberId: string): Promise<{
    ok: boolean
    networkId?: string
    networkName?: string
    message?: string
  }> {
    if (!isSupabaseConfigured || !memberId) {
      return { ok: false, message: 'Invalid invitation.' }
    }
    try {
      const { data, error } = await supabase.rpc('accept_care_network_invite', {
        p_member_id: memberId,
      })
      if (error) {
        if (isMissingCareNetworkSchemaError(error)) {
          const bridge = await careNetworkBackendBridge<{
            ok?: boolean
            networkId?: string
            networkName?: string
            message?: string
          }>(`/invites/${encodeURIComponent(memberId)}/accept`, {
            method: 'POST',
          })
          if (bridge) {
            return {
              ok: Boolean(bridge.ok),
              networkId: bridge.networkId,
              networkName: bridge.networkName,
              message: bridge.message,
            }
          }
        }
        return { ok: false, message: error.message }
      }
      const res = (data || {}) as Record<string, unknown>
      return {
        ok: Boolean(res.ok),
        networkId:
          typeof res.network_id === 'string' ? res.network_id : undefined,
        networkName:
          typeof res.network_name === 'string' ? res.network_name : undefined,
        message: typeof res.message === 'string' ? res.message : undefined,
      }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to accept invitation.',
      }
    }
  },

  async declineNetworkInvite(memberId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !memberId) return false
    try {
      const { data, error } = await supabase.rpc('decline_care_network_invite', {
        p_member_id: memberId,
      })
      if (error && isMissingCareNetworkSchemaError(error)) {
        const bridge = await careNetworkBackendBridge<{ ok?: boolean }>(
          `/members/${encodeURIComponent(memberId)}`,
          { method: 'DELETE' },
        )
        return Boolean(bridge?.ok)
      }
      if (!error && typeof data === 'boolean') return data
      return false
    } catch {
      return false
    }
  },

  async setNetworkPets(
    networkId: string,
    petIds: string[],
    sharedByUserId: string
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !networkId) return false
    try {
      const { data: current, error: fetchErr } = await supabase
        .from('care_network_pets')
        .select('pet_id')
        .eq('network_id', networkId)

      if (fetchErr && isMissingCareNetworkSchemaError(fetchErr)) {
        const bridge = await careNetworkBackendBridge<{ ok?: boolean }>(
          `/${encodeURIComponent(networkId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ petIds }),
          },
        )
        return Boolean(bridge?.ok)
      }

      const currentSet = new Set((current || []).map((r) => String(r.pet_id)))
      const desiredSet = new Set(petIds)

      const toAdd = petIds.filter((id) => !currentSet.has(id))
      const toRemove = Array.from(currentSet).filter((id) => !desiredSet.has(id))

      if (toRemove.length > 0) {
        const { error: delErr } = await supabase
          .from('care_network_pets')
          .delete()
          .eq('network_id', networkId)
          .in('pet_id', toRemove)
        if (delErr) throw delErr
      }

      if (toAdd.length > 0) {
        const { error: insErr } = await supabase
          .from('care_network_pets')
          .insert(
            toAdd.map((petId) => ({
              network_id: networkId,
              pet_id: petId,
              shared_by: sharedByUserId,
            })),
          )
        if (insErr) throw insErr
      }

      return true
    } catch (err) {
      console.error('Failed to sync network pets in Supabase:', err)
      return false
    }
  },

  async connectPetToNetwork(
    networkId: string,
    petId: string,
    sharedByUserId: string
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !networkId || !petId) return false
    try {
      const { error } = await supabase.from('care_network_pets').upsert(
        {
          network_id: networkId,
          pet_id: petId,
          shared_by: sharedByUserId,
        },
        { onConflict: 'network_id,pet_id' },
      )
      return !error
    } catch {
      return false
    }
  },

  // Legacy household methods retained for backward compatibility
  async getHouseholdMembers(userId: string): Promise<HouseholdMember[]> {
    if (!isSupabaseConfigured || !userId) return []
    try {
      const { data, error } = await supabase
        .from('household_members')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })

      if (error || !data) return []

      return data.map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color || '#44632f',
        isOwner: Boolean(row.is_owner),
        role: row.role || 'member',
        email: row.email || undefined,
        status: row.status || 'active',
        avatarUrl: row.avatar_url || undefined,
        ownerId: row.user_id || userId,
        memberUserId: row.member_user_id || undefined,
        createdAt: row.created_at || undefined,
      }))
    } catch {
      return []
    }
  },

  async addHouseholdMember(
    userId: string,
    name: string,
    color = '#44632f',
    isOwner = false,
    options?: {
      role?: HouseholdMember['role']
      email?: string
      status?: HouseholdMember['status']
      avatarUrl?: string
    }
  ): Promise<HouseholdMember | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      const { data, error } = await supabase
        .from('household_members')
        .insert({
          user_id: userId,
          name: name.trim(),
          color,
          is_owner: isOwner,
          role: isOwner ? 'owner' : 'caregiver',
          email: options?.email ? options.email.trim().toLowerCase() : null,
          status: options?.status || 'active',
          avatar_url: options?.avatarUrl || null,
        })
        .select()
        .single()

      if (error || !data) return null

      return {
        id: data.id,
        name: data.name,
        color: data.color,
        isOwner: Boolean(data.is_owner),
        role: data.role || 'member',
        email: data.email || undefined,
        status: data.status || 'active',
        avatarUrl: data.avatar_url || undefined,
      }
    } catch {
      return null
    }
  },

  async updateHouseholdMember(
    id: string,
    updates: Partial<HouseholdMember>
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !id) return false
    try {
      const payload: Record<string, unknown> = {}
      if (updates.name !== undefined) payload.name = updates.name.trim()
      if (updates.color !== undefined) payload.color = updates.color
      if (updates.isOwner !== undefined) payload.is_owner = updates.isOwner
      if (updates.role !== undefined) payload.role = updates.role
      if (updates.email !== undefined) payload.email = updates.email || null
      if (updates.status !== undefined) payload.status = updates.status
      if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl || null
      payload.updated_at = new Date().toISOString()

      const { error } = await supabase.from('household_members').update(payload).eq('id', id)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to update household member in Supabase:', err)
      return false
    }
  },

  async removeHouseholdMember(id: string): Promise<boolean> {
    if (!isSupabaseConfigured || !id) return false
    try {
      const { error } = await supabase.from('household_members').delete().eq('id', id)
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to remove household member from Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 8. ASK MEALIE AI CHAT CONVERSATIONS
  // =========================================================================

  async getChatConversation(userId: string, petId?: string): Promise<unknown[] | null> {
    if (!isSupabaseConfigured || !userId) return null
    try {
      let query = supabase
        .from('chat_conversations')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })

      if (petId) query = query.eq('pet_id', petId)

      const { data, error } = await query.limit(1).maybeSingle()
      if (error || !data) return null
      return Array.isArray(data.messages) ? data.messages : null
    } catch (err) {
      console.error('Failed to load chat from Supabase:', err)
      return null
    }
  },

  async saveChatConversation(
    userId: string,
    messages: unknown[],
    petId?: string
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !userId) return false
    try {
      const { error } = await supabase.from('chat_conversations').upsert(
        {
          user_id: userId,
          pet_id: petId || null,
          title: 'Chat with Mealie',
          messages,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,pet_id' }
      )
      if (error) throw error
      return true
    } catch (err) {
      console.error('Failed to persist chat in Supabase:', err)
      return false
    }
  },

  // =========================================================================
  // 9. VETERINARY CLINICS DIRECTORY
  // =========================================================================

  async getVets(city?: string): Promise<Vet[]> {
    if (!isSupabaseConfigured) return []
    try {
      let query = supabase
        .from('vets')
        .select('*')
        .order('rating', { ascending: false })

      if (city) {
        query = query.ilike('city', `%${city}%`)
      }

      const { data, error } = await query
      if (error) throw error
      if (!data || data.length === 0) return []

      const mapped: Vet[] = data.map((row, idx) => ({
        id: row.id || idx + 1,
        name: row.name,
        address: row.address,
        city: row.city,
        phone: row.phone,
        distance: row.distance || '2.5 km',
        latitude:
          row.latitude !== null && row.latitude !== undefined && Number.isFinite(Number(row.latitude))
            ? Number(row.latitude)
            : undefined,
        longitude:
          row.longitude !== null && row.longitude !== undefined && Number.isFinite(Number(row.longitude))
            ? Number(row.longitude)
            : undefined,
        emergency: Boolean(row.emergency),
        openNow: Boolean(row.open_now),
        hours: row.hours || undefined,
        services: Array.isArray(row.services) ? row.services : ['General Checkup', 'Vaccination'],
        rating: row.rating ? Number(row.rating) : 4.5,
        verified: Boolean(row.verified ?? true),
      }))

      const byKey = new Map<string, Vet>()
      for (const vet of mapped) {
        const key = `${(vet.name || '').trim().toLowerCase()}|${(vet.city || '').trim().toLowerCase()}`
        const existing = byKey.get(key)
        if (!existing) {
          byKey.set(key, vet)
        } else {
          const existingHasCoords =
            typeof existing.latitude === 'number' && typeof existing.longitude === 'number'
          const currentHasCoords =
            typeof vet.latitude === 'number' && typeof vet.longitude === 'number'
          if (!existingHasCoords && currentHasCoords) {
            byKey.set(key, vet)
          }
        }
      }

      return Array.from(byKey.values())
    } catch (err) {
      console.error('Failed to load vets directory from Supabase:', err)
      return []
    }
  },

  async seedVetsIfEmpty(demoVets: Vet[]): Promise<boolean> {
    if (!isSupabaseConfigured || !demoVets || demoVets.length === 0) return false
    try {
      const { count, error: countErr } = await supabase
        .from('vets')
        .select('*', { count: 'exact', head: true })

      if (countErr) {
        console.warn('Could not check vets count in Supabase:', countErr.message)
        return false
      }

      if (count && count > 0) return true // Already seeded

      const rows = demoVets.map((v) => ({
        name: v.name,
        address: v.address,
        city: v.city,
        phone: v.phone,
        distance: v.distance,
        latitude: v.latitude,
        longitude: v.longitude,
        emergency: v.emergency,
        open_now: v.openNow,
        hours: v.hours,
        services: v.services,
        rating: v.rating,
        verified: v.verified ?? true,
      }))

      const { error: insertErr } = await supabase.from('vets').insert(rows)
      if (insertErr) {
        console.warn('Could not auto-seed vets into Supabase:', insertErr.message)
        return false
      }
      return true
    } catch (err) {
      console.warn('Auto-seed exception:', err)
      return false
    }
  },
}
