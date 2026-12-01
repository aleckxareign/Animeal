import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Scale, CheckCircle2, Calculator } from 'lucide-react'
import Button from '../ui/button'
import { foods } from '../../data/foods'
import { calculateDailyCalories, pricePerCalorie } from '../../utils/calories'
import type { FoodItem } from '../../types'

type ShowcaseFilter =
  | 'all_dogs'
  | 'all_cats'
  | 'kibble'
  | 'wet_food'
  | 'high_protein'
  | 'budget_friendly'

const FILTER_CHIPS: { id: ShowcaseFilter; label: string }[] = [
  { id: 'all_dogs', label: 'All Dogs' },
  { id: 'all_cats', label: 'All Cats' },
  { id: 'kibble', label: 'Kibble' },
  { id: 'wet_food', label: 'Wet Food' },
  { id: 'high_protein', label: 'High Protein' },
  { id: 'budget_friendly', label: 'Budget Friendly' },
]

// Curated IDs featuring the 7 key local brands: Aozi, Special Dog, Royal Canin, Pedigree, Vitality, Whiskas, Special Cat
const SHOWCASE_FOOD_IDS = [
  'dog-aozi-org',
  'dog-special',
  'dog-rc-med',
  'dog-ped-adult',
  'dog-vit-value',
  'dog-ped-wet',
  'cat-aozi',
  'cat-special-adult',
  'cat-whisk-adult',
  'cat-rc-fit',
  'cat-whisk-wet',
]

const BRAND_PACKAGE_PALETTE: Record<
  string,
  { bagBg: string; bandBg: string; textTone: string; monogram: string }
> = {
  Aozi: {
    bagBg: 'bg-emerald-900 text-emerald-50',
    bandBg: 'bg-emerald-500/30',
    textTone: 'text-emerald-200',
    monogram: 'AOZI',
  },
  'Special Dog': {
    bagBg: 'bg-[#1e3a5f] text-sky-50',
    bandBg: 'bg-amber-400/35',
    textTone: 'text-amber-200',
    monogram: 'S·DOG',
  },
  'Special Cat': {
    bagBg: 'bg-[#1f474d] text-teal-50',
    bandBg: 'bg-teal-400/30',
    textTone: 'text-teal-200',
    monogram: 'S·CAT',
  },
  'Royal Canin': {
    bagBg: 'bg-[#7f1d1d] text-rose-50',
    bandBg: 'bg-white/20',
    textTone: 'text-rose-100',
    monogram: 'RC',
  },
  Pedigree: {
    bagBg: 'bg-[#92400e] text-amber-50',
    bandBg: 'bg-amber-300/30',
    textTone: 'text-amber-100',
    monogram: 'PED',
  },
  Vitality: {
    bagBg: 'bg-[#5c3a21] text-orange-50',
    bandBg: 'bg-orange-400/30',
    textTone: 'text-orange-200',
    monogram: 'VIT',
  },
  Whiskas: {
    bagBg: 'bg-[#581c87] text-purple-50',
    bandBg: 'bg-purple-300/25',
    textTone: 'text-purple-200',
    monogram: 'WHK',
  },
}

function getCostPer100Kcal(food: FoodItem): number {
  const perKcal = pricePerCalorie(food.price, food.packageSize, food.caloriesPer100g)
  return perKcal ? perKcal * 100 : 0
}

function formatPackageSize(grams: number): string {
  if (grams >= 1000) {
    const kg = grams / 1000
    return `${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg`
  }
  return `${grams} g`
}

function PackageThumbnail({ food }: { food: FoodItem }) {
  const palette = BRAND_PACKAGE_PALETTE[food.brand] || {
    bagBg: 'bg-brand-dark text-white',
    bandBg: 'bg-white/20',
    textTone: 'text-brand-cream',
    monogram: food.brand.slice(0, 4).toUpperCase(),
  }
  const isWet = food.category === 'wet'

  return (
    <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-2xl bg-background/80 dark:bg-white/[0.04] border border-border/70 p-1.5">
      <div
        className={`relative flex h-full w-full flex-col justify-between overflow-hidden ${
          isWet ? 'rounded-xl' : 'rounded-lg rounded-t-sm'
        } px-1.5 py-1.5 shadow-xs ${palette.bagBg}`}
      >
        {/* Top crimp / seal line */}
        <div className="h-[2px] w-full rounded-full bg-white/30" aria-hidden="true" />

        <div className="text-center">
          <span className="block font-mono text-[9px] font-extrabold tracking-tight leading-none">
            {palette.monogram}
          </span>
          <span className={`mt-0.5 block text-[7px] font-semibold uppercase ${palette.textTone}`}>
            {isWet ? 'Pouch' : 'Kibble'}
          </span>
        </div>

        <div className={`rounded px-1 py-0.5 text-center font-mono text-[8px] font-bold ${palette.bandBg}`}>
          {formatPackageSize(food.packageSize)}
        </div>
      </div>
    </div>
  )
}

const SHOWCASE_FOODS: FoodItem[] = SHOWCASE_FOOD_IDS.map((id) =>
  foods.find((f) => f.id === id)
).filter((f): f is FoodItem => Boolean(f))

function computeSavingsExample() {
  const dailyKcal = calculateDailyCalories(10, 'dog', 'adult', true)
  const monthlyKcal = dailyKcal * 30
  const valueBrand = foods.find((f) => f.id === 'dog-special')
  const premiumBrand = foods.find((f) => f.id === 'dog-rc-med')

  if (!valueBrand || !premiumBrand) return null

  const valueCostPerKcal =
    pricePerCalorie(valueBrand.price, valueBrand.packageSize, valueBrand.caloriesPer100g) || 0
  const premiumCostPerKcal =
    pricePerCalorie(premiumBrand.price, premiumBrand.packageSize, premiumBrand.caloriesPer100g) ||
    0

  const valueMonthlyPhp = Math.round(monthlyKcal * valueCostPerKcal)
  const premiumMonthlyPhp = Math.round(monthlyKcal * premiumCostPerKcal)
  const monthlySavingsPhp = Math.max(0, premiumMonthlyPhp - valueMonthlyPhp)

  return {
    dailyKcal,
    valueBrand,
    premiumBrand,
    valuePer100: (valueCostPerKcal * 100).toFixed(2),
    premiumPer100: (premiumCostPerKcal * 100).toFixed(2),
    valueMonthlyPhp,
    premiumMonthlyPhp,
    monthlySavingsPhp,
  }
}

const SAVINGS_EXAMPLE = computeSavingsExample()

export default function FoodLibraryShowcase() {
  const [activeFilter, setActiveFilter] = useState<ShowcaseFilter>('all_dogs')

  const filteredFoods = useMemo(() => {
    return SHOWCASE_FOODS
      .filter((food) => {
        const cost100 = getCostPer100Kcal(food)
        switch (activeFilter) {
          case 'all_dogs':
            return food.species.includes('dog')
          case 'all_cats':
            return food.species.includes('cat')
          case 'kibble':
            return food.category === 'dry'
          case 'wet_food':
            return food.category === 'wet'
          case 'high_protein':
            return food.category === 'dry' ? food.protein >= 26 : food.protein >= 10
          case 'budget_friendly':
            return cost100 > 0 && cost100 <= 4.5
          default:
            return true
        }
      })
      .slice(0, 6)
  }, [activeFilter])

  const savingsExample = SAVINGS_EXAMPLE

  return (
    <section
      id="food-library"
      className="reveal-on-scroll bg-background py-16 sm:py-20 lg:py-24 border-b border-border/60"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header + Filter Chips */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12]">
              Shop Smarter. Feed Better.
            </h2>
            <p className="mt-2 font-display text-lg sm:text-xl font-bold text-brand-accent">
              Compare local pet food brands with real nutritional data.
            </p>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-foreground/80 dark:text-slate-300">
              Look beyond the packaging price. Compare popular Philippine pet food brands using cost
              per 100 kcal, guaranteed nutritional values, and product suitability.
            </p>
          </div>

          <Button
            to="/food-library"
            variant="outline"
            size="default"
            className="self-start lg:self-auto rounded-full border-border/90 bg-card px-5 font-semibold"
          >
            <span>Browse Full Library</span>
            <ArrowRight className="size-4 text-brand-accent" />
          </Button>
        </div>

        {/* Interactive Filter Chips */}
        <div
          role="tablist"
          aria-label="Filter Philippine pet food brands"
          className="mt-7 flex items-center gap-2 overflow-x-auto pb-2"
        >
          {FILTER_CHIPS.map((chip) => {
            const isSelected = activeFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveFilter(chip.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-brand-dark text-white shadow-xs'
                    : 'border border-border/80 bg-card text-foreground/75 hover:border-brand-sage/45 hover:text-foreground dark:text-slate-200'
                }`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>

        {/* Product Comparison Grid */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFoods.map((food) => {
            const cost100 = getCostPer100Kcal(food)
            const isHighValue = cost100 > 0 && cost100 <= 4.2
            const stageLabel = food.lifeStageSuitability.join(' / ')

            return (
              <article
                key={food.id}
                className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-sage/50 hover:shadow-md"
              >
                <div>
                  {/* Top Row: Miniature Packaging + Title & Brand */}
                  <div className="flex items-start gap-3.5">
                    <PackageThumbnail food={food} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-accent">
                          {food.brand}
                        </span>
                        {isHighValue && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="size-2.5" />
                            Value Pick
                          </span>
                        )}
                      </div>

                      <h3 className="mt-0.5 line-clamp-2 text-sm sm:text-base font-bold text-foreground dark:text-white leading-snug">
                        {food.name}
                      </h3>

                      <p className="mt-1 text-xs text-muted-foreground capitalize">
                        {formatPackageSize(food.packageSize)} · ₱{food.price} · {stageLabel}
                      </p>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-border/60 pt-3.5">
                    <div className="rounded-xl bg-background/70 dark:bg-white/[0.04] px-3 py-2">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Cost / 100 kcal
                      </span>
                      <span className="font-mono text-base font-extrabold text-brand-accent tabular-nums">
                        ₱{cost100.toFixed(2)}
                      </span>
                    </div>

                    <div className="rounded-xl bg-background/70 dark:bg-white/[0.04] px-3 py-2">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Crude Protein
                      </span>
                      <span className="font-mono text-base font-extrabold text-foreground dark:text-white tabular-nums">
                        {food.protein}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Action */}
                <div className="mt-4 flex items-center justify-between pt-1 text-xs">
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {food.caloriesPer100g} kcal / 100g
                  </span>
                  <Link
                    to="/food-library"
                    className="inline-flex items-center gap-1.5 font-bold text-brand-accent group-hover:underline"
                  >
                    <Scale className="size-3.5" />
                    <span>Compare Product</span>
                  </Link>
                </div>
              </article>
            )
          })}
        </div>

        {/* Transparent, Mathematically Calculated Monthly Feeding Cost Comparison */}
        {savingsExample && (
          <div className="mt-8 rounded-3xl border border-brand-sage/30 bg-card p-5 sm:p-7 shadow-xs">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-accent">
                  <Calculator className="size-3.5" />
                  <span>Real 30-Day Feeding Cost Math (10 kg Neutered Adult Dog · {savingsExample.dailyKcal} kcal/day)</span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-foreground dark:text-white">
                  Comparing cost per 100 kcal reveals a{' '}
                  <span className="text-brand-accent">
                    ₱{savingsExample.monthlySavingsPhp.toLocaleString()}/month
                  </span>{' '}
                  difference.
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Calculated directly from verified retail prices and metabolizable energy:{' '}
                  <strong className="text-foreground dark:text-white">
                    {savingsExample.valueBrand.name}
                  </strong>{' '}
                  (₱{savingsExample.valueBrand.price} / 3 kg · ₱{savingsExample.valuePer100}/100 kcal)
                  costs ~₱{savingsExample.valueMonthlyPhp.toLocaleString()}/month vs.{' '}
                  <strong className="text-foreground dark:text-white">
                    {savingsExample.premiumBrand.name}
                  </strong>{' '}
                  (₱{savingsExample.premiumBrand.price} / 2 kg · ₱{savingsExample.premiumPer100}/100
                  kcal) at ~₱{savingsExample.premiumMonthlyPhp.toLocaleString()}/month.
                </p>
              </div>

              <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/35 p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    {savingsExample.valueBrand.brand} (24% Protein)
                  </span>
                  <p className="mt-1 font-mono text-xl font-extrabold text-emerald-900 dark:text-emerald-200 tabular-nums">
                    ₱{savingsExample.valueMonthlyPhp.toLocaleString()}
                    <span className="text-xs font-normal"> / mo</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                    ₱{savingsExample.valuePer100} per 100 kcal
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-background/70 p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {savingsExample.premiumBrand.brand} (25% Protein)
                  </span>
                  <p className="mt-1 font-mono text-xl font-extrabold text-foreground dark:text-white tabular-nums">
                    ₱{savingsExample.premiumMonthlyPhp.toLocaleString()}
                    <span className="text-xs font-normal text-muted-foreground"> / mo</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    ₱{savingsExample.premiumPer100} per 100 kcal
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
