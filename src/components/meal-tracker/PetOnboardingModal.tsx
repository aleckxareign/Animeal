import { useState } from 'react'
import { X, Sparkles, Dog, Cat, Check, Heart, ChevronRight, ChevronLeft, Plus } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useToast } from '../../context/ToastContext'
import { getBreeds } from '../../data/breeds'
import { getDefaultSampleAvatar, getSampleAvatars } from '../../data/pet-avatars'
import { suggestLifeStage, calculateDailyCalories, calculateWaterGoal } from '../../utils/calories'
import PetAvatarPicker from './PetAvatarPicker'
import PetAvatar from './PetAvatar'
import type { Species, LifeStage, DietaryPreference } from '../../types'

type PetOnboardingModalProps = {
  isOpen: boolean
  onClose?: () => void
  isInitial?: boolean
}

const SEX_OPTIONS: { value: 'male' | 'female'; label: string }[] = [
  { value: 'male', label: '♂ Male' },
  { value: 'female', label: '♀ Female' },
]

function mergePreferredFoods(customList: string[], textInput: string): string[] {
  const seen = new Set<string>()
  const merged: string[] = []
  const rawItems = [
    ...customList,
    ...textInput.split(',').map((s) => s.trim()),
  ]
  for (const item of rawItems) {
    if (!item) continue
    const key = item.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(item)
    }
  }
  return merged
}

export default function PetOnboardingModal({
  isOpen,
  onClose,
  isInitial = false,
}: PetOnboardingModalProps) {
  const { addPet } = useApp()
  const { addToast } = useToast()

  const defaultDogAvatar = getDefaultSampleAvatar('dog')

  const [step, setStep] = useState<number>(1)
  const [name, setName] = useState('')
  const [species, setSpecies] = useState<Species>('dog')
  const [breed, setBreed] = useState('')
  const [ageValue, setAgeValue] = useState<string>('1')
  const [ageUnit, setAgeUnit] = useState<'years' | 'months'>('years')
  const [weight, setWeight] = useState<string>('5')
  const [neutered, setNeutered] = useState<boolean>(true)
  const [sex, setSex] = useState<'male' | 'female'>('male')
  const [avatarEmoji, setAvatarEmoji] = useState(defaultDogAvatar.emoji)
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(defaultDogAvatar.url)
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>('any')
  const [customDietFoods, setCustomDietFoods] = useState<string[]>([])
  const [isAddingDietFood, setIsAddingDietFood] = useState(false)
  const [newDietFoodInput, setNewDietFoodInput] = useState('')
  const [preferredFoodsText, setPreferredFoodsText] = useState('')
  const [avoidedFoodsText, setAvoidedFoodsText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen) return null

  const parsedAge = parseFloat(ageValue) || 1
  const ageInMonths = ageUnit === 'years' ? parsedAge * 12 : parsedAge
  const lifeStage: LifeStage = suggestLifeStage(species, ageInMonths)
  const parsedWeight = parseFloat(weight) || 1
  const effectiveNeutered = sex === 'male' ? neutered : false
  const estimatedCalories = calculateDailyCalories(parsedWeight, species, lifeStage, effectiveNeutered)
  const estimatedWater = calculateWaterGoal(parsedWeight)
  const breeds = getBreeds(species)
  const quickBreeds =
    species === 'dog'
      ? ['Aspin (Asong Pinoy)', 'Shih Tzu', 'Golden Retriever', 'Poodle']
      : ['Puspin (Pusang Pinoy)', 'Persian', 'British Shorthair', 'Siamese']

  const handleAddCustomDietFood = () => {
    const trimmed = newDietFoodInput.trim()
    if (!trimmed) {
      setIsAddingDietFood(false)
      return
    }
    const itemsToAdd = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    setCustomDietFoods((prev) => {
      const existing = new Set(prev.map((item) => item.toLowerCase()))
      const next = [...prev]
      for (const item of itemsToAdd) {
        if (!existing.has(item.toLowerCase())) {
          existing.add(item.toLowerCase())
          next.push(item)
        }
      }
      return next
    })
    setNewDietFoodInput('')
    setIsAddingDietFood(false)
  }

  const handleRemoveCustomDietFood = (foodToRemove: string) => {
    setCustomDietFoods((prev) => prev.filter((item) => item !== foodToRemove))
  }

  const handleSpeciesChange = (newSpecies: Species) => {
    const prevSamples = getSampleAvatars(species)
    const isUsingSample = !avatarUrl || prevSamples.some((s) => s.url === avatarUrl)
    setSpecies(newSpecies)
    setBreed('')
    if (isUsingSample) {
      const nextDefault = getDefaultSampleAvatar(newSpecies)
      setAvatarUrl(nextDefault.url)
      setAvatarEmoji(nextDefault.emoji)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (step < 3) {
      setStep((current) => current + 1)
      return
    }
    if (!name.trim() || isSubmitting) return
    setIsSubmitting(true)

    const finalAge = ageUnit === 'years' ? parsedAge : Number((parsedAge / 12).toFixed(1))
    const mergedPreferredFoods = mergePreferredFoods(customDietFoods, preferredFoodsText)

    addPet({
      name: name.trim(),
      species,
      breed: breed.trim() || (species === 'dog' ? 'Aspin (Asong Pinoy)' : 'Puspin (Pusang Pinoy)'),
      weight: Math.max(0.1, parsedWeight),
      age: Math.max(0.1, finalAge),
      neutered: effectiveNeutered,
      sex,
      lifeStage,
      avatarEmoji,
      avatarUrl,
      dietaryPreference,
      ...(mergedPreferredFoods.length > 0 ? { preferredFoods: mergedPreferredFoods } : {}),
      ...(avoidedFoodsText.trim()
        ? { avoidedFoods: avoidedFoodsText.split(',').map((s) => s.trim()).filter(Boolean) }
        : {}),
    })

    addToast(`Welcome ${name.trim()} to Animeal! 🐾`, 'success')
    if (onClose) onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Register your pet"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs animate-fade-in"
    >
      <div className="relative flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-foreground/10 bg-card shadow-2xl">
        {/* Sticky Header Banner */}
        <div className="shrink-0 relative bg-gradient-to-r from-brand-dark via-brand-sage to-brand-dark px-6 py-5 text-white">
          {!isInitial && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="absolute right-4 top-4 rounded-full bg-white/15 p-1.5 text-white/85 hover:bg-white/25 hover:text-white transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}

          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-cream/85">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isInitial ? 'Get Started' : 'Add New Pet'}</span>
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            {isInitial ? 'Welcome! Tell us about your pet' : 'Add another furry friend'}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-brand-cream/90">
            We will calculate customized daily calorie and hydration targets.
          </p>

          {/* Stepper Bar */}
          <div className="mt-3.5 flex items-center gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  s === step
                    ? 'w-8 bg-white'
                    : s < step
                      ? 'w-4 bg-white/65'
                      : 'w-4 bg-white/25'
                }`}
              />
            ))}
            <span className="ml-2 text-xs font-semibold text-white/90">
              Step {step} of 3
            </span>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form id="pet-onboarding-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* STEP 1: Name, Species & Avatar / Photo */}
          {step === 1 && (
            <div className="space-y-5 animate-slide-up">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                  Pet&apos;s Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Browny, Luna, Milo"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-foreground/20 bg-background/40 px-4 py-3 text-base font-medium text-foreground placeholder:text-foreground/40 focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                  Species
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleSpeciesChange('dog')}
                    className={`flex items-center justify-center gap-2.5 rounded-xl border p-3.5 text-sm sm:text-base font-semibold transition cursor-pointer ${
                      species === 'dog'
                        ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-2 ring-brand-sage/30'
                        : 'border-foreground/15 bg-card text-foreground/70 hover:border-foreground/30'
                    }`}
                  >
                    <Dog className="h-5 w-5" />
                    <span>Dog (Aso)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSpeciesChange('cat')}
                    className={`flex items-center justify-center gap-2.5 rounded-xl border p-3.5 text-sm sm:text-base font-semibold transition cursor-pointer ${
                      species === 'cat'
                        ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-2 ring-brand-sage/30'
                        : 'border-foreground/15 bg-card text-foreground/70 hover:border-foreground/30'
                    }`}
                  >
                    <Cat className="h-5 w-5" />
                    <span>Cat (Pusa)</span>
                  </button>
                </div>
              </div>

              <PetAvatarPicker
                species={species}
                petName={name}
                avatarUrl={avatarUrl}
                avatarEmoji={avatarEmoji}
                onChange={({ avatarUrl: nextUrl, avatarEmoji: nextEmoji }) => {
                  setAvatarUrl(nextUrl)
                  setAvatarEmoji(nextEmoji)
                }}
              />
            </div>
          )}

          {/* STEP 2: Breed, Age & Weight */}
          {step === 2 && (
            <div className="space-y-5 animate-slide-up">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                  Breed
                </label>
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {quickBreeds.map((qb) => (
                    <button
                      key={qb}
                      type="button"
                      onClick={() => setBreed(qb)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                        breed === qb
                          ? 'border-brand-sage bg-brand-sage/15 text-brand-accent'
                          : 'border-foreground/15 bg-background/40 text-foreground/75 hover:border-foreground/30'
                      }`}
                    >
                      {qb}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Breed"
                  value={breed}
                  onChange={(event) => setBreed(event.target.value)}
                  className="w-full rounded-xl border border-foreground/20 bg-background/40 px-4 py-3 text-sm font-medium text-foreground focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20"
                >
                  <option value="">Select a breed</option>
                  {breed && !breeds.includes(breed) && <option value={breed}>{breed}</option>}
                  {breeds.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-foreground/60">
                  Choose a popular Filipino breed above or pick from the full list.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                    Age
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      required
                      value={ageValue}
                      onChange={(e) => setAgeValue(e.target.value)}
                      className="w-full rounded-xl border border-foreground/20 bg-background/40 px-3.5 py-3 text-base font-semibold text-foreground focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20"
                    />
                    <select
                      aria-label="Age unit"
                      value={ageUnit}
                      onChange={(e) => setAgeUnit(e.target.value as 'years' | 'months')}
                      className="rounded-xl border border-foreground/20 bg-background/40 px-3 py-3 text-sm font-semibold text-foreground focus:border-brand-sage focus:outline-none"
                    >
                      <option value="years">Years</option>
                      <option value="months">Months</option>
                    </select>
                  </div>
                  <div className="mt-1.5 inline-flex items-center rounded-full bg-brand-sage/15 px-2.5 py-0.5 text-[11px] font-bold capitalize text-brand-accent">
                    Life stage: {lifeStage}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                    Weight (kg)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      required
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="w-full rounded-xl border border-foreground/20 bg-background/40 px-4 py-3 pr-12 text-base font-semibold text-foreground focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20"
                    />
                    <span className="absolute right-4 top-3.5 text-xs font-bold text-foreground/50">
                      KG
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-foreground/60">Used to calculate daily RER &amp; water target</p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Sex, Neutered, Diet Preferences & Summary */}
          {step === 3 && (
            <div className="space-y-5 animate-slide-up">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                  Sex (Gender)
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {SEX_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSex(opt.value)}
                      aria-pressed={sex === opt.value}
                      className={`rounded-xl border py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        sex === opt.value
                          ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-2 ring-brand-sage/30'
                          : 'border-foreground/15 bg-card text-foreground/70 hover:border-foreground/30'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {sex === 'male' && (
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                    Is {name || 'your pet'} Neutered (Kapon)?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setNeutered(true)}
                      aria-pressed={neutered}
                      className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition cursor-pointer ${
                        neutered
                          ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-2 ring-brand-sage/30'
                          : 'border-foreground/15 bg-card text-foreground/70 hover:border-foreground/30'
                      }`}
                    >
                      <Check className="h-4 w-4" />
                      <span>Yes, Neutered / Kapon</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNeutered(false)}
                      aria-pressed={!neutered}
                      className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition cursor-pointer ${
                        !neutered
                          ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-2 ring-brand-sage/30'
                          : 'border-foreground/15 bg-card text-foreground/70 hover:border-foreground/30'
                      }`}
                    >
                      <span>No, Intact</span>
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-foreground/60">
                    Neutered pets require ~15–20% fewer calories to maintain healthy weight.
                  </p>
                </div>
              )}

              {/* Dietary Preferences (Optional) */}
              <div className="space-y-3 rounded-2xl border border-foreground/10 bg-background/35 p-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-foreground/70">
                  Diet Preference <span className="font-normal normal-case text-foreground/50">(optional)</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {([
                    { value: 'any', label: '🍽️ Any' },
                    { value: 'dry_only', label: '🥣 Dry Only' },
                    { value: 'wet_only', label: '🥫 Wet Only' },
                    { value: 'home_cooked', label: '🍳 Home Cooked' },
                    { value: 'picky', label: '😾 Picky Eater' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDietaryPreference(opt.value)}
                      aria-pressed={dietaryPreference === opt.value}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        dietaryPreference === opt.value
                          ? 'border-brand-sage bg-brand-sage/15 text-brand-accent ring-1 ring-brand-sage/30'
                          : 'border-foreground/15 bg-card text-foreground/70 hover:border-foreground/30'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}

                  {customDietFoods.map((food) => (
                    <span
                      key={food}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-sage bg-brand-sage/15 px-2.5 py-1.5 text-xs font-semibold text-brand-accent ring-1 ring-brand-sage/30"
                    >
                      <span>🐾 {food}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomDietFood(food)}
                        aria-label={`Remove ${food}`}
                        className="rounded-full p-0.5 hover:bg-brand-sage/20 cursor-pointer"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}

                  <button
                    type="button"
                    onClick={() => setIsAddingDietFood((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-brand-sage/50 bg-card px-2.5 py-1.5 text-xs font-semibold text-brand-accent hover:bg-brand-sage/10 transition cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {isAddingDietFood && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newDietFoodInput}
                      onChange={(e) => setNewDietFoodInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddCustomDietFood()
                        } else if (e.key === 'Escape') {
                          setIsAddingDietFood(false)
                        }
                      }}
                      placeholder="Type food preference (e.g. Boiled Egg, Salmon)"
                      aria-label="Custom diet food text"
                      autoFocus
                      className="flex-1 rounded-lg border border-brand-sage/50 bg-card px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/40 focus:border-brand-sage focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomDietFood}
                      className="rounded-lg bg-brand-sage px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-sage/90 cursor-pointer"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewDietFoodInput('')
                        setIsAddingDietFood(false)
                      }}
                      aria-label="Cancel custom food"
                      className="rounded-lg border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-foreground/65">
                      Preferred / Favorite Foods
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. chicken, rice, salmon"
                      value={preferredFoodsText}
                      onChange={(e) => setPreferredFoodsText(e.target.value)}
                      className="w-full rounded-lg border border-foreground/15 bg-card px-3 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:border-brand-sage focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-foreground/65">
                      Foods to Avoid / Allergies
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. beef, dairy, pork"
                      value={avoidedFoodsText}
                      onChange={(e) => setAvoidedFoodsText(e.target.value)}
                      className="w-full rounded-lg border border-foreground/15 bg-card px-3 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:border-brand-sage focus:outline-none"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-foreground/55">
                  Comma-separated. Mealie AI will personalize food recommendations based on these.
                </p>
              </div>

              {/* Refined Pet Profile Summary Card */}
              <div className="rounded-2xl border border-brand-sage/35 bg-background/55 p-4 shadow-xs">
                <div className="flex items-center gap-3.5">
                  <PetAvatar
                    avatarUrl={avatarUrl}
                    avatarEmoji={avatarEmoji}
                    species={species}
                    name={name || 'Your Pet'}
                    size="lg"
                    className="border-2 border-brand-sage/50 shadow-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-display text-lg font-bold text-foreground truncate">
                        {name || 'Your Pet'}
                      </h4>
                      <span className="rounded-full bg-brand-sage/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-accent">
                        {species}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold capitalize text-muted-foreground">
                        {lifeStage}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold capitalize text-muted-foreground">
                        {sex}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-foreground/75">
                      {breed || (species === 'dog' ? 'Aspin' : 'Puspin')} • {ageValue} {ageUnit} • {parsedWeight} kg
                      {sex === 'male' ? ` • ${neutered ? 'Neutered' : 'Intact'}` : ''}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-foreground/10 pt-3">
                  <div className="rounded-xl bg-card/80 p-2.5 border border-foreground/5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-foreground/60">
                      Daily Calorie Target
                    </span>
                    <p className="mt-0.5 text-lg font-extrabold text-brand-accent">
                      ~{estimatedCalories}{' '}
                      <span className="text-xs font-normal text-foreground/70">kcal/day</span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-card/80 p-2.5 border border-foreground/5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-foreground/60">
                      Daily Water Goal
                    </span>
                    <p className="mt-0.5 text-lg font-extrabold text-foreground">
                      ~{estimatedWater}{' '}
                      <span className="text-xs font-normal text-foreground/70">ml/day</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Sticky Footer Actions */}
        <div className="shrink-0 flex items-center justify-between border-t border-foreground/10 bg-card px-6 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/20 px-4 py-2.5 text-sm font-semibold text-foreground transition hover:bg-background cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              key="continue"
              type="button"
              disabled={step === 1 && !name.trim()}
              onClick={() => {
                const form = document.getElementById('pet-onboarding-form') as HTMLFormElement | null
                if (!form || form.reportValidity()) {
                  setStep((s) => s + 1)
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-dark/90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Continue
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              key="save"
              type="submit"
              form="pet-onboarding-form"
              disabled={!name.trim() || isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-sage px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-sage/90 disabled:opacity-40 cursor-pointer"
            >
              <Heart className="h-4 w-4 fill-white" />
              Save &amp; Complete
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
