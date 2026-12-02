import { Sparkles, ArrowRight, ScanLine, FlaskConical, Users, Heart, Droplets } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../ui/button'
import { Badge } from '../ui/badge'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import PetAvatar from '../meal-tracker/PetAvatar'

const HERO_RING_RADIUS = 20
const HERO_RING_CIRCUMFERENCE = 2 * Math.PI * HERO_RING_RADIUS

export default function Hero({ className = '' }: { className?: string }) {
  const { isLoggedIn } = useAuth()
  const { activePet, getTodayCalories, getTodayWater } = useApp()

  const realPet = isLoggedIn && activePet && activePet.id !== 'preview-bruno' ? activePet : null
  const isLoggedInEmpty = isLoggedIn && !realPet

  const displayCalories = realPet ? getTodayCalories(realPet.id) : isLoggedInEmpty ? 0 : 540
  const displayCalorieTarget = realPet
    ? realPet.dailyCalorieTarget || 0
    : isLoggedInEmpty
      ? 0
      : 720
  const caloriePct =
    displayCalorieTarget > 0
      ? Math.min(100, Math.round((displayCalories / displayCalorieTarget) * 100))
      : 0

  const displayWater = realPet ? getTodayWater(realPet.id) : isLoggedInEmpty ? 0 : 450
  const displayWaterGoal = realPet
    ? realPet.waterGoal || Math.round(realPet.weight * 50)
    : isLoggedInEmpty
      ? 0
      : 600
  const waterPct =
    displayWaterGoal > 0 ? Math.min(100, Math.round((displayWater / displayWaterGoal) * 100)) : 0

  const ringOffset = HERO_RING_CIRCUMFERENCE * (1 - caloriePct / 100)

  const statusPill = isLoggedInEmpty
    ? {
        label: 'Setup Needed',
        cls: 'bg-brand-sage/15 text-brand-accent',
      }
    : realPet
      ? displayCalorieTarget > 0 && displayCalories > displayCalorieTarget * 1.05
        ? {
            label: 'Over Target',
            cls: 'bg-rose-100 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300',
          }
        : displayCalorieTarget > 0 && displayCalories >= displayCalorieTarget * 0.8
          ? {
              label: 'Target Met',
              cls: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
            }
          : {
              label: 'On Track',
              cls: 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300',
            }
      : {
          label: 'Sample Preview',
          cls: 'bg-emerald-100/90 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300',
        }

  return (
    <section
      className={`relative overflow-hidden bg-background pt-8 pb-10 sm:pt-12 sm:pb-14 lg:pt-12 lg:pb-16 flex-1 flex flex-col justify-center ${className}`}
    >
      {/* Subtle organic radial wash in background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-[28rem] w-[28rem] rounded-full bg-brand-sage/[0.06] blur-3xl dark:bg-brand-sage/[0.12]"
      />

      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Column: Editorial Value Proposition */}
        <div className="min-w-0 lg:col-span-6">
          <Badge
            variant="outline"
            className="mb-4 h-auto max-w-full gap-2 rounded-full border-brand-sage/30 bg-brand-sage/10 px-3.5 py-1 text-xs font-semibold text-brand-accent"
          >
            <Sparkles aria-hidden="true" className="size-3.5 shrink-0" />
            <span>AI-Powered Pet Nutrition &amp; Care Platform</span>
          </Badge>

          <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[3.4rem] xl:text-[3.85rem] text-balance">
            <span className="block text-brand-accent">Better Meals.</span>
            <span className="block text-foreground dark:text-white">Happier Tails.</span>
          </h1>

          <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-foreground/80 dark:text-slate-300 sm:text-lg">
            Make everyday pet care smarter and simpler. Calculate personalized nutrition targets,
            compare Philippine pet food prices, scan food labels with AI, and coordinate your
            household&apos;s pet-care routine, all in one connected platform.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button
              id="tour-get-started"
              to="/meal-tracker"
              size="lg"
              className="rounded-full bg-brand-dark px-6 font-semibold text-white shadow-md shadow-brand-dark/15 hover:bg-brand-sage"
            >
              <span>Get Started Free</span>
              <ArrowRight className="size-4.5" />
            </Button>

            <Button
              to="/food-scanner"
              variant="outline"
              size="lg"
              className="rounded-full border-border/90 bg-card/85 px-5 font-semibold text-foreground hover:border-brand-sage/50 hover:bg-card"
            >
              <ScanLine className="size-4 text-brand-accent" />
              <span>Scan a Food Label</span>
            </Button>
          </div>

          {/* Supporting Trust Indicators */}
          <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-border/70 pt-5 text-xs sm:text-sm font-semibold text-foreground/80 dark:text-slate-300">
            <li className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-brand-sage/12 text-brand-accent">
                <FlaskConical className="size-3.5" strokeWidth={2} />
              </span>
              <span>Science-Based Nutrition</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-amber-100/80 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
                <Users className="size-3.5" strokeWidth={2} />
              </span>
              <span>Shared Household Care</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-brand-alert/12 text-destructive">
                <Heart className="size-3.5" strokeWidth={2} />
              </span>
              <span>Built for Filipino Pet Parents</span>
            </li>
          </ul>
        </div>

        {/* Right Column: Pet Photography + Floating Animeal App Cards */}
        <div className="relative mx-auto w-full max-w-xl lg:col-span-6 lg:max-w-none">
          <div className="relative mx-auto aspect-[5/4] w-full max-w-[33rem]">
            {/* Secondary warm sage halo */}
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-[3rem] bg-brand-sage/12 dark:bg-brand-sage/20 rotate-3"
            />

            {/* Organic Sage Mask Shape */}
            <div
              className="absolute inset-0 bg-brand-sage/75 dark:bg-brand-sage/65"
              style={{
                maskImage: "url('/images/hero-blob.svg')",
                maskSize: '100% 100%',
                maskRepeat: 'no-repeat',
                WebkitMaskImage: "url('/images/hero-blob.svg')",
                WebkitMaskSize: '100% 100%',
                WebkitMaskRepeat: 'no-repeat',
              }}
            />

            {/* Dog & Cat Photography */}
            <img
              src="/images/hero.webp"
              alt="Happy cat and dog resting closely together under a cozy blanket"
              fetchPriority="high"
              className="relative mx-auto h-[88%] w-[94%] object-cover"
              style={{
                maskImage: "url('/images/hero-photo-mask.svg')",
                maskSize: '100% 100%',
                maskRepeat: 'no-repeat',
                WebkitMaskImage: "url('/images/hero-photo-mask.svg')",
                WebkitMaskSize: '100% 100%',
                WebkitMaskRepeat: 'no-repeat',
              }}
            />

            {/* Floating Hydration Mini-Chip (Top-Right on sm+) */}
            <div className="hidden sm:flex animate-float-delayed absolute top-3 right-1 z-20 items-center gap-2.5 rounded-2xl border border-border/80 bg-card/95 px-3.5 py-2.5 shadow-lg shadow-brand-dark/10 dark:shadow-black/40 backdrop-blur-md">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300">
                <Droplets className="size-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Hydration Goal
                </p>
                <p className="font-mono text-xs font-bold text-foreground dark:text-white tabular-nums">
                  {displayWater} / {displayWaterGoal} ml
                </p>
                <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-sky-100 dark:bg-sky-950">
                  <div
                    className="h-full rounded-full bg-sky-500 transition-all duration-500"
                    style={{ width: `${waterPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Floating Animeal Nutrition Application Card */}
          <div className="animate-float-gentle relative z-20 -mt-6 mx-auto w-full max-w-[23.5rem] rounded-2xl border border-border/85 bg-card/96 p-4 shadow-xl shadow-brand-dark/12 dark:shadow-black/45 backdrop-blur-md sm:-mt-12 sm:ml-2 lg:ml-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60">
              <div className="flex min-w-0 items-center gap-2.5">
                {realPet ? (
                  <PetAvatar
                    avatarUrl={realPet.avatarUrl}
                    avatarEmoji={realPet.avatarEmoji}
                    species={realPet.species}
                    name={realPet.name}
                    size="sm"
                  />
                ) : (
                  <PetAvatar
                    avatarEmoji={isLoggedInEmpty ? '🐾' : '🐕'}
                    species="dog"
                    name={isLoggedInEmpty ? 'Pet' : 'Bruno'}
                    size="sm"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground dark:text-white leading-tight">
                    {isLoggedInEmpty
                      ? 'No Pet Profile Yet'
                      : realPet
                        ? `${realPet.name}'s Daily Plate`
                        : "Bruno's Daily Plate"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {isLoggedInEmpty
                      ? 'Add your dog or cat to personalize'
                      : realPet
                        ? `${realPet.breed || (realPet.species === 'cat' ? 'Cat' : 'Dog')} · ${realPet.weight} kg`
                        : 'Golden Retriever · 12 kg · Neutered'}
                  </p>
                </div>
              </div>

              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusPill.cls}`}>
                {statusPill.label}
              </span>
            </div>

            {isLoggedInEmpty ? (
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Calculate RER calories &amp; daily water targets in 30 seconds.
                </p>
                <Link
                  to="/meal-tracker"
                  className="shrink-0 rounded-full bg-brand-sage px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-sage/90 transition"
                >
                  + Add Pet
                </Link>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-3.5">
                {/* Circular RER Calorie Progress Ring */}
                <div className="relative flex size-12 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 48 48" className="size-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="24"
                      cy="24"
                      r={HERO_RING_RADIUS}
                      fill="none"
                      strokeWidth="4.5"
                      className="stroke-muted"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r={HERO_RING_RADIUS}
                      fill="none"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={HERO_RING_CIRCUMFERENCE}
                      strokeDashoffset={ringOffset}
                      className="stroke-brand-sage transition-all duration-500"
                    />
                  </svg>
                  <span className="absolute font-mono text-[10px] font-bold text-foreground dark:text-white tabular-nums">
                    {caloriePct}%
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Daily RER Intake</span>
                    <span className="font-mono text-xs font-bold text-foreground dark:text-white tabular-nums">
                      {displayCalories} / {displayCalorieTarget} kcal
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand-sage transition-all duration-500"
                      style={{ width: `${caloriePct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground sm:hidden">
                    <span>Hydration: {displayWater}/{displayWaterGoal} ml</span>
                    <span className="font-semibold text-brand-accent">Healthy Range</span>
                  </div>
                  <div className="mt-1.5 hidden sm:flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {Math.max(0, displayCalorieTarget - displayCalories)} kcal remaining today
                    </span>
                    <span className="font-semibold text-brand-accent">Household Synced</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
