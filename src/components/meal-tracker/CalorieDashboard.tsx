import { Link } from 'react-router-dom'
import { Flame, Droplets, Utensils, AlertTriangle, Plus, ArrowRight } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { timeAgo } from '../../utils/formatters'
import type { Pet } from '../../types'

type CalorieDashboardProps = {
  pet: Pet
  onEditPet: (pet: Pet) => void
  onOpenFeedModal: () => void
}

const RING_RADIUS = 48
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export default function CalorieDashboard({
  pet,
  onOpenFeedModal,
}: CalorieDashboardProps) {
  const {
    getTodayFeedings,
    getTodayCalories,
    getTodayWater,
    household,
    canLogCareForPet,
  } = useApp()
  const { user } = useAuth()
  const canLogCare = canLogCareForPet(pet)

  const todayFeedings = getTodayFeedings(pet.id)
  const consumedCalories = getTodayCalories(pet.id)
  const targetCalories = pet.dailyCalorieTarget || 500
  const remainingCalories = targetCalories - consumedCalories
  const rawPercent = Math.round((consumedCalories / targetCalories) * 100)
  const caloriePercent = Math.min(100, Math.max(0, rawPercent))
  const isOverTarget = consumedCalories > targetCalories
  const isNearTarget = !isOverTarget && rawPercent >= 90

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - caloriePercent / 100)

  // Water tracking (read-only display; quick logging lives in Care Schedule)
  const waterConsumed = getTodayWater(pet.id)
  const waterGoal = pet.waterGoal || Math.round(pet.weight * 50)
  const waterPercent = Math.min(100, Math.round((waterConsumed / waterGoal) * 100))

  // Macros
  const totalProtein = todayFeedings.reduce((sum, f) => sum + f.protein, 0)
  const totalFat = todayFeedings.reduce((sum, f) => sum + f.fat, 0)
  const totalFiber = todayFeedings.reduce((sum, f) => sum + f.fiber, 0)

  // Latest feeding for dynamic "Napakain ako" notification bubble
  const latestFeeding = todayFeedings[0] ?? null
  const latestActor = latestFeeding?.fedBy || user?.fullName || 'Owner'
  const isOwnerActor =
    latestActor === 'Me' ||
    latestActor === 'Owner' ||
    (user?.fullName ? latestActor.toLowerCase() === user.fullName.toLowerCase() : false)
  const matchedMember = household.find(
    (m) => m.name.toLowerCase() === latestActor.toLowerCase()
  )
  const actorColor = matchedMember?.color || '#44632f'

  let ringStrokeClass = 'stroke-brand-sage'
  let ringStatusBadgeClass = 'bg-brand-sage/15 text-brand-accent'
  if (isOverTarget) {
    ringStrokeClass = 'stroke-destructive'
    ringStatusBadgeClass = 'bg-brand-alert/15 text-destructive'
  } else if (isNearTarget) {
    ringStrokeClass = 'stroke-amber-500'
    ringStatusBadgeClass = 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
  }

  return (
    <div className="rounded-3xl bg-card border border-foreground/10 shadow-sm p-6 sm:p-8 space-y-6">
      {/* Top row: Circular RER Gauge + Calorie numbers + Dynamic Napakain ako Bubble */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
          {/* Circular SVG RER Calorie Ring */}
          <div
            role="progressbar"
            aria-label={`${pet.name}'s daily RER calorie progress: ${rawPercent}% consumed`}
            aria-valuenow={caloriePercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative flex size-32 sm:size-36 shrink-0 items-center justify-center self-center sm:self-auto"
          >
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
              <circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="10"
                className="stroke-muted"
              />
              <circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className={`${ringStrokeClass} transition-all duration-700 ease-out`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-foreground leading-none">
                {rawPercent}%
              </span>
              <span className="mt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                of RER
              </span>
            </div>
          </div>

          <div className="space-y-1.5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 text-xs font-semibold text-foreground">
                <Flame className="h-3.5 w-3.5 text-destructive" />
                Today&apos;s RER Budget
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${ringStatusBadgeClass}`}>
                {isOverTarget ? (
                  <>
                    <AlertTriangle className="h-3 w-3" />
                    Over target
                  </>
                ) : isNearTarget ? (
                  'Target met'
                ) : (
                  `Target: ${targetCalories} kcal`
                )}
              </span>
            </div>

            <div className="flex items-baseline justify-center sm:justify-start gap-2 pt-1">
              <span className="font-display text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight">
                {consumedCalories}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-muted-foreground">
                / {targetCalories}
              </span>
              <span className="text-sm font-semibold text-foreground/75 uppercase tracking-wider">
                kcal
              </span>
            </div>

            <p className="text-sm font-medium text-foreground/75">
              {isOverTarget ? (
                <span className="text-destructive font-bold">
                  +{Math.abs(remainingCalories)} kcal over daily target
                </span>
              ) : (
                <span>
                  <strong className="text-brand-accent font-bold">
                    {remainingCalories} kcal
                  </strong>{' '}
                  remaining for today
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Dynamic "Napakain Ako" Notification Bubble + Action Button */}
        <div className="flex flex-col items-stretch sm:items-end gap-2.5">
          <div className="flex items-center gap-2.5 rounded-2xl border border-brand-sage/25 bg-background/70 px-3.5 py-2 shadow-2xs">
            {isOwnerActor && user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={latestActor}
                className="size-7 shrink-0 rounded-full object-cover ring-2 ring-brand-sage/40"
              />
            ) : (
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: actorColor }}
                aria-hidden="true"
              >
                {(latestFeeding ? latestActor : user?.fullName || 'A').charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 text-xs">
              {latestFeeding ? (
                <p className="text-foreground font-medium truncate max-w-[260px]">
                  <strong className="font-bold">{latestActor}</strong> fed {pet.name}{' '}
                  <span className="font-semibold">
                    {latestFeeding.portion}
                    {latestFeeding.unit}
                  </span>{' '}
                  <span className="text-muted-foreground">• {timeAgo(latestFeeding.timestamp)}</span>
                </p>
              ) : canLogCare ? (
                <p className="text-muted-foreground font-medium">
                  No meals logged yet today. Tap <strong className="text-foreground">Napakain ako</strong>!
                </p>
              ) : (
                <p className="text-muted-foreground font-medium">
                  No meals logged yet today for {pet.name}.
                </p>
              )}
            </div>
          </div>

          {canLogCare ? (
            <button
              type="button"
              onClick={onOpenFeedModal}
              className="flex items-center justify-center gap-2 rounded-2xl bg-brand-sage px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-brand-sage/90 hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Napakain ako</span>
            </button>
          ) : (
            <span className="inline-flex items-center justify-center rounded-xl border border-border bg-muted/70 px-3.5 py-2 text-xs font-semibold text-muted-foreground">
              Viewer Role · Read-only nutrition log
            </span>
          )}
        </div>
      </div>

      {/* Over target alert banner */}
      {isOverTarget && (
        <div className="flex items-center gap-2 rounded-xl bg-brand-alert/10 px-4 py-2.5 text-xs font-semibold text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Target exceeded by {consumedCalories - targetCalories} kcal! Keep an eye on portion sizes and extra treats for today.
          </span>
        </div>
      )}

      {/* Grid of 4 Nutrition & Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 pt-2">
        {/* Meals Logged */}
        <div className="rounded-2xl border border-foreground/10 bg-background/30 p-4 transition hover:bg-background/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground/70">
              Meals
            </span>
            <Utensils className="h-4 w-4 text-foreground/60" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-foreground">
              {todayFeedings.length}
            </span>
            <span className="text-xs text-foreground/70">logged today</span>
          </div>
        </div>

        {/* Water Logged (Read-only summary linking to Pet Wellness) */}
        <div className="rounded-2xl border border-foreground/10 bg-background/30 p-4 transition hover:bg-background/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground/70">
              Water
            </span>
            <Droplets className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-foreground">
              {waterConsumed}
            </span>
            <span className="text-xs text-foreground/70">/ {waterGoal} ml ({waterPercent}%)</span>
          </div>
          <Link
            to="/pet-wellness?tab=water"
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 hover:underline"
          >
            <span>Log water in Wellness</span>
            <ArrowRight className="size-3" />
          </Link>
        </div>

        {/* Protein */}
        <div className="rounded-2xl border border-foreground/10 bg-background/30 p-4 transition hover:bg-background/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground/70">
              Protein
            </span>
            <div className="h-2.5 w-2.5 rounded-full bg-brand-sage" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-brand-accent">
              {totalProtein}
            </span>
            <span className="text-xs text-foreground/70">grams</span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {totalProtein > 0 ? `${totalProtein * 4} kcal from protein` : 'None logged'}
          </div>
        </div>

        {/* Fat & Fiber */}
        <div className="rounded-2xl border border-foreground/10 bg-background/30 p-4 transition hover:bg-background/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground/70">
              Fat &amp; Fiber
            </span>
            <div className="flex gap-1">
              <span className="h-2 w-2 rounded-full bg-brand-alert" />
              <span className="h-2 w-2 rounded-full bg-[#8b6914]" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <div>
              <span className="text-xl font-bold text-destructive">{totalFat}g</span>
              <span className="text-[11px] text-muted-foreground ml-0.5">fat</span>
            </div>
            <span className="text-muted-foreground">•</span>
            <div>
              <span className="text-xl font-bold text-amber-800 dark:text-amber-300">{totalFiber}g</span>
              <span className="text-[11px] text-muted-foreground ml-0.5">fiber</span>
            </div>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Balanced energy &amp; digestion
          </div>
        </div>
      </div>
    </div>
  )
}
