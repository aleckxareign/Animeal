import { GoogleGenAI } from '@google/genai'

/**
 * Returns a GoogleGenAI client using strictly the server-side GEMINI_API_KEY.
 * Never reads VITE_-prefixed client variables.
 */
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null
  return new GoogleGenAI({ apiKey })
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
 * Shared handler for POST /api/ai/chat (Express & Vercel Serverless).
 */
export async function handleAiChat(req, res) {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const { message, history = [], pet } = req.body || {}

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

  // Multiturn requests must begin with a user turn in the Gemini API
  const userFirstHistory = []
  let seenUser = false
  for (const m of history) {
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
    temperature: 0.7,
    topP: 0.9,
    maxOutputTokens: 600,
    thinkingConfig: { thinkingBudget: 0 },
  }

  const candidateModels = [
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3.1-flash-lite',
  ]

  let lastErr = null
  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      })

      if (response.text) {
        return res.json({ reply: response.text, role: 'mealie', timestamp: new Date().toISOString() })
      }
    } catch (err) {
      lastErr = err
      continue
    }
  }

  console.error('Server Gemini error (all models exhausted):', lastErr)
  return res.status(500).json({
    error: lastErr?.message || 'Gemini API call failed',
    fallback: true,
  })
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

  const prompt = `You are an expert veterinary nutritionist AI. Analyze this image.

STEP 1 — CLASSIFY THE IMAGE:
• If this image is pet food packaging, a guaranteed analysis table, or a pet food product:
  - isFoodItem: true
  - detectedCategory: "pet_food_label"
• If this image is human food, whole ingredients (e.g. cooked chicken, carrots, fruits, meat):
  - isFoodItem: true
  - detectedCategory: "whole_or_human_food"
• If this image is NOT a food item (e.g. person, household object, blank/blurry screen, car, electronics, landscape, or non-food):
  - isFoodItem: false
  - detectedCategory: "unrelated_image"
  - brand: "N/A"
  - productName: "Not a food item"
  - caloriesPer100g: null, protein: null, fat: null, fiber: null, moisture: null, packageWeight: null, price: null
  - confidence: "low"
  - suitability: "unknown"
  - suitabilityNote: "Hindi ito pagkain ng alaga o food product. Mangyaring mag-upload ng malinaw na litrato ng pet food packaging o pagkain."
  - ingredients: []

STEP 2 — IF isFoodItem IS TRUE:
Extract the guaranteed analysis and details into a valid raw JSON object:
- brand: string
- product: string
- productName: string
- caloriesPer100g: number in kcal or null
- crudeProteinPct: crude protein percentage as number or null
- crudeFatPct: crude fat percentage as number or null
- crudeFiberPct: crude fiber percentage as number or null
- moisturePct: moisture percentage as number or null
- protein: crude protein percentage as number or null
- fat: crude fat percentage as number or null
- fiber: crude fiber percentage as number or null
- moisture: moisture percentage as number or null
- packageWeight: weight in grams as number or null
- price: price in PHP or null
- confidence: "high" | "medium" | "low"
- suitability: "safe" | "caution" | "unsafe" | "unknown"
- suitabilityNote: one sentence advice in Taglish
- ingredients: array of string ingredient names (max 10)
- isFoodItem: true
- detectedCategory: "pet_food_label" | "whole_or_human_food"

Suitability rating guidelines:
- "safe": balanced, no toxic ingredients, matches pet profile
- "caution": contains fillers, by-products, artificial additives, slight life-stage mismatch, or avoided foods
- "unsafe": contains known toxic substances (chocolate, xylitol, grapes, onions, garlic, lilies, raw fish/dairy for cats) or severe mismatch
- "unknown": cannot determine from image

${petCtx}

Return ONLY a valid JSON object (no markdown, no backticks, no code fence).`

  try {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '')
    const contents = [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              data: cleanBase64,
              mimeType,
            },
          },
        ],
      },
    ]

    const config = {
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingBudget: 0 },
    }

    let response
    try {
      response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents,
        config,
      })
    } catch (modelErr) {
      if (
        modelErr.status === 503 ||
        modelErr.message?.includes('503') ||
        modelErr.message?.includes('capacity') ||
        modelErr.message?.includes('overloaded') ||
        modelErr.message?.includes('RESOURCE_EXHAUSTED')
      ) {
        response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-lite',
          contents,
          config,
        })
      } else {
        throw modelErr
      }
    }

    const text = response.text || '{}'
    const parsed = JSON.parse(text)
    return res.json(parsed)
  } catch (err) {
    console.error('Server Gemini scan error:', err)
    return res.status(500).json({ error: err.message || 'Failed to scan image with Gemini' })
  }
}
