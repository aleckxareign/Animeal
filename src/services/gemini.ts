/**
 * gemini.ts – Thin wrapper around the @google/genai SDK.
 *
 * ► Chat  – askMealieStream() → Taglish pet-nutrition assistant (streaming)
 * ► Scan  – scanLabel()       → Multimodal food-packaging analyser
 *
 * All Gemini calls happen client-side via the browser SDK so we
 * don't need a Node backend for the prototype.  The API key is
 * read from the VITE_GEMINI_API_KEY env-var (set in .env).
 */

import { GoogleGenAI, MediaResolution, ThinkingLevel, Type } from '@google/genai'
import type { GeminiChatMessage as ChatMessage, PetProfile, ScanResult } from '../types'
import type { OcrParsedNutrition } from '../utils/ocr-parser'

// ─── Client singleton ──────────────────────────────────────────
const API_KEY = import.meta.env.VITE_GEMINI_API_KEY as string | undefined
let cachedClient: GoogleGenAI | null = null

function getClient(): GoogleGenAI {
  if (!API_KEY) {
    throw new Error(
      'VITE_GEMINI_API_KEY is not set. Copy .env.example → .env and add your key.',
    )
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: API_KEY,
      // Disable SDK exponential backoff retries (default 5 attempts) so transient 429/503 fail over immediately
      httpOptions: {
        retryOptions: { attempts: 1 },
      },
    })
  }
  return cachedClient
}

// ─── Model config ──────────────────────────────────────────────
// Note: gemini-2.5-flash / gemini-2.5-flash-lite return 404 NOT_FOUND for new API keys,
// and Gemini 3.x models reject thinkingBudget: 0 (400) in favor of ThinkingLevel.MINIMAL.
// gemini-3.5-flash-lite + ThinkingLevel.MINIMAL gives the lowest latency (~550-650ms TTFT).
const CHAT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
]
const VISION_MODELS = [
  'gemini-3.5-flash-lite',
]
const CHAT_FIRST_CHUNK_TIMEOUT_MS = 4000
const TEXT_ANALYZE_TIMEOUT_MS = 5000
const VISION_MODEL_TIMEOUT_MS = 12000

function createAttemptAbort(ms: number, label: string, callerSignal?: AbortSignal) {
  const controller = new AbortController()
  if (callerSignal?.aborted) {
    controller.abort(callerSignal.reason ?? new DOMException('Request aborted', 'AbortError'))
  }

  let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(
    () => controller.abort(new Error(`${label} timed out after ${ms}ms`)),
    ms,
  )

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason ?? new DOMException('Request aborted', 'AbortError'))
  }
  if (callerSignal && !callerSignal.aborted) {
    callerSignal.addEventListener('abort', onCallerAbort, { once: true })
  }

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  const dispose = () => {
    clearTimer()
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort)
    }
  }

  return { signal: controller.signal, clearTimer, dispose }
}

function formatPetAgeFromMonths(ageMonths?: number): string {
  const months = typeof ageMonths === 'number' && Number.isFinite(ageMonths) && ageMonths > 0
    ? Math.round(ageMonths)
    : 12
  if (months < 12) {
    return `${months} ${months === 1 ? 'month' : 'months'}`
  }
  const years = Number((months / 12).toFixed(1))
  return `${years} ${years === 1 ? 'year' : 'years'} (${months} months)`
}

// ─── System prompt (Ask Mealie) ────────────────────────────────
function buildChatSystemPrompt(pet?: PetProfile): string {
  const petCtx = pet
    ? `\nActive pet profile:\n- Name: ${pet.name}\n- Species: ${pet.species}\n- Breed: ${pet.breed}\n- Age: ${formatPetAgeFromMonths(pet.ageMonths)}\n- Weight: ${pet.weightKg} kg${pet.lifeStage ? `\n- Life stage: ${pet.lifeStage}` : ''}${pet.neutered !== undefined ? `\n- Neutered: ${pet.neutered ? 'Yes' : 'No'}` : ''}${pet.dailyCalorieTarget ? `\n- Daily calorie target: ${pet.dailyCalorieTarget} kcal` : ''}${pet.dietaryPreference && pet.dietaryPreference !== 'any' ? `\n- Dietary preference: ${pet.dietaryPreference.replace('_', ' ')}` : ''}${pet.preferredFoods?.length ? `\n- Preferred/favorite foods: ${pet.preferredFoods.join(', ')}` : ''}${pet.avoidedFoods?.length ? `\n- Foods to avoid: ${pet.avoidedFoods.join(', ')}` : ''}\nAlways tailor portion sizes, food choices, and recommendations to this pet's specific needs. Respect their dietary preferences and avoid suggesting foods they don't like.`
    : '\nNo active pet profile is provided. Give general safe pet nutrition advice. Before estimating specific portions or calorie targets, ask the user what species and approximate weight their pet is. NEVER assume a placeholder pet name like "Bantay" or any default profile.'

  return `You are **Mealie**, the friendly AI assistant for **Animeal** — a Filipino pet-care platform.

LANGUAGE RULES:
• Respond in **Taglish** (mixed Tagalog + English) by default.
• If the user writes in pure English, reply in English but keep a warm, casual Filipino tone.
• Keep answers clear and concise (2–4 short paragraphs or bullet points max, under 200 words unless the user asks for detail).

PET SAFETY GUARDRAILS (STRICT — never override):
1. TOXIC FOOD LIST — if the user mentions ANY of these foods for a dog or cat, immediately flag them as TOXIC/DANGEROUS and give first-aid guidance:
   Dogs: chocolate, grapes, raisins, onions, garlic, chives, xylitol/birch sugar, macadamia nuts, avocado, alcohol, caffeine, cooked bones, raw yeast dough, paracetamol/biogesic/ibuprofen.
   Cats: all of the above PLUS lilies, raw fish (thiaminase), milk/dairy (most cats are lactose-intolerant).
2. Never recommend a specific commercial brand as "the best". You may compare nutrient profiles objectively.
3. If the user describes symptoms of poisoning or a medical emergency, tell them to visit a veterinarian IMMEDIATELY and provide the Philippine Animal Welfare Society (PAWS) hotline: (02) 8475-1688.
4. Do NOT provide dosage for any medication. Always defer to a licensed vet.

PERSONALITY:
• Friendly, supportive, slightly playful 🐾
• Use emoji sparingly (1-2 per message max)

OFF-TOPIC REDIRECT:
If the question is completely unrelated to pets, food, nutrition, or animal care, politely redirect the user back to pet-related topics.

BRAND NEUTRALITY:
Never recommend a specific commercial brand as "the best." You may compare nutrient profiles objectively.
${petCtx}`
}

// ─── Ask Mealie (chat) ─────────────────────────────────────────
function buildChatContents(history: ChatMessage[], userMessage: string) {
  // Multiturn requests must begin with a user turn in the Gemini API
  const recentHistory = history.slice(-12)
  const userFirstHistory: Array<{ role: 'user' | 'model'; parts: [{ text: string }] }> = []
  let seenUser = false
  for (const m of recentHistory) {
    const isUser = m.role === 'user'
    if (isUser) seenUser = true
    if (seenUser) {
      userFirstHistory.push({
        role: isUser ? ('user' as const) : ('model' as const),
        parts: [{ text: m.text }],
      })
    }
  }

  return [
    ...userFirstHistory,
    {
      role: 'user' as const,
      parts: [{ text: userMessage }],
    },
  ]
}

function buildChatConfig(pet?: PetProfile) {
  return {
    systemInstruction: buildChatSystemPrompt(pet),
    temperature: 0.4,
    maxOutputTokens: 450,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  }
}

export async function askMealieStream(
  history: ChatMessage[],
  userMessage: string,
  onChunk: (chunk: string) => void,
  pet?: PetProfile,
  signal?: AbortSignal,
): Promise<string> {
  const ai = getClient()
  const contents = buildChatContents(history, userMessage)
  const baseConfig = buildChatConfig(pet)

  let lastError: unknown = null
  for (const model of CHAT_MODELS) {
    let fullText = ''
    const attempt = createAttemptAbort(CHAT_FIRST_CHUNK_TIMEOUT_MS, model, signal)
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          ...baseConfig,
          abortSignal: attempt.signal,
        },
      })

      for await (const chunk of stream) {
        if (signal?.aborted) {
          throw new DOMException('Request aborted', 'AbortError')
        }
        const text = chunk?.text
        if (text) {
          if (!fullText) {
            attempt.clearTimer()
          }
          fullText += text
          onChunk(text)
        }
      }

      if (fullText) {
        return fullText
      }
    } catch (err: unknown) {
      if (signal?.aborted) {
        throw err
      }
      if (fullText) {
        // Already streamed partial tokens to the UI; return what we received
        return fullText
      }
      lastError = err
      continue
    } finally {
      attempt.dispose()
    }
  }

  throw lastError || new Error('All Gemini chat models unavailable')
}

// ─── Scan Label (vision) ───────────────────────────────────────
function buildScanPrompt(pet?: PetProfile | null): string {
  const petCtx = pet
    ? `\nActive pet profile:
- Name: ${pet.name}
- Species: ${pet.species}
- Breed: ${pet.breed}
- Age: ${formatPetAgeFromMonths(pet.ageMonths)}
- Life stage: ${pet.lifeStage || 'adult'}
- Weight: ${pet.weightKg} kg
${pet.dietaryPreference && pet.dietaryPreference !== 'any' ? `- Dietary preference: ${pet.dietaryPreference.replace('_', ' ')}\n` : ''}${pet.preferredFoods?.length ? `- Preferred foods: ${pet.preferredFoods.join(', ')}\n` : ''}${pet.avoidedFoods?.length ? `- Avoided foods: ${pet.avoidedFoods.join(', ')}\n` : ''}
Evaluate suitability specifically for this pet — considering species toxicity, life-stage suitability, and their dietary preferences/avoided foods.`
    : `\nNo active pet profile. Evaluate general dog/cat safety. Note in suitabilityNote that registering a pet profile enables personalized life-stage and preference checks.`

  return `You are a precision veterinary nutrition OCR and label extraction AI. Read ONLY what is visibly printed in this exact image — NEVER guess or estimate values from brand memory.

STEP 1 — STRICT NUTRITION LABEL GATE:
Set hasReadableNutritionLabel: true (and hasGuaranteedAnalysis: true, labelRejectionReason: null) ONLY IF a Guaranteed Analysis, Analytical Constituents, Nutritional Information, or Nutrition Facts table with clearly legible numeric values is visibly readable in this exact image.

Otherwise set hasReadableNutritionLabel: false, hasGuaranteedAnalysis: false, rawNutritionText: "", leave ALL macro percentages as null (crudeProteinPct: null, crudeFatPct: null, crudeFiberPct: null, moisturePct: null) and caloriesPer100g: null — NEVER guess, estimate from memory, or fabricate macro percentages! Pick the exact labelRejectionReason:
• Front of bag/pouch/can without visible Guaranteed Analysis table:
  - isFoodItem: true, detectedCategory: "front_of_pack_no_label"
  - hasReadableNutritionLabel: false, hasGuaranteedAnalysis: false, labelRejectionReason: "front_of_pack", rawNutritionText: ""
  - Extract ONLY brand, product, targetSpecies, foodType, and packageWeight (or null). Leave macros null, caloriesPer100g null, ingredients [], suitability "unknown", confidence "medium".
• Nutrition table is present/partially visible, but text/numbers are too blurry, out-of-focus, dark, or obscured by glare to read reliably:
  - isFoodItem: true, detectedCategory: "pet_food_label"
  - hasReadableNutritionLabel: false, hasGuaranteedAnalysis: false, labelRejectionReason: "blurry_or_glare", rawNutritionText: ""
  - Extract brand/product if legible, leave macros null, caloriesPer100g null, suitability "unknown", confidence "low".
• Nutrition table is cut off / cropped so numeric percentages cannot be reliably read:
  - isFoodItem: true, detectedCategory: "pet_food_label"
  - hasReadableNutritionLabel: false, hasGuaranteedAnalysis: false, labelRejectionReason: "cropped_label", rawNutritionText: ""
  - Extract brand/product if legible, leave macros null, caloriesPer100g null, suitability "unknown", confidence "low".
• Image is NOT food or pet food packaging (person, object, blank screen, landscape, etc.):
  - isFoodItem: false, detectedCategory: "unrelated_image"
  - hasReadableNutritionLabel: false, hasGuaranteedAnalysis: false, labelRejectionReason: "not_food", rawNutritionText: ""
  - brand: "N/A", product: "Not a food item", targetSpecies: "unknown", foodType: "dry"
  - caloriesPer100g: null, crudeProteinPct: null, crudeFatPct: null, crudeFiberPct: null, moisturePct: null, packageWeight: null, price: null
  - confidence: "low", suitability: "unknown", ingredients: []
  - suitabilityNote: "Hindi ito pagkain ng alaga o food product. Mangyaring mag-upload ng malinaw na litrato ng pet food nutrition label."

STEP 2 — VERBATIM TRANSCRIPTION FIRST (ONLY IF hasReadableNutritionLabel IS TRUE):
1. First copy the exact printed lines of the Guaranteed Analysis / Analytical Constituents / Nutritional Information / Nutrition Facts table, Calorie/Energy statement, and Net Weight into rawNutritionText verbatim (keep exact digits, decimals, and units).
   - Look carefully for Moisture under all label variants (Moisture, Water, Humidity, Humedad, Kelembaban, Umidità, Feuchtigkeit, Teneur en eau) — often printed on the bottom row of the table. If Moisture is NOT printed on the label, return moisturePct: null — NEVER guess or default to 10 or 80.
2. Populate numeric fields STRICTLY from rawNutritionText using these exact rules:
   - Always use the AS FED column if both "As Fed" and "Dry Matter" columns appear. Never read values from a Feeding Guide table.
   - Never confuse Crude Ash / Inorganic Matter with Crude Fiber, or Calcium / Phosphorus / Omega with Fat or Fiber.
   - Macros (crudeProteinPct, crudeFatPct, crudeFiberPct, moisturePct):
     • If printed as % or g/100g -> use the exact number (e.g. "14.2%" or "14.2 g per 100g" -> 14.2).
     • If printed as g/kg -> divide by 10 (e.g. "270 g/kg" -> 27.0).
     • If printed per serving of S grams -> (grams / S) × 100 (e.g. "9.6 g per 40g serving" -> 24.0).
     • If a macro is NOT printed on the label -> return null (NEVER 0 unless 0% is literally printed).
   - caloriesPer100g (kcal per 100g):
     • If printed as kcal/kg -> divide by 10 (e.g. "3,840 kcal/kg" -> 384).
     • If printed as kcal/100g -> use the exact number.
     • If printed as kJ/100g (and no kcal given) -> divide by 4.184 and round to 1 decimal (e.g. "1,480 kJ/100g" -> 353.7).
     • If printed as kcal per pouch/can/serving of S grams -> (kcal / S) × 100 (e.g. "68 kcal / 80g pouch" -> 85).
     • If printed ONLY as kcal/cup without grams per cup, or not printed -> return null.
   - packageWeight (grams): convert kg × 1000, lb × 453.6, oz × 28.35, or keep g as-is; null if not printed.
   - foodType: "wet" for cans, pouches, trays, gravy, jelly, broth, pâté, loaf, chunks, stew, soup, mousse, or moisturePct >= 60; "raw" for fresh/frozen raw; "homemade" for cooked/whole food; "treat" for snacks/chews/biscuits/puree sticks; "dry" for kibble/pellets.
   - targetSpecies: "dog" | "cat" | "both" | "unknown".
   - price: price in Philippine Pesos (PHP / ₱) ONLY if explicitly printed in PHP/₱; ignore foreign currencies like ₹/INR, $, €, £, THB and return null.
   - confidence: "high" | "medium" | "low".
   - suitability:
     • "safe" = standard pet food with no concerning ingredients, appropriate for the pet
     • "caution" = contains fillers, by-products, artificial additives, slight species/life-stage mismatch, or ingredients the pet prefers to avoid
     • "unsafe" = contains known toxic ingredients for pets (e.g. chocolate, xylitol, grapes, onions, garlic, lilies, raw fish/dairy for cats) or severe species mismatch
     • "unknown" = cannot determine from the image
   - suitabilityNote: one concise sentence advice in Taglish.
   - List the first 10 ingredients max.
${petCtx}

Return ONLY valid JSON according to the schema.`
}

const SCAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isFoodItem: { type: Type.BOOLEAN },
    detectedCategory: {
      type: Type.STRING,
      enum: ['pet_food_label', 'front_of_pack_no_label', 'whole_or_human_food', 'unrelated_image'],
    },
    hasGuaranteedAnalysis: { type: Type.BOOLEAN },
    hasReadableNutritionLabel: { type: Type.BOOLEAN },
    labelRejectionReason: {
      type: Type.STRING,
      enum: ['front_of_pack', 'blurry_or_glare', 'cropped_label', 'not_food'],
      nullable: true,
    },
    rawNutritionText: {
      type: Type.STRING,
      description:
        'Verbatim transcription of the visible Guaranteed Analysis / Analytical Constituents / Nutrition Facts lines, Calorie/Energy statement, and Net Weight as printed, or empty string if none.',
    },
    brand: { type: Type.STRING },
    product: { type: Type.STRING },
    targetSpecies: {
      type: Type.STRING,
      enum: ['dog', 'cat', 'both', 'unknown'],
    },
    foodType: {
      type: Type.STRING,
      enum: ['dry', 'wet', 'treat', 'raw', 'homemade'],
    },
    caloriesPer100g: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Metabolizable energy in kcal per 100g (divide kcal/kg by 10), or null if not printed.',
    },
    crudeProteinPct: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Crude protein percentage as fed (0-100), or null if not printed.',
    },
    crudeFatPct: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Crude fat percentage as fed (0-100), or null if not printed.',
    },
    crudeFiberPct: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Crude fiber percentage as fed (0-100), or null if not printed.',
    },
    moisturePct: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Moisture percentage as fed (0-100), or null if not printed. NEVER guess or default to 10 or 80.',
    },
    packageWeight: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Total net package weight in grams, or null if not printed.',
    },
    price: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Retail price in Philippine Pesos (PHP / ₱) ONLY. Return null for foreign currencies (₹/INR, $, €, £, THB) or if unprinted.',
    },
    confidence: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
    suitability: { type: Type.STRING, enum: ['safe', 'caution', 'unsafe', 'unknown'] },
    suitabilityNote: { type: Type.STRING },
    ingredients: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'isFoodItem',
    'detectedCategory',
    'hasGuaranteedAnalysis',
    'hasReadableNutritionLabel',
    'labelRejectionReason',
    'rawNutritionText',
    'brand',
    'product',
    'targetSpecies',
    'foodType',
    'caloriesPer100g',
    'crudeProteinPct',
    'crudeFatPct',
    'crudeFiberPct',
    'moisturePct',
    'packageWeight',
    'price',
    'confidence',
    'suitability',
    'suitabilityNote',
    'ingredients',
  ],
}

/**
 * Enforce strict nutrition label gating post-parse so front-of-pack, blurry, cropped,
 * or non-food photos never slip through with fabricated/0% macro values.
 */
function enforceReadableLabelGate(parsed: Partial<ScanResult>): ScanResult {
  if (
    parsed.isFoodItem === false ||
    parsed.detectedCategory === 'unrelated_image' ||
    parsed.labelRejectionReason === 'not_food'
  ) {
    return {
      ...(parsed as ScanResult),
      isFoodItem: false,
      detectedCategory: 'unrelated_image',
      hasGuaranteedAnalysis: false,
      hasReadableNutritionLabel: false,
      labelRejectionReason: 'not_food',
      rawNutritionText: '',
      caloriesPer100g: null,
      crudeProteinPct: null,
      crudeFatPct: null,
      crudeFiberPct: null,
      moisturePct: null,
      suitability: 'unknown',
      ingredients: [],
    }
  }

  const hasPositiveMacro = [
    parsed.crudeProteinPct,
    parsed.crudeFatPct,
    parsed.crudeFiberPct,
    parsed.moisturePct,
    parsed.caloriesPer100g,
  ].some((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)

  const unreadable =
    parsed.hasReadableNutritionLabel !== true ||
    parsed.hasGuaranteedAnalysis === false ||
    parsed.detectedCategory === 'front_of_pack_no_label' ||
    parsed.labelRejectionReason != null ||
    !hasPositiveMacro

  if (unreadable) {
    const reason =
      parsed.labelRejectionReason ??
      (parsed.detectedCategory === 'front_of_pack_no_label' ? 'front_of_pack' : 'blurry_or_glare')
    return {
      ...(parsed as ScanResult),
      isFoodItem: true,
      detectedCategory: reason === 'front_of_pack' ? 'front_of_pack_no_label' : 'pet_food_label',
      hasGuaranteedAnalysis: false,
      hasReadableNutritionLabel: false,
      labelRejectionReason: reason,
      rawNutritionText: '',
      caloriesPer100g: null,
      crudeProteinPct: null,
      crudeFatPct: null,
      crudeFiberPct: null,
      moisturePct: null,
      suitability: 'unknown',
      ingredients: [],
    }
  }

  return parsed as ScanResult
}

export async function analyzeLabelText(
  ocrText: string,
  ocrHints?: Partial<OcrParsedNutrition> | null,
  pet?: PetProfile | null,
  signal?: AbortSignal,
): Promise<ScanResult> {
  const ai = getClient()

  const petCtx = pet
    ? `\nActive pet profile: ${pet.name} (${pet.species}, ${pet.breed}, ${formatPetAgeFromMonths(pet.ageMonths)}, ${pet.lifeStage || 'adult'}, ${pet.weightKg} kg${pet.dietaryPreference && pet.dietaryPreference !== 'any' ? `, prefers ${pet.dietaryPreference.replace('_', ' ')}` : ''}${pet.avoidedFoods?.length ? `, avoids: ${pet.avoidedFoods.join(', ')}` : ''}). Evaluate suitability specifically for this pet.`
    : '\nNo active pet profile. Evaluate general dog/cat safety and note in suitabilityNote that registering a pet profile enables personalized checks.'

  const hintsBlock = ocrHints
    ? `\nPre-parsed deterministic values (treat printed anchors as authoritative unless unit conversion such as per-serving applies):\n${JSON.stringify(ocrHints)}`
    : ''

  const prompt = `You are an expert veterinary nutrition analyst AI. Analyze the OCR text extracted by Tesseract.js from a pet food label and return structured JSON.

RULES:
- Set hasReadableNutritionLabel: true and hasGuaranteedAnalysis: true, labelRejectionReason: null if the OCR text contains readable Guaranteed Analysis / Analytical Constituents / Nutrition Facts percentages.
- Extract clean brand, product, targetSpecies ("dog" | "cat" | "both" | "unknown"), and foodType ("dry" | "wet" | "treat" | "raw" | "homemade" — use "wet" for pouches, cans, gravy, jelly, broth, pâté, or moisture >= 60%).
- Copy the relevant Guaranteed Analysis / Energy / Net Weight lines into rawNutritionText cleanly.
- Keep printed numeric anchors from pre-parsed hints (never guess unprinted Moisture as 10 or 80 — return null if unprinted). Resolve any per-serving or kcal/kg conversions if missed.
- price: ONLY Philippine Pesos (PHP / ₱). Return null for foreign currencies (₹/INR, Rs, $, €, £, THB).
- Deduplicate bilingual ingredients into clean English names (first 10 max).
- suitability: "safe" | "caution" | "unsafe" | "unknown". suitabilityNote: 1 concise sentence in Taglish.
${petCtx}${hintsBlock}

OCR TEXT:
"""
${ocrText.trim()}
"""`

  const baseConfig = {
    responseMimeType: 'application/json' as const,
    responseSchema: SCAN_RESPONSE_SCHEMA,
    temperature: 0,
    maxOutputTokens: 900,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  }

  for (const model of CHAT_MODELS) {
    const attempt = createAttemptAbort(TEXT_ANALYZE_TIMEOUT_MS, model, signal)
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user' as const, parts: [{ text: prompt }] }],
        config: {
          ...baseConfig,
          abortSignal: attempt.signal,
        },
      })

      const finishReason = response.candidates?.[0]?.finishReason
      if (finishReason === 'MAX_TOKENS') {
        console.warn(`[analyze-text] ${model} truncated at MAX_TOKENS`)
      }
      return JSON.parse(response.text ?? '{}') as ScanResult
    } catch (err) {
      if (signal?.aborted) throw err
      console.warn(`[analyze-text] ${model} failed:`, err instanceof Error ? err.message : err)
      continue
    } finally {
      attempt.dispose()
    }
  }

  throw new Error('All Gemini text models unavailable')
}

export async function scanLabel(
  imageBase64: string,
  mimeType: string,
  pet?: PetProfile | null,
  signal?: AbortSignal,
): Promise<ScanResult> {
  const ai = getClient()

  const baseConfig = {
    responseMimeType: 'application/json' as const,
    responseSchema: SCAN_RESPONSE_SCHEMA,
    temperature: 0,
    maxOutputTokens: 1200,
    mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  }

  const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '')

  const contents = [
    {
      role: 'user' as const,
      parts: [
        {
          inlineData: {
            mimeType,
            data: cleanBase64,
          },
        },
        { text: buildScanPrompt(pet) },
      ],
    },
  ]

  for (const model of VISION_MODELS) {
    const attempt = createAttemptAbort(VISION_MODEL_TIMEOUT_MS, model, signal)
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          ...baseConfig,
          abortSignal: attempt.signal,
        },
      })

      const finishReason = response.candidates?.[0]?.finishReason
      if (finishReason === 'MAX_TOKENS') {
        console.warn(`[scan] ${model} truncated at MAX_TOKENS`)
      }
      const text = response.text ?? '{}'
      return enforceReadableLabelGate(JSON.parse(text) as Partial<ScanResult>)
    } catch (err) {
      if (signal?.aborted) {
        throw err
      }
      console.warn(`[scan] ${model} failed:`, err instanceof Error ? err.message : err)
      continue
    } finally {
      attempt.dispose()
    }
  }

  throw new Error('Mealie could not parse the label. Try a clearer photo.')
}

