import { sanitizeScannedNutrition } from './calories'

export type OcrParsedNutrition = {
  hasAnalysisHeader: boolean
  crudeProteinPct: number | null
  crudeFatPct: number | null
  crudeFiberPct: number | null
  moisturePct: number | null
  caloriesPer100g: number | null
  packageWeight: number | null
  price: number | null
  foundMacroCount: number
  matchedLines: string[]
}

const ANALYSIS_HEADER_RE =
  /guaranteed\s+analysis|analisa\s+yang\s+terjamin|analytical\s+constituents|nutritional?\s+(?:facts|information|analysis)/i

const ANY_NUTRIENT_RE =
  /(?:crude\s+(?:protein|f[ao]t|fib(?:er|re)s?|ash)|protein\s+kasar|lemak\s+kasar|serat\s+kasar|k[ao]ndung[ao]n\s+a[ie]r?|moisture|calcium|phosphorus|taurine|inorganic\s+matter)/i

function parseNum(raw: string): number {
  return Number(raw.replace(/,/g, '.').replace(/\s+/g, ''))
}

function normalizeOcrLines(rawText: string): string[] {
  return rawText
    .replace(/\r\n?/g, '\n')
    .replace(/[≥]/g, '>=')
    .replace(/[≤]/g, '<=')
    .replace(/[|¦]/g, ' ')
    .replace(/(\d),(\d)\s*%/g, '$1.$2%')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

function extractPctFromWindow(windowText: string): number | null {
  const gPerKg = windowText.match(/(\d+(?:[.,]\d+)?)\s*g\s*(?:\/|per)\s*kg/i)
  if (gPerKg) {
    return Number((parseNum(gPerKg[1]) / 10).toFixed(2))
  }
  const pctOr100g = windowText.match(
    /(?:>=|<=|>|<|min\.?|max\.?|not\s+less\s+than|not\s+more\s+than|tidak\s+kurang\s+dari|tidak\s+lebih\s+dari)?\s*(\d+(?:[.,]\d+)?)\s*(?:%|g\s*(?:\/|per)\s*100\s*g)/i,
  )
  if (pctOr100g) {
    return parseNum(pctOr100g[1])
  }
  return null
}

function findMacroLineValue(
  lines: string[],
  labelRe: RegExp,
  excludeRe: RegExp | null,
  matchedLines: string[],
  claimedLineIndices: Set<number>,
): number | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^ingredients?\b/i.test(line)) continue
    if (excludeRe && excludeRe.test(line)) continue
    if (!labelRe.test(line)) continue

    // Check same line first (after the matched label)
    const match = line.match(labelRe)
    const afterLabel = match ? line.slice((match.index ?? 0) + match[0].length) : line
    const sameLineVal = extractPctFromWindow(afterLabel)
    if (sameLineVal !== null && !claimedLineIndices.has(i)) {
      claimedLineIndices.add(i)
      if (!matchedLines.includes(line)) matchedLines.push(line)
      return sameLineVal
    }

    // Look ahead up to 5 lines for sparse-text / bilingual wrapped values, stopping at next nutrient header
    for (let j = i + 1; j <= Math.min(i + 5, lines.length - 1); j++) {
      const nextLine = lines[j]
      if (ANY_NUTRIENT_RE.test(nextLine) && !labelRe.test(nextLine)) {
        break
      }
      if (claimedLineIndices.has(j)) continue
      const nextVal = extractPctFromWindow(nextLine)
      if (nextVal !== null) {
        claimedLineIndices.add(j)
        const combined = `${line} ${nextLine}`
        if (!matchedLines.includes(combined)) matchedLines.push(combined)
        return nextVal
      }
    }

    // Check 1 line immediately before if sparse-text placed % just above the bilingual sub-label
    if (i - 1 >= 0 && !claimedLineIndices.has(i - 1)) {
      const prevLine = lines[i - 1]
      if (/%(?:\s|$)|g\s*(?:\/|per)\s*(?:100\s*g|kg)/i.test(prevLine)) {
        const prevVal = extractPctFromWindow(prevLine)
        if (prevVal !== null) {
          claimedLineIndices.add(i - 1)
          const combined = `${line} ${prevLine}`
          if (!matchedLines.includes(combined)) matchedLines.push(combined)
          return prevVal
        }
      }
    }
  }
  return null
}

/**
 * Extract deterministic nutrition facts, calories, net weight, and PHP price from OCR text.
 */
export function parseNutritionFromOcrText(rawText: string): OcrParsedNutrition {
  const lines = normalizeOcrLines(rawText)
  const joined = lines.join('\n')
  const matchedLines: string[] = []
  const claimedLineIndices = new Set<number>()

  const hasAnalysisHeader = ANALYSIS_HEADER_RE.test(joined)

  const rawProtein = findMacroLineValue(
    lines,
    /(?:crude\s+protein|protein\s+kasar|\bprotein\b)/i,
    /ingredients?\b|high\s+protein|protein\s+source/i,
    matchedLines,
    claimedLineIndices,
  )
  const rawFat = findMacroLineValue(
    lines,
    /(?:crude\s+f[ao]t|fat\s+content|lemak\s+kasar|total\s+fat)/i,
    /omega|fatty\s+acids/i,
    matchedLines,
    claimedLineIndices,
  )
  const rawFiber = findMacroLineValue(
    lines,
    /(?:crude\s+fib(?:er|re)s?|serat\s+kasar|dietary\s+fib(?:er|re))/i,
    /\bash\b|inorganic/i,
    matchedLines,
    claimedLineIndices,
  )
  const rawMoisture = findMacroLineValue(
    lines,
    /(?:m[o0]istur[e]?|k[ao]ndung[ao]n\s+a[ie]r?|humidity|humedad|kelembaban|umidit[aà]|feuchtigkeit|teneur\s+en\s+eau)/i,
    null,
    matchedLines,
    claimedLineIndices,
  )

  // Calories (kcal/100g)
  let rawCalories: number | null = null
  const kcalPerKg = joined.match(
    /(\d[\d,.\s]*)\s*(?:kcal|kilocalories)[^.\n]{0,35}(?:per\s*(?:kg|kilogram)|\/\s*kg)/i,
  )
  if (kcalPerKg) {
    const val = Number(kcalPerKg[1].replace(/[,\s]/g, ''))
    if (Number.isFinite(val) && val > 0) {
      rawCalories = Number((val / 10).toFixed(1))
      matchedLines.push(kcalPerKg[0].trim())
    }
  } else {
    const kcalPer100g = joined.match(
      /(\d+(?:[.,]\d+)?)\s*kcal\s*(?:per\s*100\s*g|\/\s*100\s*g)/i,
    )
    if (kcalPer100g) {
      rawCalories = parseNum(kcalPer100g[1])
      matchedLines.push(kcalPer100g[0].trim())
    } else {
      const kcalPerServing = joined.match(
        /(\d+(?:[.,]\d+)?)\s*kcal\s*(?:\/|per)\s*(\d+(?:[.,]\d+)?)\s*g\b/i,
      )
      if (kcalPerServing) {
        const kcal = parseNum(kcalPerServing[1])
        const grams = parseNum(kcalPerServing[2])
        if (grams > 0) {
          rawCalories = Number(((kcal / grams) * 100).toFixed(1))
          matchedLines.push(kcalPerServing[0].trim())
        }
      } else {
        const kjPer100g = joined.match(
          /(\d[\d,.\s]*)\s*kJ\s*(?:\/|per)\s*100\s*g/i,
        )
        if (kjPer100g) {
          const kj = Number(kjPer100g[1].replace(/[,\s]/g, ''))
          if (Number.isFinite(kj) && kj > 0) {
            rawCalories = Number((kj / 4.184).toFixed(1))
            matchedLines.push(kjPer100g[0].trim())
          }
        }
      }
    }
  }

  // Net package weight (grams)
  let rawWeight: number | null = null
  const convertWeight = (val: number, unit: string): number => {
    const u = unit.toLowerCase()
    if (u.startsWith('kg')) return Math.round(val * 1000)
    if (u.startsWith('lb')) return Math.round(val * 453.6)
    if (u.startsWith('oz')) return Math.round(val * 28.35)
    return Math.round(val)
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const netMatch = line.match(
      /(?:net\s*(?:wt\.?|weight)|berat\s*bersih|netto)\s*[:-]?\s*(\d+(?:[.,]\d+)?)\s*(kg|grams?|gm|g|lbs?|oz)\b/i,
    )
    if (netMatch) {
      rawWeight = convertWeight(parseNum(netMatch[1]), netMatch[2])
      if (!matchedLines.includes(line)) matchedLines.push(line)
      break
    }
    if (/^(?:net\s*(?:wt\.?|weight)|berat\s*bersih|netto)\b/i.test(line) && i + 1 < lines.length) {
      const nextWt = lines[i + 1].match(/^(\d+(?:[.,]\d+)?)\s*(kg|grams?|gm|g|lbs?|oz)\b/i)
      if (nextWt) {
        rawWeight = convertWeight(parseNum(nextWt[1]), nextWt[2])
        const combined = `${line} ${lines[i + 1]}`
        if (!matchedLines.includes(combined)) matchedLines.push(combined)
        break
      }
    }
  }

  if (rawWeight === null) {
    for (const line of lines) {
      // Skip feeding guide rows (ranges like "1.0 - 3.0", "< 1.0", "> 5.0", or "/day")
      if (/[<>-]|\b(?:day|hari|feeding|guide|weight\s*\(kg\)|berat)\b/i.test(line)) continue
      const wtMatch = line.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|grams?|gm|g|lbs?|oz)\b/i)
      if (wtMatch) {
        const grams = convertWeight(parseNum(wtMatch[1]), wtMatch[2])
        if (grams >= 10 && grams <= 50000) {
          rawWeight = grams
          break
        }
      }
    }
  }

  // PHP-only price (explicitly ignore ₹, INR, Rs, $, €, £, THB)
  let price: number | null = null
  const phpMatch = joined.match(/(?:₱|\bPHP\b|\bPhp\b)\s*(\d[\d,]*(?:\.\d{1,2})?)/)
  if (phpMatch) {
    const parsedPrice = Number(phpMatch[1].replace(/,/g, ''))
    if (Number.isFinite(parsedPrice) && parsedPrice > 0) {
      price = parsedPrice
    }
  }

  const sanitized = sanitizeScannedNutrition({
    caloriesPer100g: rawCalories,
    protein: rawProtein,
    fat: rawFat,
    fiber: rawFiber,
    moisture: rawMoisture,
    packageWeight: rawWeight,
  })

  const foundMacroCount = [
    sanitized.protein,
    sanitized.fat,
    sanitized.fiber,
    sanitized.moisture,
  ].filter((v) => v !== null).length

  return {
    hasAnalysisHeader,
    crudeProteinPct: sanitized.protein,
    crudeFatPct: sanitized.fat,
    crudeFiberPct: sanitized.fiber,
    moisturePct: sanitized.moisture,
    caloriesPer100g: sanitized.caloriesPer100g,
    packageWeight: sanitized.packageWeight,
    price,
    foundMacroCount,
    matchedLines,
  }
}
