import { useState } from 'react'
import { X, Save, Trash2, AlertTriangle, Dog, Cat, Plus } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useToast } from '../../context/ToastContext'
import { getBreeds } from '../../data/breeds'
import { getDefaultSampleAvatar, getSampleAvatars } from '../../data/pet-avatars'
import { suggestLifeStage } from '../../utils/calories'
import PetAvatarPicker from './PetAvatarPicker'
import type { Pet, Species, LifeStage, DietaryPreference } from '../../types'

type EditPetModalProps = {
  isOpen: boolean
  pet: Pet
  onClose: () => void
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

export default function EditPetModal({ isOpen, pet, onClose }: EditPetModalProps) {
  const { updatePet, removePet, canDeletePet } = useApp()
  const { addToast } = useToast()

  const [name, setName] = useState(pet.name)
  const [species, setSpecies] = useState<Species>(pet.species)
  const [breed, setBreed] = useState(pet.breed)
  const [weight, setWeight] = useState(pet.weight.toString())
  const [ageValue, setAgeValue] = useState(
    pet.age < 1 ? Math.round(pet.age * 12).toString() : pet.age.toString(),
  )
  const [ageUnit, setAgeUnit] = useState<'years' | 'months'>(
    pet.age < 1 ? 'months' : 'years',
  )
  const [neutered, setNeutered] = useState<boolean>(pet.neutered)
  const [sex, setSex] = useState<'male' | 'female'>(pet.sex === 'female' ? 'female' : 'male')
  const [avatarEmoji, setAvatarEmoji] = useState(pet.avatarEmoji)
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(
    pet.avatarUrl || getDefaultSampleAvatar(pet.species).url,
  )
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>(
    pet.dietaryPreference || 'any',
  )
  const [customDietFoods, setCustomDietFoods] = useState<string[]>([])
  const [isAddingDietFood, setIsAddingDietFood] = useState(false)
  const [newDietFoodInput, setNewDietFoodInput] = useState('')
  const [preferredFoodsText, setPreferredFoodsText] = useState((pet.preferredFoods || []).join(', '))
  const [avoidedFoodsText, setAvoidedFoodsText] = useState((pet.avoidedFoods || []).join(', '))

  if (!isOpen) return null

  const breeds = getBreeds(species)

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
    if (!name.trim()) return

    const parsedAge = parseFloat(ageValue) || 1
    const ageInMonths = ageUnit === 'years' ? parsedAge * 12 : parsedAge
    const finalAge = ageUnit === 'years' ? parsedAge : Number((parsedAge / 12).toFixed(1))
    const lifeStage: LifeStage = suggestLifeStage(species, ageInMonths)
    const parsedWeight = parseFloat(weight) || 1

    const effectiveNeutered = sex === 'male' ? neutered : false

    updatePet(pet.id, {
      name: name.trim(),
      species,
      breed: breed.trim() || pet.breed,
      weight: Math.max(0.1, parsedWeight),
      age: Math.max(0.1, finalAge),
      neutered: effectiveNeutered,
      sex,
      lifeStage,
      avatarEmoji,
      avatarUrl,
      dietaryPreference,
      preferredFoods: mergePreferredFoods(customDietFoods, preferredFoodsText),
      avoidedFoods: avoidedFoodsText.split(',').map((s) => s.trim()).filter(Boolean),
    })

    addToast(`Updated ${name.trim()}'s profile!`, 'success')
    onClose()
  }

  const handleDelete = () => {
    removePet(pet.id)
    addToast(`${pet.name} was removed.`, 'info')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs animate-fade-in">
      <div className="relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-foreground/10 bg-card shadow-2xl">
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-foreground/10 bg-background/40 px-6 py-4">
          <div>
            <h3 className="font-display text-xl font-bold text-foreground">Edit Pet Profile</h3>
            <p className="text-xs text-foreground/70">
              Update {pet.name}&apos;s photo, details, weight, and targets
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-foreground/60 hover:bg-brand-dark/10 hover:text-foreground transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="edit-pet-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-foreground/20 bg-background/40 px-3.5 py-2.5 text-sm font-semibold text-foreground focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                Species
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSpeciesChange('dog')}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                    species === 'dog'
                      ? 'border-brand-sage bg-brand-sage/15 text-brand-accent'
                      : 'border-foreground/15 text-foreground/70'
                  }`}
                >
                  <Dog className="h-4 w-4" /> Dog
                </button>
                <button
                  type="button"
                  onClick={() => handleSpeciesChange('cat')}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                    species === 'cat'
                      ? 'border-brand-sage bg-brand-sage/15 text-brand-accent'
                      : 'border-foreground/15 text-foreground/70'
                  }`}
                >
                  <Cat className="h-4 w-4" /> Cat
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
              Breed
            </label>
            <select
              aria-label="Breed"
              value={breed}
              onChange={(event) => setBreed(event.target.value)}
              className="w-full rounded-xl border border-foreground/20 bg-background/40 px-3.5 py-2.5 text-sm font-medium text-foreground focus:border-brand-sage focus:outline-none"
            >
              <option value="">Select a breed</option>
              {breed && !breeds.includes(breed) && <option value={breed}>{breed}</option>}
              {breeds.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                Age
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  required
                  value={ageValue}
                  onChange={(e) => setAgeValue(e.target.value)}
                  className="w-full rounded-xl border border-foreground/20 bg-background/40 px-3 py-2 text-sm font-semibold text-foreground focus:border-brand-sage focus:outline-none"
                />
                <select
                  aria-label="Age unit"
                  value={ageUnit}
                  onChange={(e) => setAgeUnit(e.target.value as 'years' | 'months')}
                  className="rounded-xl border border-foreground/20 bg-background/40 px-2 py-2 text-xs font-semibold text-foreground"
                >
                  <option value="years">Yrs</option>
                  <option value="months">Mo</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                Weight (kg)
              </label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                required
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="w-full rounded-xl border border-foreground/20 bg-background/40 px-3 py-2 text-sm font-semibold text-foreground focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
              Sex (Gender)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SEX_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSex(opt.value)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition cursor-pointer ${
                    sex === opt.value
                      ? 'border-brand-sage bg-brand-sage/15 text-brand-accent'
                      : 'border-foreground/15 text-foreground/70'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {sex === 'male' && (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-foreground/70">
                Neutered (Kapon)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNeutered(true)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition cursor-pointer ${
                    neutered
                      ? 'border-brand-sage bg-brand-sage/15 text-brand-accent'
                      : 'border-foreground/15 text-foreground/70'
                  }`}
                >
                  Yes (Neutered)
                </button>
                <button
                  type="button"
                  onClick={() => setNeutered(false)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition cursor-pointer ${
                    !neutered
                      ? 'border-brand-sage bg-brand-sage/15 text-brand-accent'
                      : 'border-foreground/15 text-foreground/70'
                  }`}
                >
                  No (Intact)
                </button>
              </div>
            </div>
          )}

          {/* Dietary Preferences */}
          <div className="space-y-2.5 rounded-xl border border-foreground/10 bg-background/30 p-3.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-foreground/70">
              Diet Preference <span className="font-normal normal-case text-foreground/50">(optional)</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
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
                  className="inline-flex items-center gap-1 rounded-lg border border-brand-sage bg-brand-sage/15 px-2 py-1 text-xs font-semibold text-brand-accent ring-1 ring-brand-sage/30"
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
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-brand-sage/50 bg-card px-2.5 py-1 text-xs font-semibold text-brand-accent hover:bg-brand-sage/10 transition cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Add</span>
              </button>
            </div>

            {isAddingDietFood && (
              <div className="flex items-center gap-1.5 pt-1">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-foreground/65">
                  Preferred / Favorite Foods
                </label>
                <input
                  type="text"
                  placeholder="e.g. chicken, rice, salmon"
                  value={preferredFoodsText}
                  onChange={(e) => setPreferredFoodsText(e.target.value)}
                  className="w-full rounded-lg border border-foreground/15 bg-card px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/40 focus:border-brand-sage focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-foreground/65">
                  Foods to Avoid
                </label>
                <input
                  type="text"
                  placeholder="e.g. beef, dairy, pork"
                  value={avoidedFoodsText}
                  onChange={(e) => setAvoidedFoodsText(e.target.value)}
                  className="w-full rounded-lg border border-foreground/15 bg-card px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/40 focus:border-brand-sage focus:outline-none"
                />
              </div>
            </div>
          </div>
        </form>

        {/* Sticky Footer Actions */}
        <div className="shrink-0 flex items-center justify-between border-t border-foreground/10 bg-card px-6 py-4">
          {canDeletePet(pet) ? (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-destructive hover:underline cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Pet
            </button>
          ) : (
            <span className="text-[11px] font-medium text-muted-foreground">
              Shared pet (only owner can remove)
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-foreground/20 px-4 py-2 text-xs font-semibold text-foreground hover:bg-background cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-pet-form"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-sage px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-sage/90 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save Changes
            </button>
          </div>
        </div>

        {/* Delete Confirmation Overlay */}
        {showDeleteConfirm && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-card/95 p-6 text-center animate-fade-in">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-alert/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h4 className="font-display text-lg font-bold text-foreground">Remove {pet.name}?</h4>
            <p className="mt-1 max-w-xs text-xs text-foreground/70">
              This will remove {pet.name} and their logged meals, weight logs, and tasks. This action cannot be undone.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-xl border border-foreground/20 px-4 py-2 text-xs font-semibold text-foreground hover:bg-background cursor-pointer"
              >
                Keep Pet
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="rounded-xl bg-brand-alert px-4 py-2 text-xs font-bold text-white hover:bg-brand-alert/90 shadow-xs cursor-pointer"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
