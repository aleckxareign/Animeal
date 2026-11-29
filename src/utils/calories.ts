import type { Species, LifeStage, FoodCategory } from '../types'

/**
 * Resting Energy Requirement (RER) = 70 × (body weight in kg)^0.75
 * This is a standard veterinary formula.
 */
export function calculateRER(weightKg: number): number {
  if (weightKg <= 0) return 0
  return 70 * Math.pow(weightKg, 0.75)
}

/**
 * Daily Energy Requirement (DER) = RER × life-stage multiplier.
 * Multipliers are approximate ranges from veterinary guidelines.
 * A disclaimer should always be shown that actual needs may vary.
 */
export function getLifeStageMultiplier(
  species: Species,
  lifeStage: LifeStage,
  neutered: boolean,
): number {
  if (species === 'dog') {
    switch (lifeStage) {
      case 'puppy':
        return 2.0
      case 'adult':
        return neutered ? 1.6 : 1.8
      case 'senior':
        return 1.4
      default:
        return 1.6
    }
  } else {
    switch (lifeStage) {
      case 'kitten':
        return 2.5
      case 'adult':
        return neutered ? 1.2 : 1.4
      case 'senior':
        return 1.1
      default:
        return 1.2
    }
  }
}

export function calculateDailyCalories(
  weightKg: number,
  species: Species,
  lifeStage: LifeStage,
  neutered: boolean,
): number {
  const rer = calculateRER(weightKg)
  const multiplier = getLifeStageMultiplier(species, lifeStage, neutered)
  return Math.round(rer * multiplier)
}

/**
 * Estimate daily water goal: roughly 50 ml per kg body weight.
 */
export function calculateWaterGoal(weightKg: number): number {
  return Math.round(weightKg * 50)
}

/**
 * Calculate calories from a portion of food.
 */
export function caloriesFromPortion(
  caloriesPer100g: number,
  portionGrams: number,
): number {
  return Math.round((caloriesPer100g * portionGrams) / 100)
}

/**
 * Calculate price per 100 kcal for comparison shopping.
 */
export function pricePerCalorie(
  price: number,
  packageSizeG: number,
  caloriesPer100g: number,
): number | null {
  if (price <= 0 || packageSizeG <= 0 || caloriesPer100g <= 0) return null
  const totalCalories = (caloriesPer100g * packageSizeG) / 100
  return price / totalCalories
}

/**
 * Get a suggested life stage from age in months and species.
 */
export function suggestLifeStage(
  species: Species,
  ageMonths: number,
): LifeStage {
  if (species === 'dog') {
    if (ageMonths < 12) return 'puppy'
    if (ageMonths >= 84) return 'senior' // ~7 years
    return 'adult'
  } else {
    if (ageMonths < 12) return 'kitten'
    if (ageMonths >= 132) return 'senior' // ~11 years
    return 'adult'
  }
}

/**
 * Default moisture percentage when a label omits Moisture.
 */
export function getDefaultMoisturePct(category?: FoodCategory): number {
  switch (category) {
    case 'wet':
      return 80
    case 'raw':
    case 'homemade':
      return 70
    case 'treat':
      return 15
    case 'dry':
    default:
      return 10
  }
}

/**
 * Estimate metabolizable energy (kcal / 100g) via AAFCO Modified Atwater factors
 * when the label does not print calorie content.
 */
export function estimateCaloriesPer100g(macros: {
  protein?: number | null
  fat?: number | null
  fiber?: number | null
  moisture?: number | null
  category?: FoodCategory
}): number | null {
  const { protein, fat, fiber, moisture, category } = macros
  if (
    protein == null ||
    fat == null ||
    !Number.isFinite(protein) ||
    !Number.isFinite(fat)
  ) {
    return null
  }
  const assumedMoisture =
    moisture != null && moisture > 0 ? moisture : getDefaultMoisturePct(category)
  const assumedFiber =
    fiber != null && fiber >= 0 ? fiber : assumedMoisture >= 50 ? 1 : 3.5
  const assumedAsh = assumedMoisture >= 50 ? 2.5 : 7.5
  const nfe = Math.max(
    0,
    100 - protein - fat - assumedFiber - assumedMoisture - assumedAsh,
  )
  const kcal = Math.round(3.5 * protein + 8.5 * fat + 3.5 * nfe)
  return kcal > 0 ? kcal : null
}

function normalizePct(value: number | null | undefined, allowZero: boolean): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (allowZero ? value < 0 : value <= 0) return null
  // Recover undivided g/kg readings (e.g. 270 g/kg -> 27%)
  if (value > 100 && value <= 1000) return Number((value / 10).toFixed(2))
  if (value > 1000) return null
  return Number(value.toFixed(2))
}

/**
 * Normalize slipped units (kcal/kg, g/kg), reject impossible numbers, and reconcile food category.
 */
export function sanitizeScannedNutrition(raw: {
  caloriesPer100g?: number | null
  protein?: number | null
  fat?: number | null
  fiber?: number | null
  moisture?: number | null
  packageWeight?: number | null
  foodType?: FoodCategory
}): {
  caloriesPer100g: number | null
  protein: number | null
  fat: number | null
  fiber: number | null
  moisture: number | null
  packageWeight: number | null
  category: FoodCategory
} {
  const protein = normalizePct(raw.protein, true)
  const fat = normalizePct(raw.fat, true)
  const fiber = normalizePct(raw.fiber, true)
  const moisture = normalizePct(raw.moisture, false)

  let caloriesPer100g: number | null = null
  if (typeof raw.caloriesPer100g === 'number' && Number.isFinite(raw.caloriesPer100g)) {
    const c = raw.caloriesPer100g
    if (c > 1000 && c <= 9000) {
      // Recover undivided kcal/kg readings (e.g. 3650 kcal/kg -> 365 kcal/100g)
      caloriesPer100g = Number((c / 10).toFixed(1))
    } else if (c > 0 && c <= 1000) {
      caloriesPer100g = Number(c.toFixed(1))
    }
  }

  const packageWeight =
    typeof raw.packageWeight === 'number' &&
    Number.isFinite(raw.packageWeight) &&
    raw.packageWeight > 0
      ? Math.round(raw.packageWeight)
      : null

  let category: FoodCategory =
    raw.foodType ?? (moisture !== null && moisture >= 60 ? 'wet' : 'dry')
  if (moisture !== null && moisture >= 60 && category === 'dry') {
    category = 'wet'
  } else if (moisture !== null && moisture <= 15 && category === 'wet') {
    category = 'dry'
  }

  return {
    caloriesPer100g,
    protein,
    fat,
    fiber,
    moisture,
    packageWeight,
    category,
  }
}

