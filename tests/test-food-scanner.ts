import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  estimateCaloriesPer100g,
  getDefaultMoisturePct,
  sanitizeScannedNutrition,
} from '../src/utils/calories'
import { parseNutritionFromOcrText } from '../src/utils/ocr-parser'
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

// 4. Deterministic OCR parser tests (Me-O bilingual, dry kcal/kg, EU g/kg & kJ/100g, front-of-pack)
{
  const meoText = `
    Me-O CAT FOOD
    Ingredients / Komposisi: Tuna, Gelling Agents, Flavoring Agents, Soybean Oil, Taurine, Coloring Agents
    Guaranteed Analysis
    Analisa yang Terjamin
    Crude Protein not less than 8.0%
    Protein Kasar tidak kurang dari
    Crude Fat not less than 0.5%
    Lemak Kasar tidak kurang dari
    Crude Fiber not more than 1.0%
    Serat Kasar tidak lebih dari
    Moisture not more than 88.0%
    Kandungan Air tidak lebih dari
    PRODUCT : ME-O POUCH CAT FOOD TUNA IN JELLY
    NET WT : 80 GRAMS
    MRP : ₹ 50 /- (INCLUSIVE OF ALL TAXES)
  `
  const meoParsed = parseNutritionFromOcrText(meoText)
  assert.equal(meoParsed.hasAnalysisHeader, true)
  assert.equal(meoParsed.crudeProteinPct, 8)
  assert.equal(meoParsed.crudeFatPct, 0.5)
  assert.equal(meoParsed.crudeFiberPct, 1)
  assert.equal(meoParsed.moisturePct, 88)
  assert.equal(meoParsed.packageWeight, 80)
  assert.equal(meoParsed.price, null, 'Foreign currency (₹ 50) must NOT be treated as PHP')
  assert.equal(meoParsed.foundMacroCount, 4)

  const dryText = `
    ROYAL CANIN MINI ADULT NET WT: 2.0 kg
    GUARANTEED ANALYSIS
    Crude Protein (min.) 27.0%
    Crude Fat (min.) 16.0%
    Crude Fiber (max.) 3.1%
    Moisture (max.) 10.0%
    Contains 3,965 kcal/kg metabolizable energy
    Price: ₱1,250.00
  `
  const dryParsed = parseNutritionFromOcrText(dryText)
  assert.equal(dryParsed.crudeProteinPct, 27)
  assert.equal(dryParsed.crudeFatPct, 16)
  assert.equal(dryParsed.crudeFiberPct, 3.1)
  assert.equal(dryParsed.moisturePct, 10)
  assert.equal(dryParsed.caloriesPer100g, 396.5)
  assert.equal(dryParsed.packageWeight, 2000)
  assert.equal(dryParsed.price, 1250)

  const euText = `
    ANALYTICAL CONSTITUENTS
    Crude Protein: 270 g/kg
    Crude Fat: 140 g/kg
    Crude Fibre: 35 g/kg
    Energy: 1,480 kJ/100g
  `
  const euParsed = parseNutritionFromOcrText(euText)
  assert.equal(euParsed.crudeProteinPct, 27)
  assert.equal(euParsed.crudeFatPct, 14)
  assert.equal(euParsed.crudeFiberPct, 3.5)
  assert.equal(euParsed.caloriesPer100g, 353.7)
  assert.equal(euParsed.moisturePct, null)

  const frontParsed = parseNutritionFromOcrText('PEDIGREE ADULT CHICKEN & VEGETABLE 1.5 KG')
  assert.equal(frontParsed.hasAnalysisHeader, false)
  assert.equal(frontParsed.foundMacroCount, 0)
  assert.equal(frontParsed.packageWeight, 1500)

  const meoSparseText = `
    Analysis
    Crude Protein
    not less thon
    Proten Koso
    00k kurong don
    8.0%
    Crude Fat
    not less thon
    Lemok Koser
    Sok kurong don
    0.5%
    Crude Fiber
    no! more than
    1.0% | PERFECT COMPANION INDIA PRIVATE LIMITED
    Not more than
    88.0% | Cowemer care
    Kondungon Ae
    NET WT
    80 GRAMS
    MRP
    T50
  `
  const sparseParsed = parseNutritionFromOcrText(meoSparseText)
  assert.equal(sparseParsed.crudeProteinPct, 8)
  assert.equal(sparseParsed.crudeFatPct, 0.5)
  assert.equal(sparseParsed.crudeFiberPct, 1)
  assert.equal(sparseParsed.moisturePct, 88)
  assert.equal(sparseParsed.packageWeight, 80)
  assert.equal(sparseParsed.price, null)
  assert.equal(sparseParsed.foundMacroCount, 4)
}

// 5. Me-O wet pouch verdict (8% protein, 0.5% fat, 1% fiber, 88% moisture -> no bogus Excessive Fiber Review Needed)
{
  const meoFood = makeScannedFood({
    brand: 'Me-O',
    productName: 'Pouch Cat Food Tuna in Jelly',
    species: 'cat',
    category: 'wet',
    protein: 8,
    crudeProteinPct: 8,
    fat: 0.5,
    crudeFatPct: 0.5,
    fiber: 1,
    crudeFiberPct: 1,
    moisture: 88,
    moisturePct: 88,
    packageWeight: 80,
    price: null,
  })
  const vMeo = computeVerdict(meoFood, null)
  assert.ok(
    !vMeo.cautions.some((c) => c.includes('Excessive Fiber')),
    `Wet pouch 1% max fiber must not trigger Excessive Fiber warning: ${JSON.stringify(vMeo.cautions)}`,
  )
  assert.equal(vMeo.verdict, 'okay', `Expected 'okay' (low 4.2% DMB fat), got ${vMeo.verdict}`)
}

// 6. Server & client Gemini scanner parity checks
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
    assert.ok(src.includes('MEDIA_RESOLUTION_MEDIUM'), `${name} must use MEDIA_RESOLUTION_MEDIUM for fast vision scans`)
    assert.ok(src.includes('enforceReadableLabelGate'), `${name} must enforce readable nutrition label gate post-parse`)
    assert.ok(src.includes('analyze-text') || src.includes('analyzeLabelText'), `${name} must expose text-only analysis`)
    assert.ok(
      /VISION_MODELS\s*=\s*\[\s*'gemini-3\.5-flash-lite'\s*,?\s*\]/.test(src),
      `${name} must use single fast VISION_MODELS = ['gemini-3.5-flash-lite']`,
    )
    assert.ok(
      /'gemini-3\.5-flash-lite'[\s,]+'gemini-3\.1-flash-lite'/.test(src),
      `${name} must use deduplicated CHAT_MODELS cascade ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']`,
    )
    assert.ok(src.includes('Philippine Pesos'), `${name} must restrict price extraction to PHP only`)
  }
}

console.log('✓ All food scanner unit & parity checks passed')
