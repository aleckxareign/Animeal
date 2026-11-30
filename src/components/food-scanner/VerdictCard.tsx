import {
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  Info,
  ShieldAlert,
  ThumbsUp,
  Activity,
  RotateCcw,
  Edit3,
  ScanLine,
} from 'lucide-react'
import type { Pet, FoodVerdict } from '../../types'
import type { ScannedFoodData } from './ScannerUpload'
import { getDefaultMoisturePct } from '../../utils/calories'

type VerdictCardProps = {
  data: ScannedFoodData
  activePet?: Pet | null
  onScanBackLabel?: () => void
  onEnterManually?: () => void
}

export type VerdictDetails = {
  verdict: FoodVerdict
  label: string
  sublabel: string
  badgeBg: string
  badgeText: string
  badgeBorder: string
  icon: typeof CheckCircle
  score: number // 100-scale score
  positives: string[]
  cautions: string[]
  speciesNotice: string
}

export function computeVerdict(
  data: ScannedFoodData,
  activePet?: Pet | null,
): VerdictDetails {
  const { species } = data
  const rawProtein = data.protein ?? data.crudeProteinPct ?? null
  const rawFat = data.fat ?? data.crudeFatPct ?? null
  const rawFiber = data.fiber ?? data.crudeFiberPct ?? null
  const rawMoisture = data.moisture ?? data.moisturePct ?? null

  const hasExplicitMoisture = rawMoisture !== null && rawMoisture > 0
  // Guard against wet pouches/cans misclassified as dry when Moisture is omitted or missed
  const looksLikeUnmarkedWet =
    !hasExplicitMoisture &&
    data.category === 'dry' &&
    rawProtein !== null &&
    rawProtein > 0 &&
    rawProtein <= 14 &&
    (rawFat === null || rawFat <= 8) &&
    (data.calories == null || data.calories <= 150)

  const moisturePct = hasExplicitMoisture
    ? rawMoisture
    : looksLikeUnmarkedWet
      ? 80
      : getDefaultMoisturePct(data.category)

  // Convert As-Fed percentages to Dry Matter Basis (DMB) before comparing against AAFCO standards
  const dryMatter = Math.max(1, 100 - moisturePct)
  const toDmb = (val: number) => Number(((val / dryMatter) * 100).toFixed(1))

  const p = rawProtein !== null ? toDmb(rawProtein) : null
  const f = rawFat !== null ? toDmb(rawFat) : null
  const fib = rawFiber !== null ? toDmb(rawFiber) : null
  const isHighMoisture = moisturePct >= 50
  const fmtPct = (dmb: number, asFed: number) =>
    isHighMoisture ? `${dmb}% DMB (${asFed}% as-fed)` : `${dmb}% DMB`

  const positives: string[] = []
  const cautions: string[] = []
  let verdict: FoodVerdict = 'good'
  let score = 88

  if (!hasExplicitMoisture) {
    if (looksLikeUnmarkedWet) {
      cautions.push(
        'Moisture % was not found on this scan. Low as-fed protein/fat resembles wet food (~80% moisture assumed for Dry Matter calculation) — please confirm Moisture % in Edit Details or retake with the full Guaranteed Analysis table visible.',
      )
    } else {
      cautions.push(
        `Moisture % was not printed on this label — Dry Matter Basis was estimated using typical ${data.category} food moisture (~${moisturePct}%). Edit Moisture if your package lists it.`,
      )
    }
  }

  if (species === 'dog') {
    // Dog standards (AAFCO Dry Matter Basis: Min 18% adult, 22.5% growth)
    if (p === null || rawProtein === null) {
      cautions.push('Crude Protein not listed on label — verify manually before feeding.')
      if (verdict === 'good') verdict = 'okay'
      score -= 10
    } else if (p >= 25) {
      positives.push(
        `High Crude Protein (${fmtPct(p, rawProtein)}): Well above the 18% DMB adult minimum, excellent for lean muscle and active energy.`,
      )
      score += 5
    } else if (p >= 20) {
      positives.push(
        `Balanced Protein (${fmtPct(p, rawProtein)}): Meets standard AAFCO adult maintenance guidelines (>18% DMB).`,
      )
    } else if (p >= 18) {
      cautions.push(
        `Borderline Protein (${fmtPct(p, rawProtein)}): Barely satisfies the minimum 18% DMB adult requirement; may be insufficient for active or growing dogs.`,
      )
      score -= 15
      if (verdict === 'good') verdict = 'okay'
    } else {
      cautions.push(
        `Low Protein Warning (${fmtPct(p, rawProtein)}): Falls below the 18% DMB standard for dogs. Can cause muscle loss or nutritional deficiency over time.`,
      )
      score -= 35
      verdict = 'review'
    }

    // Dog Fat (AAFCO DMB: Min 5.5% adult, 8.5% growth)
    if (f === null || rawFat === null) {
      cautions.push('Crude Fat not listed on label — verify manually.')
    } else if (f >= 10 && f <= 20) {
      positives.push(
        `Optimal Fat Ratio (${fmtPct(f, rawFat)}): Provides healthy essential fatty acids (Omega 3 & 6) without excessive calorie overload.`,
      )
    } else if (f > 24) {
      cautions.push(
        `High Fat Content (${fmtPct(f, rawFat)}): Keep portions controlled to prevent unwanted weight gain or digestive sensitivity.`,
      )
      score -= 10
      if (verdict === 'good') verdict = 'okay'
    } else if (f < 8) {
      cautions.push(
        `Low Fat Ratio (${fmtPct(f, rawFat)}): Palatability might be reduced and dog may require supplementary fatty acids for skin and coat vitality.`,
      )
      score -= 10
      if (verdict === 'good') verdict = 'okay'
    }

    // Dog Fiber (Standard ~2-5% DMB; high-moisture wet cans/pouches commonly declare <=1.5% as-fed max cap)
    if (fib !== null && rawFiber !== null) {
      if (isHighMoisture && rawFiber <= 1.5) {
        positives.push(
          `Healthy Digestible Fiber (${fmtPct(fib, rawFiber)}): Standard guaranteed fiber cap (≤1.5% as-fed) for high-moisture wet food.`,
        )
      } else if (fib <= 5) {
        positives.push(
          `Healthy Digestible Fiber (${fmtPct(fib, rawFiber)}): Optimal fiber level ensures firm stools and smooth gastrointestinal transit.`,
        )
      } else if (fib <= 7) {
        cautions.push(
          `Moderate Fiber (${fmtPct(fib, rawFiber)}): Slightly elevated; monitor stool consistency during diet transition.`,
        )
        score -= 5
        if (verdict === 'good') verdict = 'okay'
      } else {
        cautions.push(
          `Elevated Fiber Warning (${fmtPct(fib, rawFiber)}): High crude fiber (>7% DMB) often indicates plant fillers or grain byproducts which reduce nutrient density.`,
        )
        score -= 25
        verdict = 'review'
      }
    }
  } else {
    // Cat standards (Obligate Carnivore: AAFCO DMB Min 26% adult, 30% kitten)
    if (p === null || rawProtein === null) {
      cautions.push('Crude Protein not listed on label — verify manually before feeding.')
      if (verdict === 'good') verdict = 'okay'
      score -= 10
    } else if (p >= 32) {
      positives.push(
        `Excellent Carnivore Protein (${fmtPct(p, rawProtein)}): Generous animal-derived protein fitting obligate feline carnivorous physiology.`,
      )
      score += 8
    } else if (p >= 28) {
      positives.push(
        `Adequate Protein (${fmtPct(p, rawProtein)}): Meets the daily feline baseline (>26% dry matter minimum).`,
      )
    } else if (p >= 26) {
      cautions.push(
        `Sub-optimal Feline Protein (${fmtPct(p, rawProtein)}): Meets minimum 26% DMB, though >28% DMB is ideal for prime feline metabolic health.`,
      )
      score -= 15
      if (verdict === 'good') verdict = 'okay'
    } else {
      cautions.push(
        `Deficient Feline Protein (${fmtPct(p, rawProtein)}): Falls below required obligate carnivore maintenance (min 26% DMB). Unsuitable as sole feline diet.`,
      )
      score -= 40
      verdict = 'review'
    }

    // Cat Fat (AAFCO DMB: Min 9% adult)
    if (f === null || rawFat === null) {
      cautions.push('Crude Fat not listed on label — verify manually.')
    } else if (f >= 10 && f <= 22) {
      positives.push(
        `Healthy Feline Lipids (${fmtPct(f, rawFat)}): Essential for fat-soluble vitamins and taurine assimilation.`,
      )
    } else if (f > 26) {
      cautions.push(
        `Rich Fat Density (${fmtPct(f, rawFat)}): High calorie density; track portions carefully if indoor or neutered.`,
      )
      score -= 8
      if (verdict === 'good') verdict = 'okay'
    } else if (f < 9) {
      cautions.push(
        `Low Lipids (${fmtPct(f, rawFat)}): Cats require at least 9% DMB dietary fats to maintain kidney and coat health.`,
      )
      score -= 15
      if (verdict === 'good') verdict = 'okay'
    }

    // Cat Fiber (DMB; high-moisture wet pouches commonly print <=1.5% as-fed max cap)
    if (fib !== null && rawFiber !== null) {
      if (isHighMoisture && rawFiber <= 1.5) {
        positives.push(
          `Low Fiber Ratio (${fmtPct(fib, rawFiber)}): Standard guaranteed fiber cap (≤1.5% as-fed) for high-moisture wet cat food.`,
        )
      } else if (fib <= 4.5) {
        positives.push(
          `Low Fiber Ratio (${fmtPct(fib, rawFiber)}): Felines possess a short colon; low fiber maximizes nutrient bioavailability.`,
        )
      } else if (fib <= 6.5) {
        cautions.push(
          `Moderate Fiber (${fmtPct(fib, rawFiber)}): Helps reduce hairballs, though higher than wild feline diet.`,
        )
      } else {
        cautions.push(
          `Excessive Fiber for Cats (${fmtPct(fib, rawFiber)}): Feline biology struggles with fiber >6.5% DMB, risking loose stool and poor absorption.`,
        )
        score -= 25
        verdict = 'review'
      }
    }
  }

  // 1. Species toxicity check
  const targetSpecies = activePet?.species || species
  const toxicDog = ['chocolate', 'cacao', 'cocoa', 'xylitol', 'grape', 'raisin', 'onion', 'garlic', 'macadamia', 'avocado', 'caffeine', 'alcohol']
  const toxicCat = [...toxicDog, 'lily', 'lilies', 'raw fish']
  const toxicList = targetSpecies === 'cat' ? toxicCat : toxicDog

  const allText = [
    data.productName || '',
    data.product || '',
    data.brand || '',
    ...(data.ingredients || []),
    data.sampleLabel || '',
  ].join(' ').toLowerCase()

  const detectedToxic = toxicList.find((toxic) => allText.includes(toxic))
  if (detectedToxic) {
    cautions.unshift(
      `🚨 Toxic Ingredient Warning: Detected "${detectedToxic}", which is dangerous for ${targetSpecies}s! Do NOT feed this to your pet.`,
    )
    verdict = 'review'
    score = Math.min(score, 20)
  }

  // 2. AI Scanner Vision notes
  if (data.suitability === 'unsafe') {
    cautions.unshift(`AI Safety Alert: ${data.suitabilityNote || 'Potentially unsafe or toxic ingredients detected.'}`)
    verdict = 'review'
    score = Math.min(score, 20)
  } else if (data.suitability === 'caution') {
    cautions.push(`AI Formulation Note: ${data.suitabilityNote || 'Use caution or control portion sizes.'}`)
    if (verdict === 'good') verdict = 'okay'
    score -= 10
  } else if (data.suitability === 'safe' && data.suitabilityNote) {
    positives.push(`AI Analysis: ${data.suitabilityNote}`)
  }

  // 3. Active pet profile customization & dietary preferences
  let speciesNotice = `Evaluated against standard adult ${species} nutritional requirements.`
  if (activePet) {
    if (activePet.species !== species) {
      cautions.unshift(
        `Pet Species Mismatch: Scanned formula is formulated for a ${species}, but your active pet ${activePet.name} is a ${activePet.species}!`,
      )
      verdict = 'review'
      score -= 30
      speciesNotice = `Warning: Designed for a ${species}, but ${activePet.name} is a ${activePet.species}.`
    } else {
      speciesNotice = `Nutritional assessment customized for ${activePet.name} (${activePet.breed || activePet.species}, ${activePet.lifeStage}).`
      if (activePet.lifeStage === 'puppy' || activePet.lifeStage === 'kitten') {
        if (p !== null && p < (species === 'dog' ? 24 : 30)) {
          cautions.push(
            `Growth Stage Caution: ${activePet.name} is in a growing stage (${activePet.lifeStage}) requiring higher protein than adult formulas.`,
          )
          if (verdict === 'good') verdict = 'okay'
          score -= 15
        }
      }
    }

    // Dietary preference checks
    if (activePet.dietaryPreference && activePet.dietaryPreference !== 'any') {
      const pref = activePet.dietaryPreference
      const cat = data.category
      if (pref === 'wet_only' && cat === 'dry') {
        cautions.push(
          `Diet Preference Note: ${activePet.name} prefers wet food only, but this is a dry food product.`,
        )
        if (verdict === 'good') verdict = 'okay'
        score -= 10
      } else if (pref === 'dry_only' && cat === 'wet') {
        cautions.push(
          `Diet Preference Note: ${activePet.name} prefers dry food only, but this is a wet food product.`,
        )
        if (verdict === 'good') verdict = 'okay'
        score -= 10
      } else if (pref === 'picky') {
        cautions.push(
          `Picky Eater Note: ${activePet.name} is a picky eater. We recommend introducing this in small mixed portions first.`,
        )
      } else if (pref === 'home_cooked') {
        positives.push(
          `Diet Context: Can be used to complement or rotate with ${activePet.name}'s home-cooked meals.`,
        )
      }
    }

    // Preferred foods match
    if (activePet.preferredFoods && activePet.preferredFoods.length > 0) {
      for (const prefFood of activePet.preferredFoods) {
        if (allText.includes(prefFood.toLowerCase().trim())) {
          positives.push(
            `Favorite Food Match: Contains "${prefFood}", which is one of ${activePet.name}'s favorite foods!`,
          )
          score += 5
        }
      }
    }

    // Avoided foods check
    if (activePet.avoidedFoods && activePet.avoidedFoods.length > 0) {
      for (const avoided of activePet.avoidedFoods) {
        if (allText.includes(avoided.toLowerCase().trim())) {
          cautions.unshift(
            `Avoided Ingredient Warning: Contains "${avoided}", which is in ${activePet.name}'s avoided foods list!`,
          )
          if (verdict === 'good') verdict = 'okay'
          score -= 20
        }
      }
    }
  } else {
    cautions.push(
      'General Safety Assessment: Register your pet profile to enable personalized life-stage, calorie, and food preference checks.',
    )
  }

  score = Math.max(15, Math.min(98, score))

  if (verdict === 'good') {
    return {
      verdict: 'good',
      label: 'Good Choice',
      sublabel: `Balanced & nutrient-dense for adult ${species}s`,
      badgeBg: 'bg-emerald-500',
      badgeText: 'text-white',
      badgeBorder: 'border-emerald-600',
      icon: CheckCircle,
      score,
      positives,
      cautions,
      speciesNotice,
    }
  }

  if (verdict === 'okay') {
    return {
      verdict: 'okay',
      label: 'Okay / Moderate',
      sublabel: `Meets minimum standards with average nutrient density`,
      badgeBg: 'bg-amber-500',
      badgeText: 'text-white',
      badgeBorder: 'border-amber-600',
      icon: AlertTriangle,
      score,
      positives,
      cautions,
      speciesNotice,
    }
  }

  return {
    verdict: 'review',
    label: 'Review Needed',
    sublabel: `Nutrient ratios fall below standard guidelines or contain dietary watchouts`,
    badgeBg: 'bg-rose-600',
    badgeText: 'text-white',
    badgeBorder: 'border-rose-700',
    icon: AlertCircle,
    score,
    positives,
    cautions,
    speciesNotice,
  }
}

export default function VerdictCard({
  data,
  activePet,
  onScanBackLabel,
  onEnterManually,
}: VerdictCardProps) {
  if (data.isFoodItem === false || data.labelRejectionReason === 'not_food') {
    return null
  }

  const isLabelUnreadable =
    data.hasReadableNutritionLabel === false ||
    data.detectedCategory === 'front_of_pack_no_label' ||
    (data.hasGuaranteedAnalysis === false && data.detectedCategory !== 'whole_or_human_food')

  if (isLabelUnreadable) {
    const brandLabel =
      data.brand && data.brand !== 'N/A' && data.brand !== 'Detected Brand'
        ? data.brand.trim()
        : ''
    const productLabel = (data.productName || data.product || 'this pet food').trim()
    const identifiedProduct =
      brandLabel && !productLabel.toLowerCase().startsWith(brandLabel.toLowerCase())
        ? `${brandLabel} ${productLabel}`
        : productLabel

    const reason =
      data.labelRejectionReason ||
      (data.detectedCategory === 'front_of_pack_no_label' ? 'front_of_pack' : 'blurry_or_glare')

    const reasonCopy = {
      front_of_pack: {
        badge: 'Back Label Required',
        title: 'Front Packaging Detected — Nutrition Label Needed',
        body: (
          <>
            Front of packaging detected for <strong className="text-foreground">{identifiedProduct}</strong> — please flip the bag or pouch over and capture or upload the Guaranteed Analysis table on the back.
          </>
        ),
      },
      blurry_or_glare: {
        badge: 'Blurry or Glare Detected',
        title: 'Nutrition Label Unclear — Clearer Photo Needed',
        body: (
          <>
            Text is too blurry or glared to read the Guaranteed Analysis numbers accurately. Flatten the label under bright, indirect light and retake or upload a clearer close-up of the nutrition label.
          </>
        ),
      },
      cropped_label: {
        badge: 'Cropped Label Detected',
        title: 'Nutrition Table Cut Off — Full Label Needed',
        body: (
          <>
            Part of the Guaranteed Analysis table is cropped out of frame. Step back slightly so the full nutrition table (Protein, Fat, Fiber, and Moisture) is clearly visible, then retake or upload again.
          </>
        ),
      },
      not_food: {
        badge: 'Not a Pet Food Label',
        title: 'Not a Food Item Detected',
        body: (
          <>
            This photo does not appear to show pet food packaging or a nutrition label. Please capture or upload a clear photo of the Guaranteed Analysis table on your pet food packaging.
          </>
        ),
      },
    }[reason]

    return (
      <div className="rounded-2xl border-2 border-amber-300/80 dark:border-amber-400/30 bg-gradient-to-br from-amber-50/90 via-card to-teal-50/70 dark:from-amber-500/10 dark:via-card dark:to-teal-500/10 p-6 sm:p-7 shadow-sm space-y-5">
        <div className="flex items-start gap-4">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/30">
            <ScanLine className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600/10 dark:bg-teal-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
              {reasonCopy.badge}
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-foreground">
              {reasonCopy.title}
            </h2>
            <p className="text-sm text-foreground/80 leading-relaxed">
              {reasonCopy.body}
            </p>
          </div>
        </div>

        {(data.packageWeight || data.category || data.species) && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-foreground/10 bg-card/80 px-4 py-2.5 text-xs text-foreground/75">
            <span className="font-semibold text-foreground">Detected packaging info:</span>
            <span className="rounded-md bg-teal-600/10 px-2 py-0.5 font-semibold text-teal-800 dark:text-teal-300 capitalize">
              {data.species === 'cat' ? '🐱 Cat' : '🐶 Dog'}
            </span>
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-900 dark:text-amber-300 capitalize">
              {data.category} food
            </span>
            {data.packageWeight && (
              <span className="rounded-md bg-foreground/5 px-2 py-0.5 font-semibold text-foreground">
                {data.packageWeight}g net wt.
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {onScanBackLabel && (
            <button
              type="button"
              onClick={onScanBackLabel}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retake / Upload Back Label</span>
            </button>
          )}
          {onEnterManually && (
            <button
              type="button"
              onClick={onEnterManually}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 dark:border-amber-400/40 bg-card hover:bg-amber-50 dark:hover:bg-amber-500/10 px-5 py-2.5 text-xs sm:text-sm font-bold text-foreground shadow-2xs transition active:scale-[0.98] cursor-pointer"
            >
              <Edit3 className="h-4 w-4 text-amber-700 dark:text-amber-300" />
              <span>Enter Nutrition Manually</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  const details = computeVerdict(data, activePet)
  const IconComponent = details.icon

  // As-fed macronutrient bar with normalized Carbs/Ash and overflow protection
  const proteinVal = data.protein ?? data.crudeProteinPct ?? 0
  const fatVal = data.fat ?? data.crudeFatPct ?? 0
  const fiberVal = data.fiber ?? data.crudeFiberPct ?? 0
  const rawMoistureVal = data.moisture ?? data.moisturePct ?? null
  const hasExplicitMoisture = rawMoistureVal !== null && rawMoistureVal > 0
  const looksLikeUnmarkedWet =
    !hasExplicitMoisture &&
    data.category === 'dry' &&
    proteinVal > 0 &&
    proteinVal <= 14 &&
    fatVal <= 8 &&
    (data.calories == null || data.calories <= 150)
  const moistureVal = hasExplicitMoisture
    ? rawMoistureVal
    : looksLikeUnmarkedWet
      ? 80
      : getDefaultMoisturePct(data.category)

  const macroSum = proteinVal + fatVal + fiberVal + moistureVal
  const barScale = macroSum > 100 ? 100 / macroSum : 1
  const carbsAndAsh = Math.max(0, Math.round(100 - macroSum)) || 0

  return (
    <div className="rounded-2xl border border-foreground/10 bg-card p-5 sm:p-6 shadow-sm space-y-6">
      {/* Top Verdict Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-foreground/10 pb-5">
        <div className="flex items-center gap-3.5">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-sm text-white ${details.badgeBg}`}
          >
            <IconComponent className="h-8 w-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-black uppercase tracking-wider ${
                  details.verdict === 'good'
                    ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : details.verdict === 'okay'
                      ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : 'bg-rose-100 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300'
                }`}
              >
                Suitability Verdict
              </span>
              <span className="text-xs text-foreground/50">
                Score: <strong className="text-foreground">{details.score}/100</strong>
              </span>
            </div>
            <h2 className="font-display text-2xl font-extrabold text-foreground">
              {details.label}
            </h2>
            <p className="text-xs text-foreground/70 sm:text-sm">
              {details.sublabel}
            </p>
          </div>
        </div>

        {activePet && (
          <div className="flex items-center gap-2 rounded-xl bg-background/60 border border-foreground/10 px-3 py-2 self-start sm:self-auto">
            <span className="text-xl">{activePet.avatarEmoji || '🐾'}</span>
            <div className="text-xs">
              <p className="font-bold text-foreground">{activePet.name}</p>
              <p className="text-foreground/60 capitalize">
                {activePet.species} • {activePet.lifeStage}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Species & Context Notice */}
      <div className="flex items-center gap-2 rounded-xl bg-brand-dark/5 px-3.5 py-2 text-xs font-medium text-foreground/80">
        <Activity className="h-4 w-4 text-brand-accent shrink-0" />
        <span>{details.speciesNotice}</span>
      </div>

      {/* Macronutrient Distribution Bar */}
      <div className="space-y-2 rounded-xl border border-foreground/10 bg-background/20 p-4">
        <div className="flex justify-between items-center text-xs font-bold text-foreground">
          <span>Macronutrient Breakdown (As Fed)</span>
          <span className="text-foreground/50 font-normal">Approximate profile</span>
        </div>

        {/* Stacked Percentage Bar */}
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-brand-dark/10">
          <div
            style={{ width: `${proteinVal * barScale}%` }}
            className="bg-brand-sage transition-all"
            title={`Protein: ${proteinVal}%`}
          />
          <div
            style={{ width: `${fatVal * barScale}%` }}
            className="bg-amber-500 transition-all"
            title={`Fat: ${fatVal}%`}
          />
          <div
            style={{ width: `${fiberVal * barScale}%` }}
            className="bg-amber-700 transition-all"
            title={`Fiber: ${fiberVal}%`}
          />
          <div
            style={{ width: `${moistureVal * barScale}%` }}
            className="bg-sky-400 transition-all"
            title={`Moisture: ${moistureVal}%`}
          />
          <div
            style={{ width: `${carbsAndAsh * barScale}%` }}
            className="bg-slate-300 transition-all"
            title={`Est. Carbs/Ash: ${carbsAndAsh}%`}
          />
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] text-foreground/70">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-sage" />
            <span>Protein ({proteinVal}%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span>Fat ({fatVal}%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-700" />
            <span>Fiber ({fiberVal}%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            <span>
              {hasExplicitMoisture ? `Moisture (${moistureVal}%)` : `Moisture (~${moistureVal}% est.)`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span>Carbs/Ash (~{carbsAndAsh}%)</span>
          </div>
        </div>
      </div>

      {/* Detailed Nutritional Explanation */}
      <div className="space-y-4">
        {/* Positive Points */}
        {details.positives.length > 0 && (
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              <ThumbsUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
              <span>Nutritional Highlights</span>
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-foreground/80">
              {details.positives.map((point, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/15 border border-emerald-200/60 dark:border-emerald-400/30 p-3"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                    ✓
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Caution Points */}
        {details.cautions.length > 0 && (
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
              <span>Watchouts & Dietary Considerations</span>
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-foreground/80">
              {details.cautions.map((point, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-400/30 p-3"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white">
                    !
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Veterinary Disclaimer */}
      <div className="rounded-xl border border-foreground/15 bg-background/60 p-3.5 text-xs text-foreground/70">
        <div className="flex items-start gap-2.5">
          <Info className="h-4 w-4 text-foreground/60 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-foreground">Nutritional Disclaimer:</strong>{' '}
            This automated verdict is based on standard guaranteed analysis and general AAFCO pet nutrition guidelines. It is not veterinary advice. Always consult your licensed veterinarian for pets with allergies, medical conditions, or specialized therapeutic diets.
          </p>
        </div>
      </div>
    </div>
  )
}
