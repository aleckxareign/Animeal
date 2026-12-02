import { Sparkles, SquarePen, HeartHandshake } from 'lucide-react'
import PetAvatar from '../meal-tracker/PetAvatar'
import type { Pet } from '../../types'

type ChatHeaderProps = {
  activePet: Pet | null
  pets: Pet[]
  onSelectPet: (petId: string) => void
  onClearChat: () => void
  dailySummary?: {
    todayCalories: number
    targetCalories: number
  } | null
}

export default function ChatHeader({
  activePet,
  pets,
  onSelectPet,
  onClearChat,
  dailySummary,
}: ChatHeaderProps) {
  return (
    <header className="shrink-0 border-b border-border/60 bg-background/85 backdrop-blur-md px-3 sm:px-6 py-2 sm:py-2.5">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 sm:gap-3">
        {/* Left: Compact Mealie Identity */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div className="relative flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-full bg-brand-cream ring-1 ring-brand-sage/30 shadow-2xs">
            <img
              src="/images/logo-only.svg"
              alt="Mealie Avatar"
              className="size-5 sm:size-6 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none'
                const parent = e.currentTarget.parentElement
                if (parent) {
                  parent.innerHTML = '<span class="text-base sm:text-lg">🐾</span>'
                }
              }}
            />
            <span className="absolute -bottom-0.5 -right-0.5 flex size-2.5 sm:size-3 items-center justify-center">
              <span className="inline-flex size-2 sm:size-2.5 rounded-full border-2 border-background bg-emerald-500" />
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-foreground whitespace-nowrap">
                Ask Mealie
              </h1>
              <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-brand-sage/10 px-2 py-0.5 text-[10px] font-semibold text-brand-accent">
                <Sparkles className="size-2.5" />
                Pet Nutrition AI
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-muted-foreground truncate">
              Personalized English &amp; Taglish nutrition guidance
            </p>
          </div>
        </div>

        {/* Right: Active Pet Pill & New Chat */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {pets.length > 0 ? (
            <div className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2 rounded-full border border-border/80 bg-card px-2 sm:px-2.5 py-1 shadow-2xs">
              <PetAvatar
                avatarUrl={activePet?.avatarUrl}
                avatarEmoji={activePet?.avatarEmoji}
                species={activePet?.species}
                name={activePet?.name}
                size="xs"
              />
              <select
                aria-label="Select pet to advise"
                value={activePet?.id || ''}
                onChange={(event) => onSelectPet(event.target.value)}
                className="min-w-0 max-w-[6.75rem] sm:max-w-[13rem] truncate bg-transparent pr-1 text-xs font-semibold text-foreground focus:outline-none cursor-pointer"
              >
                <option value="" disabled>
                  Select a pet
                </option>
                {pets.map((pet) => (
                  <option key={pet.id} value={pet.id}>
                    {pet.name} • {pet.weight} kg
                  </option>
                ))}
              </select>
              {dailySummary && dailySummary.targetCalories > 0 && (
                <span className="hidden md:inline-flex items-center rounded-full bg-brand-sage/10 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-brand-accent">
                  {dailySummary.todayCalories}/{dailySummary.targetCalories} kcal
                </span>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium text-muted-foreground">
              <HeartHandshake className="size-3.5 shrink-0 text-brand-sage" />
              <span className="truncate">General Mode</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex size-8 sm:size-auto shrink-0 items-center justify-center gap-1.5 rounded-full border border-border/80 bg-card sm:px-3 sm:py-1.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-brand-sage/50 hover:bg-brand-sage/10 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/30 cursor-pointer"
            title="Start a new chat"
            aria-label="New chat"
          >
            <SquarePen className="size-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        </div>
      </div>
    </header>
  )
}
