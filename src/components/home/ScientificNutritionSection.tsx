import { useState } from 'react'
import { Dog, Cat, Scale, Utensils, Users, ArrowRight, Droplets } from 'lucide-react'
import Button from '../ui/button'
import {
  calculateRER,
  getLifeStageMultiplier,
  calculateDailyCalories,
  calculateWaterGoal,
} from '../../utils/calories'
import type { Species, LifeStage } from '../../types'

const DOG_WEIGHT_PRESETS = [4, 8, 12, 22]
const CAT_WEIGHT_PRESETS = [2.5, 4, 5.5, 7]

export default function ScientificNutritionSection() {
  const [species, setSpecies] = useState<Species>('dog')
  const [weightKg, setWeightKg] = useState<number>(12)
  const [lifeStage, setLifeStage] = useState<LifeStage>('adult')
  const [neutered, setNeutered] = useState<boolean>(true)

  const handleSpeciesSwitch = (next: Species) => {
    setSpecies(next)
    if (next === 'cat') {
      setWeightKg(4)
      if (lifeStage === 'puppy') setLifeStage('kitten')
    } else {
      setWeightKg(12)
      if (lifeStage === 'kitten') setLifeStage('puppy')
    }
  }

  const rer = Math.round(calculateRER(weightKg))
  const multiplier = getLifeStageMultiplier(species, lifeStage, neutered)
  const dailyCalories = calculateDailyCalories(weightKg, species, lifeStage, neutered)
  const dailyWaterMl = calculateWaterGoal(weightKg)

  // Portion sizing using standard dry kibble density (355 kcal / 100g) split across 2 meals/day
  const totalDryGramsPerDay = Math.round((dailyCalories / 355) * 100)
  const perMealDryGrams = Math.round(totalDryGramsPerDay / 2)

  // Mixed wet + dry example (1 wet pouch ~80 kcal + remainder dry kibble)
  const wetPouchKcal = 80
  const remainingKcalAfterPouch = Math.max(40, dailyCalories - wetPouchKcal)
  const mixedDryGrams = Math.round((remainingKcalAfterPouch / 355) * 100)

  const presets = species === 'dog' ? DOG_WEIGHT_PRESETS : CAT_WEIGHT_PRESETS
  const youngStage: LifeStage = species === 'dog' ? 'puppy' : 'kitten'

  return (
    <section
      id="scientific-nutrition"
      className="reveal-on-scroll bg-card py-16 sm:py-20 lg:py-24 border-b border-border/60"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Stacked Editorial Section Header */}
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12]">
            Scientific Daily Nutrition.
          </h2>
          <p className="mt-2 font-display text-lg sm:text-xl font-bold text-brand-accent">
            Precision feeding. No more guesswork.
          </p>
          <p className="mt-3 max-w-[62ch] text-base leading-relaxed text-foreground/80 dark:text-slate-300">
            Every pet has different nutritional needs. Animeal calculates personalized daily calorie
            targets based on your pet&apos;s weight, life stage, and lifestyle, helping you make
            more informed feeding decisions.
          </p>
        </div>

        {/* Asymmetric Interactive Nutrition Bento */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Panel: Interactive Pet Parameters */}
          <div className="lg:col-span-5 rounded-3xl border border-border/80 bg-background/65 dark:bg-[#0f1f1f] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border/60 pb-3.5">
              <div>
                <h3 className="text-sm font-bold text-foreground dark:text-white">
                  Interactive RER Estimator
                </h3>
                <p className="text-xs text-muted-foreground">
                  Adjust parameters to preview live veterinary math
                </p>
              </div>
              <span className="rounded-full bg-brand-sage/12 px-2.5 py-0.5 text-[10px] font-bold text-brand-accent">
                Live Calculator
              </span>
            </div>

            {/* Species Toggle */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Species
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSpeciesSwitch('dog')}
                  aria-pressed={species === 'dog'}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                    species === 'dog'
                      ? 'border-brand-sage bg-brand-sage text-white shadow-2xs'
                      : 'border-border bg-card text-foreground/75 hover:border-brand-sage/40'
                  }`}
                >
                  <Dog className="size-4" />
                  <span>Dog</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpeciesSwitch('cat')}
                  aria-pressed={species === 'cat'}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                    species === 'cat'
                      ? 'border-brand-sage bg-brand-sage text-white shadow-2xs'
                      : 'border-border bg-card text-foreground/75 hover:border-brand-sage/40'
                  }`}
                >
                  <Cat className="size-4" />
                  <span>Cat</span>
                </button>
              </div>
            </div>

            {/* Weight Slider + Presets */}
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <label
                  htmlFor="homepage-weight-range"
                  className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Body Weight
                </label>
                <span className="font-mono text-base font-extrabold text-foreground dark:text-white tabular-nums">
                  {weightKg.toFixed(1)} kg
                </span>
              </div>
              <input
                id="homepage-weight-range"
                type="range"
                min={species === 'cat' ? 1 : 1.5}
                max={species === 'cat' ? 10 : 40}
                step={0.5}
                value={weightKg}
                onChange={(e) => setWeightKg(parseFloat(e.target.value))}
                className="w-full accent-[#44632f] cursor-pointer"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWeightKg(preset)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition cursor-pointer tabular-nums ${
                      weightKg === preset
                        ? 'border-brand-sage bg-brand-sage/15 text-brand-accent font-bold'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {preset} kg
                  </button>
                ))}
              </div>
            </div>

            {/* Life Stage */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Life Stage
              </span>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: youngStage, label: species === 'dog' ? 'Puppy' : 'Kitten' },
                  { id: 'adult' as LifeStage, label: 'Adult' },
                  { id: 'senior' as LifeStage, label: 'Senior' },
                ]).map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setLifeStage(stage.id)}
                    aria-pressed={lifeStage === stage.id}
                    className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                      lifeStage === stage.id
                        ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-1 ring-brand-sage/30'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {stage.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lifestyle / Neutered Status (for Adult stage) */}
            {lifeStage === 'adult' && (
              <div className="flex items-center justify-between rounded-2xl border border-border/75 bg-card px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-foreground dark:text-white">
                    Neutered / Kapon Metabolism
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Adjusts adult maintenance factor ({species === 'dog' ? '1.6x vs 1.8x' : '1.2x vs 1.4x'})
                  </p>
                </div>
                <div className="flex rounded-lg border border-border p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setNeutered(true)}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      neutered ? 'bg-brand-sage text-white' : 'text-muted-foreground'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setNeutered(false)}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      !neutered ? 'bg-brand-sage text-white' : 'text-muted-foreground'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Live Nutrition & Portion Readout */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl border border-brand-dark/15 bg-brand-dark p-6 sm:p-8 text-white shadow-lg">
            <div>
              {/* Formula Readout Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/12 pb-5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-cream/70">
                    Personalized Daily Energy Target
                  </span>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="font-display text-4xl sm:text-5xl font-extrabold text-white tabular-nums">
                      {dailyCalories}
                    </span>
                    <span className="text-base font-semibold text-brand-cream/80">kcal / day</span>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-2.5 text-right">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-cream/70">
                    Clinical Formula
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                    RER {rer} kcal × {multiplier}
                  </span>
                  <span className="block text-[10px] text-white/65">
                    70 × ({weightKg} kg)^0.75
                  </span>
                </div>
              </div>

              {/* Practical Portion-Size Calculations */}
              <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-brand-cream/80">
                    <Scale className="size-4 text-emerald-300" />
                    <span>Dry Kibble Only</span>
                  </div>
                  <p className="mt-2 font-mono text-xl font-extrabold text-white tabular-nums">
                    ~{perMealDryGrams}g <span className="text-xs font-normal text-white/70">/ meal</span>
                  </p>
                  <p className="mt-1 text-[11px] text-white/65">
                    {totalDryGramsPerDay}g total across 2 meals (@ 355 kcal/100g)
                  </p>
                </div>

                <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-brand-cream/80">
                    <Utensils className="size-4 text-amber-300" />
                    <span>Mixed Wet + Dry</span>
                  </div>
                  <p className="mt-2 font-mono text-xl font-extrabold text-white tabular-nums">
                    1 pouch + {mixedDryGrams}g
                  </p>
                  <p className="mt-1 text-[11px] text-white/65">
                    80g wet pouch topper plus measured dry kibble
                  </p>
                </div>

                <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-brand-cream/80">
                    <Droplets className="size-4 text-sky-300" />
                    <span>Daily Hydration</span>
                  </div>
                  <p className="mt-2 font-mono text-xl font-extrabold text-white tabular-nums">
                    {dailyWaterMl} ml <span className="text-xs font-normal text-white/70">/ day</span>
                  </p>
                  <p className="mt-1 text-[11px] text-white/65">
                    50 ml per kg baseline for tropical climate care
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Sync Note & CTA */}
            <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/12 pt-5">
              <div className="flex items-center gap-2.5 text-xs text-white/80">
                <Users className="size-4 shrink-0 text-emerald-300" />
                <span>
                  Every logged meal updates remaining daily calories and shared household history in
                  real time.
                </span>
              </div>

              <Button
                to="/meal-tracker"
                size="default"
                className="shrink-0 rounded-full bg-brand-cream text-brand-dark font-bold hover:bg-white"
              >
                <span>Save Target for My Pet</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
