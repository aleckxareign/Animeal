import { GoogleGenAI, MediaResolution, ThinkingLevel, Type } from '@google/genai'

let cachedGeminiClient = null

/**
 * Returns a cached GoogleGenAI client using strictly the server-side GEMINI_API_KEY.
 * Never reads VITE_-prefixed client variables.
 */
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      // Disable SDK exponential backoff retries so transient 429/503 fail over immediately
      httpOptions: {
        retryOptions: { attempts: 1 },
      },
    })
  }
  return cachedGeminiClient
}

const CHAT_MODELS = ['gemini-3.8-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite']
const VISION_MODELS = ['gemini-3.8-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite']
const CHAT_MODEL_TIMEOUT_MS = 3500
const TEXT_ANALYZE_TIMEOUT_MS = 5000
const VISION_MODEL_TIMEOUT_MS = 12000

function withTimeout(promise, ms, label = 'Gemini request') {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    }),
  ]).finally(() => clearTimeout(timer))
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

function buildServerMealiePrompt(pet) {
  const petCtx = pet
    ? `\nActive pet profile:
- Name: ${pet.name || 'Pet'}
- Species: ${pet.species || 'dog'}
- Breed: ${pet.breed || 'Mixed'}
- Age: ${pet.age ? `${pet.age} years` : pet.ageMonths ? `${pet.ageMonths} months` : '1 year'}
- Weight: ${pet.weight || pet.weightKg || '5'} kg${pet.lifeStage ? `\n- Life stage: ${pet.lifeStage}` : ''}${pet.neutered !== undefined ? `\n- Neutered: ${pet.neutered ? 'Yes' : 'No'}` : ''}${pet.dailyCalorieTarget ? `\n- Daily calorie target: ${pet.dailyCalorieTarget} kcal` : ''}${pet.dietaryPreference && pet.dietaryPreference !== 'any' ? `\n- Dietary preference: ${pet.dietaryPreference.replace('_', ' ')}` : ''}${pet.preferredFoods?.length ? `\n- Preferred/favorite foods: ${Array.isArray(pet.preferredFoods) ? pet.preferredFoods.join(', ') : pet.preferredFoods}` : ''}${pet.avoidedFoods?.length ? `\n- Foods to avoid: ${Array.isArray(pet.avoidedFoods) ? pet.avoidedFoods.join(', ') : pet.avoidedFoods}` : ''}
Always tailor portion sizes, food choices, and recommendations to this pet's exact profile. Respect their dietary preferences and avoid suggesting foods they dislike.`
    : '\nNo active pet profile is provided. Give general safe pet nutrition advice. Before estimating specific portions or calorie targets, ask the user what species and approximate weight their pet is. NEVER assume a placeholder pet name like "Bantay" or any default profile.'

  return `You are **Mealie**, the friendly AI pet nutrition & care assistant for **Animeal** — a Filipino pet-care platform.

LANGUAGE RULES:
• Respond in natural **Taglish** (conversational mixed Tagalog and English).
• If the user queries in pure English, reply in friendly English with Filipino hospitality.
• Keep answers clear and concise (2–4 short paragraphs or bullet points max, under 200 words unless in-depth breakdown is explicitly requested).

CRITICAL PET SAFETY GUARDRAILS (STRICT):
1. TOXIC SUBSTANCES: Immediately flag and alert on: chocolate/cacao, grapes, raisins, onions (sibuyas), garlic (bawang), chives, xylitol (artificial sweetener), macadamia nuts, avocado, alcohol, coffee/caffeine, cooked bones, raw yeast dough, paracetamol/biogesic/ibuprofen.
   Cats additionally: lilies (deadly!), raw fish (thiaminase), cow's milk (lactose intolerance).
2. EMERGENCY: If user describes poisoning symptoms or severe distress, urge them to visit a veterinarian IMMEDIATELY and mention the PAWS Emergency line: (02) 8475-1688.
3. NEVER prescribe drug dosages or substitute for veterinary diagnoses.
4. BRAND NEUTRALITY: Never recommend a specific commercial brand as "the best." You may compare nutrient profiles objectively.
5. OFF-TOPIC REDIRECT: If the question is completely unrelated to pets, food, nutrition, or animal care, politely redirect back to pet care.
${petCtx}`
}

/**
 * Shared handler for POST /api/ai/chat (Express & Vercel Serverless). Supports SSE streaming and JSON.
 */
export async function handleAiChat(req, res) {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const { message, history = [], pet, stream: wantStream = false } = req.body || {}
  const isStreamRequested =
    Boolean(wantStream) || (req.headers?.accept || '').includes('text/event-stream')

  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return res.status(400).json({ error: 'Message cannot be empty.' })
  }
  if (message.length > 2000) {
    return res.status(400).json({ error: 'Message is too long (maximum 2,000 characters).' })
  }

  const ai = getGeminiClient()
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the backend server. Falling back to local assistant.',
      fallback: true,
    })
  }

  const recentHistory = Array.isArray(history) ? history.slice(-12) : []
  const userFirstHistory = []
  let seenUser = false
  for (const m of recentHistory) {
    const isUser = m.role === 'user'
    if (isUser) seenUser = true
    if (seenUser) {
      userFirstHistory.push({
        role: isUser ? 'user' : 'model',
        parts: [{ text: m.text || m.content || '' }],
      })
    }
  }

  const contents = [
    ...userFirstHistory,
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ]

  const config = {
    systemInstruction: buildServerMealiePrompt(pet),
    temperature: 0.4,
    topP: 0.9,
    maxOutputTokens: 450,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  }

  let clientAborted = false
  if (typeof res.on === 'function') {
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true
      }
    })
  }

  let lastErr = null
  for (const model of CHAT_MODELS) {
    if (clientAborted) return
    try {
      if (isStreamRequested) {
        const stream = await withTimeout(
          ai.models.generateContentStream({
            model,
            contents,
            config,
          }),
          CHAT_MODEL_TIMEOUT_MS,
          model
        )

        const iterator = stream[Symbol.asyncIterator]()
        let started = false
        while (true) {
          if (clientAborted) return
          const nextStep = started
            ? await iterator.next()
            : await withTimeout(iterator.next(), CHAT_MODEL_TIMEOUT_MS, `${model} first token`)
          if (nextStep.done) break
          const text = nextStep.value?.text
          if (!text) continue
          if (!started) {
            started = true
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
            res.setHeader('Cache-Control', 'no-cache, no-transform')
            res.setHeader('Connection', 'keep-alive')
            res.setHeader('X-Accel-Buffering', 'no')
            if (typeof res.flushHeaders === 'function') {
              res.flushHeaders()
            }
          }
          res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`)
        }

        if (started) {
          res.write(`data: ${JSON.stringify({ done: true, timestamp: new Date().toISOString() })}\n\n`)
          return res.end()
        }
        continue
      }

      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents,
          config,
        }),
        CHAT_MODEL_TIMEOUT_MS,
        model
      )

      if (response.text) {
        return res.json({ reply: response.text, role: 'mealie', timestamp: new Date().toISOString() })
      }
    } catch (err) {
      lastErr = err
      if (res.headersSent) {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ error: err?.message || 'Stream interrupted' })}\n\n`)
          res.end()
        }
        return
      }
      continue
    }
  }

  console.error('Server Gemini error (all models exhausted):', lastErr)
  if (!res.headersSent) {
    return res.status(500).json({
      error: lastErr?.message || 'Gemini API call failed',
      fallback: true,
    })
  }
}

/**
 * Shared handler for POST /api/ai/scan (Express & Vercel Serverless).
 */
export async function handleAiScan(req, res) {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const { imageBase64, mimeType = 'image/jpeg', pet = null } = req.body || {}

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid imageBase64 in request body.' })
  }

  const allowedMime = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowedMime.includes(mimeType)) {
    return res.status(400).json({ error: 'Unsupported file format. Please upload JPG, PNG, or WebP.' })
  }

  if (imageBase64.length > 20 * 1024 * 1024) {
    return res.status(413).json({ error: 'Image exceeds maximum 15MB file upload limit.' })
  }

  const ai = getGeminiClient()
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the backend server.',
      fallback: true,
    })
  }

  const petCtx = pet
    ? `\nActive pet profile:
- Name: ${pet.name || 'Pet'}
- Species: ${pet.species || 'dog'}
- Breed: ${pet.breed || 'Mixed'}
- Life stage: ${pet.lifeStage || 'adult'}
- Weight: ${pet.weight || pet.weightKg || 5} kg
${pet.dietaryPreference && pet.dietaryPreference !== 'any' ? `- Dietary preference: ${pet.dietaryPreference.replace('_', ' ')}\n` : ''}${pet.preferredFoods?.length ? `- Preferred foods: ${Array.isArray(pet.preferredFoods) ? pet.preferredFoods.join(', ') : pet.preferredFoods}\n` : ''}${pet.avoidedFoods?.length ? `- Avoided foods: ${Array.isArray(pet.avoidedFoods) ? pet.avoidedFoods.join(', ') : pet.avoidedFoods}\n` : ''}
Evaluate suitability specifically for this pet — considering species toxicity, life-stage suitability, and their dietary preferences/avoided foods.`
    : '\nNo active pet profile is provided. Evaluate general dog/cat safety. Note in suitabilityNote that registering a pet profile enables personalized life-stage and preference checks.'

  const prompt = `You are a precision veterinary nutrition OCR and label extraction AI. Read ONLY what is visibly printed in this exact image — NEVER guess or estimate values from brand memory.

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
     • "safe": balanced, no toxic ingredients, matches pet profile
     • "caution": contains fillers, by-products, artificial additives, slight life-stage mismatch, or avoided foods
     • "unsafe": contains known toxic substances (chocolate, xylitol, grapes, onions, garlic, lilies, raw fish/dairy for cats) or severe mismatch
     • "unknown": cannot determine from image
   - suitabilityNote: one concise sentence advice in Taglish.
   - ingredients: array of string ingredient names (first 10 max).

${petCtx}

Return ONLY a valid JSON object (no markdown, no backticks, no code fence).`

  try {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '')
    const contents = [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType,
            },
          },
          { text: prompt },
        ],
      },
    ]

    const config = {
      responseMimeType: 'application/json',
      responseSchema: SCAN_RESPONSE_SCHEMA,
      temperature: 0,
      maxOutputTokens: 1200,
      mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    }

    let lastErr = null
    for (const model of VISION_MODELS) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents,
            config,
          }),
          VISION_MODEL_TIMEOUT_MS,
          model
        )

        const finishReason = response.candidates?.[0]?.finishReason
        if (finishReason === 'MAX_TOKENS') {
          console.warn(`[scan] ${model} truncated at MAX_TOKENS`)
        }
        const text = response.text || '{}'
        const parsed = JSON.parse(text)
        return res.json(parsed)
      } catch (modelErr) {
        console.warn(`[scan] ${model} failed:`, modelErr instanceof Error ? modelErr.message : modelErr)
        lastErr = modelErr
        continue
      }
    }

    throw lastErr || new Error('All Gemini vision models unavailable')
  } catch (err) {
    console.error('Server Gemini scan error:', err)
    return res.status(500).json({ error: err.message || 'Failed to scan image with Gemini' })
  }
}

/**
 * Shared handler for POST /api/ai/analyze-text (Express & Vercel Serverless).
 */
export async function handleAiAnalyzeText(req, res) {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const { ocrText, ocrHints = null, pet = null } = req.body || {}

  if (!ocrText || typeof ocrText !== 'string' || ocrText.trim().length === 0) {
    return res.status(400).json({ error: 'Missing or invalid ocrText in request body.' })
  }
  if (ocrText.length > 15000) {
    return res.status(400).json({ error: 'ocrText exceeds maximum 15,000 characters.' })
  }

  const ai = getGeminiClient()
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the backend server.',
      fallback: true,
    })
  }

  const petCtx = pet
    ? `\nActive pet profile: ${pet.name || 'Pet'} (${pet.species || 'dog'}, ${pet.breed || 'Mixed'}, ${pet.lifeStage || 'adult'}, ${pet.weight || pet.weightKg || 5} kg${pet.dietaryPreference && pet.dietaryPreference !== 'any' ? `, prefers ${pet.dietaryPreference.replace('_', ' ')}` : ''}${Array.isArray(pet.avoidedFoods) && pet.avoidedFoods.length ? `, avoids: ${pet.avoidedFoods.join(', ')}` : ''}). Evaluate suitability specifically for this pet.`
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

  try {
    const config = {
      responseMimeType: 'application/json',
      responseSchema: SCAN_RESPONSE_SCHEMA,
      temperature: 0,
      maxOutputTokens: 900,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    }

    let lastErr = null
    for (const model of CHAT_MODELS) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config,
          }),
          TEXT_ANALYZE_TIMEOUT_MS,
          model
        )

        const finishReason = response.candidates?.[0]?.finishReason
        if (finishReason === 'MAX_TOKENS') {
          console.warn(`[analyze-text] ${model} truncated at MAX_TOKENS`)
        }
        const parsed = JSON.parse(response.text || '{}')
        return res.json(parsed)
      } catch (modelErr) {
        console.warn(`[analyze-text] ${model} failed:`, modelErr instanceof Error ? modelErr.message : modelErr)
        lastErr = modelErr
        continue
      }
    }

    throw lastErr || new Error('All Gemini text models unavailable')
  } catch (err) {
    console.error('Server Gemini analyze-text error:', err)
    return res.status(500).json({ error: err.message || 'Failed to analyze OCR text with Gemini' })
  }
}
