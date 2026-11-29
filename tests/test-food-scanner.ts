import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  estimateCaloriesPer100g,
  getDefaultMoisturePct,
  sanitizeScannedNutrition,
} from '../src/utils/calories'
import { computeVerdict } from '../src/components/food-scanner/VerdictCard'
import type { ScannedFoodData } from '../src/components/food-scanner/ScannerUpload'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

function makeScannedFood(overrides: Partial<ScannedFoodData>): ScannedFoodData {
  return {
    productName: 'Test Pet Food',
    product: 'Test Pet Food',
    brand: 'Test Brand',
    species: 'cat',
    category: 'dry',
    calories: null,
    caloriesPer100g: null,
    protein: 30,
    crudeProteinPct: 30,
    fat: 14,
    crudeFatPct: 14,
    fiber: 3,
    crudeFiberPct: 3,
    moisture: 10,
    moisturePct: 10,
    packageWeight: 1000,
    price: null,
    confidence: 'high',
    suitability: 'safe',
    ingredients: [],
    hasGuaranteedAnalysis: true,
    hasReadableNutritionLabel: true,
    labelRejectionReason: null,
    ...overrides,
  }
}

// 1. sanitizeScannedNutrition unit recovery & plausibility guards
{
  const s1 = sanitizeScannedNutrition({
    caloriesPer100g: 3650, // undivided kcal/kg
    protein: 270, // undivided g/kg
    fat: 16,
    fiber: 3.1,
    moisture: 0, // should become null, not 0
    packageWeight: 2000,
    foodType: 'dry',
  })
  assert.equal(s1.caloriesPer100g, 365)
  assert.equal(s1.protein, 27)
  assert.equal(s1.fat, 16)
  assert.equal(s1.fiber, 3.1)
  assert.equal(s1.moisture, null)
  assert.equal(s1.packageWeight, 2000)
  assert.equal(s1.category, 'dry')

  const s2 = sanitizeScannedNutrition({
    caloriesPer100g: 95000, // impossible
    protein: 2000, // impossible
    moisture: 82,
    foodType: 'dry', // contradicts 82% moisture
  })
  assert.equal(s2.caloriesPer100g, null)
  assert.equal(s2.protein, null)
  assert.equal(s2.moisture, 82)
  assert.equal(s2.category, 'wet')
}

// 2. estimateCaloriesPer100g (Modified Atwater)
{
  const dryKcal = estimateCaloriesPer100g({
    protein: 27,
    fat: 16,
    fiber: 3.1,
    moisture: 10,
    category: 'dry',
  })
  assert.ok(dryKcal !== null && dryKcal >= 330 && dryKcal <= 400, `Expected ~360 kcal, got ${dryKcal}`)

  const wetKcal = estimateCaloriesPer100g({
    protein: 8,
    fat: 2,
    fiber: 1,
    moisture: 87,
    category: 'wet',
  })
  assert.ok(wetKcal !== null && wetKcal >= 40 && wetKcal <= 85, `Expected ~45-85 kcal for wet food, got ${wetKcal}`)

  assert.equal(estimateCaloriesPer100g({ protein: null, fat: 10, category: 'dry' }), null)
}

// 3. computeVerdict: 10% moisture bug & null macro handling
{
  // Wet cat pouch whose Moisture was omitted AND foodType was misread as 'dry'
  const wetOmitted = makeScannedFood({
    species: 'cat',
    category: 'dry',
    protein: 9,
    crudeProteinPct: 9,
    fat: 3,
    crudeFatPct: 3,
    fiber: 0.5,
    crudeFiberPct: 0.5,
    moisture: null,
    moisturePct: null,
    calories: null,
    caloriesPer100g: null,
  })
  const vWet = computeVerdict(wetOmitted, null)
  assert.notEqual(
    vWet.verdict,
    'review',
    `Wet food with omitted moisture should not trigger false Review Needed (cautions: ${vWet.cautions.join(' | ')})`,
  )
  assert.ok(
    !vWet.cautions.some((c) => c.includes('Deficient Feline Protein')),
    'Should assume ~80% moisture instead of 10% for low-protein/low-fat unmarked wet food',
  )

  // Raw / homemade food with omitted moisture uses 70%, not 10%
  assert.equal(getDefaultMoisturePct('raw'), 70)
  assert.equal(getDefaultMoisturePct('homemade'), 70)
  const rawFood = makeScannedFood({
    species: 'dog',
    category: 'raw',
    protein: 14,
    crudeProteinPct: 14,
    fat: 6,
    crudeFatPct: 6,
    fiber: 1,
    crudeFiberPct: 1,
    moisture: null,
    moisturePct: null,
  })
  const vRaw = computeVerdict(rawFood, null)
  assert.ok(
    vRaw.positives.some((p) => p.includes('46.7% DMB')),
    `Expected 14 / 0.30 = 46.7% DMB for raw food with omitted moisture, got ${JSON.stringify(vRaw.positives)}`,
  )

  // Missing fat & fiber should NOT produce 0% DMB low-fat penalty or 0% fiber praise
  const partialDry = makeScannedFood({
    species: 'dog',
    category: 'dry',
    protein: 26,
    crudeProteinPct: 26,
    fat: null,
    crudeFatPct: null,
    fiber: null,
    crudeFiberPct: null,
    moisture: 10,
    moisturePct: 10,
  })
  const vPartial = computeVerdict(partialDry, null)
  assert.ok(
    !vPartial.cautions.some((c) => c.includes('Low Fat Ratio')),
    'Missing fat should not trigger Low Fat Ratio (0% DMB)',
  )
  assert.ok(
    !vPartial.positives.some((p) => p.includes('Healthy Digestible Fiber')),
    'Missing fiber should not earn Healthy Digestible Fiber praise',
  )
}

// 4. Server & client Gemini scanner parity checks
{
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server', 'index.js'), 'utf8')
  const clientSrc = fs.readFileSync(path.join(ROOT, 'src', 'services', 'gemini.ts'), 'utf8')
  for (const [name, src] of [
    ['server/index.js', serverSrc],
    ['src/services/gemini.ts', clientSrc],
  ] as const) {
    assert.ok(src.includes('rawNutritionText'), `${name} must include rawNutritionText in schema/prompt`)
    assert.ok(src.includes('temperature: 0'), `${name} must use temperature: 0 for vision OCR`)
    assert.ok(src.includes('maxOutputTokens: 1200'), `${name} must allow maxOutputTokens: 1200`)
    assert.ok(src.includes('VISION_MODEL_TIMEOUT_MS = 12000'), `${name} must set VISION_MODEL_TIMEOUT_MS = 12000`)
  }
}

console.log('✓ All food scanner unit & parity checks passed')
