import { useState } from 'react'
import {
  ScanLine,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Pause,
  Play,
  Users,
  Utensils,
  Clock,
  Sparkles,
} from 'lucide-react'
import Button from '../ui/button'
import { Badge } from '../ui/badge'
import PhoneMockup from './PhoneMockup'

const PLATE_RING_RADIUS = 28
const PLATE_RING_CIRCUMFERENCE = 2 * Math.PI * PLATE_RING_RADIUS
const PLATE_PROGRESS_PCT = 75
const PLATE_STROKE_OFFSET = PLATE_RING_CIRCUMFERENCE * (1 - PLATE_PROGRESS_PCT / 100)

export default function MobileShowcases() {
  const [scanMotionPaused, setScanMotionPaused] = useState(false)

  return (
    <div id="how-it-works" className="scroll-mt-20">
      {/* ─────────────────────────────────────────────────────────────
          SECTION 4A: AI FOOD SCANNER SHOWCASE (Phone Mockup #1)
      ───────────────────────────────────────────────────────────── */}
      <section
        id="ai-scanner"
        className="reveal-on-scroll bg-card py-16 sm:py-20 lg:py-24 border-b border-border/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left Column: Feature Copy */}
            <div className="order-2 lg:order-1 lg:col-span-6">
              <Badge
                variant="outline"
                className="mb-4 gap-1.5 rounded-full border-brand-sage/30 bg-brand-sage/10 px-3.5 py-1 text-xs font-semibold text-brand-accent"
              >
                <ScanLine className="size-3.5 shrink-0" />
                <span>AI-Powered Label Scanner</span>
              </Badge>

              <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12] text-balance">
                Know What&apos;s Inside Every Bite.
              </h2>

              <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-foreground/80 dark:text-slate-300 sm:text-lg">
                Take the guesswork out of pet food shopping. Scan packaging labels, understand
                nutritional content, identify flagged ingredients, and compare the real cost of
                feeding your pet.
              </p>

              <dl className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-border/70 bg-background/55 p-4">
                  <dt className="flex items-center gap-2 text-sm font-bold text-foreground dark:text-white">
                    <CheckCircle2 className="size-4 shrink-0 text-brand-accent" />
                    <span>Guaranteed Analysis OCR</span>
                  </dt>
                  <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Reads crude protein, fat, fiber, and moisture percentages straight off the back
                    label.
                  </dd>
                </div>

                <div className="rounded-2xl border border-border/70 bg-background/55 p-4">
                  <dt className="flex items-center gap-2 text-sm font-bold text-foreground dark:text-white">
                    <CheckCircle2 className="size-4 shrink-0 text-brand-accent" />
                    <span>True Cost per 100 kcal</span>
                  </dt>
                  <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Converts bag price and weight into real energy cost in Philippine Pesos.
                  </dd>
                </div>
              </dl>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Button
                  to="/food-scanner"
                  size="lg"
                  className="rounded-full bg-brand-sage px-6 font-semibold text-white shadow-sm hover:bg-brand-sage/90"
                >
                  <span>Try AI Food Scanner</span>
                  <ArrowRight className="size-4.5" />
                </Button>
                <span className="text-xs font-medium text-muted-foreground">
                  Supports live camera &amp; saved packaging photos
                </span>
              </div>
            </div>

            {/* Right Column: Realistic Smartphone Frame #1 */}
            <div className="order-1 lg:order-2 lg:col-span-6 relative">
              {/* Soft organic sage backdrop behind device */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 inset-y-8 -z-0 rounded-[3rem] bg-brand-sage/[0.08] dark:bg-brand-sage/[0.15] blur-2xl"
              />

              <PhoneMockup appTitle="AI Label Scanner" badgeText="Sample Analysis" className="z-10">
                {/* 1. Live Camera Scanning Viewport */}
                <div className="relative h-32 overflow-hidden rounded-2xl border border-emerald-500/35 bg-[#0f2420] p-3 text-white shadow-inner">
                  {/* Corner Reticles */}
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 left-2.5 size-3.5 border-t-2 border-l-2 border-emerald-400 rounded-tl-xs"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 right-2.5 size-3.5 border-t-2 border-r-2 border-emerald-400 rounded-tr-xs"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2.5 left-2.5 size-3.5 border-b-2 border-l-2 border-emerald-400 rounded-bl-xs"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2.5 right-2.5 size-3.5 border-b-2 border-r-2 border-emerald-400 rounded-br-xs"
                  />

                  {/* Animated Scanning Laser Beam */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-3 top-0 h-0.5 bg-linear-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_10px_#34d399] ${
                      scanMotionPaused ? 'translate-y-14' : 'animate-scanner-laser'
                    }`}
                  />

                  {/* Top Scanner HUD + Accessible Pause/Play Control */}
                  <div className="relative z-10 flex items-center justify-between text-[10px]">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2 py-0.5 font-semibold text-emerald-300 backdrop-blur-xs">
                      <ScanLine className="size-3" />
                      <span>Guaranteed Analysis Lock</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setScanMotionPaused((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/85 hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 cursor-pointer"
                      aria-label={scanMotionPaused ? 'Resume scanner animation' : 'Pause scanner animation'}
                    >
                      {scanMotionPaused ? (
                        <>
                          <Play className="size-2.5 fill-current" />
                          <span>Play</span>
                        </>
                      ) : (
                        <>
                          <Pause className="size-2.5" />
                          <span>Pause</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Detected Packaging Label Preview */}
                  <div className="relative z-10 mt-3 rounded-xl border border-white/12 bg-white/10 px-3 py-2 backdrop-blur-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-white">
                        Aozi Pure Natural Dog Kibble
                      </p>
                      <span className="shrink-0 rounded bg-emerald-500/25 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
                        1.5 kg
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-emerald-100/80">
                      Adult Formula · Salmon &amp; Beef
                    </p>
                  </div>
                </div>

                {/* 2. Assessment Status Card */}
                <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/90 dark:bg-emerald-950/45 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950 dark:text-emerald-200">
                      <ShieldCheck className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      <span>Complete &amp; Balanced</span>
                    </span>
                    <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                      Suitable
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-emerald-900/85 dark:text-emerald-200/85">
                    Meets AAFCO Adult Canine Maintenance nutritional adequacy profile.
                  </p>
                </div>

                {/* 3. Guaranteed Analysis Breakdown */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Guaranteed Analysis
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">As Fed</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-border/80 bg-card p-2 shadow-2xs">
                      <p className="text-[10px] font-medium text-muted-foreground">Crude Protein</p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold text-foreground dark:text-white tabular-nums">
                        26%
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/80 bg-card p-2 shadow-2xs">
                      <p className="text-[10px] font-medium text-muted-foreground">Crude Fat</p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold text-foreground dark:text-white tabular-nums">
                        14%
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-950/35 p-2 shadow-2xs">
                      <p className="text-[10px] font-semibold text-emerald-900 dark:text-emerald-300">
                        Cost / 100 kcal
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold text-emerald-800 dark:text-emerald-300 tabular-nums">
                        ₱2.75
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4. Ingredient Analysis Flags */}
                <div className="rounded-xl border border-border/70 bg-card p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Ingredient &amp; Additive Check
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      ✓ Salmon &amp; Beef Protein
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      ✓ No BHA / BHT
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                      ! Rich Fat: Measure Portions
                    </span>
                  </div>
                </div>
              </PhoneMockup>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          SECTION 4B: DAILY PLATE & HOUSEHOLD SYNC SHOWCASE (Phone Mockup #2)
      ───────────────────────────────────────────────────────────── */}
      <section
        id="household-sync"
        className="reveal-on-scroll bg-background py-16 sm:py-20 lg:py-24 border-b border-border/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left Column: Realistic Smartphone Frame #2 + Floating Notification */}
            <div className="lg:col-span-6 relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 inset-y-6 -z-0 rounded-[3rem] bg-amber-500/[0.08] dark:bg-amber-500/[0.12] blur-2xl"
              />

              <div className="relative mx-auto max-w-[390px]">
                {/* Floating "Napakain Ako!" Household Sync Notification */}
                <div
                  role="region"
                  aria-label="Sample household feeding notification"
                  className="animate-float-delayed mb-4 sm:mb-0 sm:absolute sm:-right-4 sm:top-10 lg:-right-8 z-30 mx-auto max-w-[280px] rounded-2xl border border-brand-sage/35 bg-card/98 p-3 shadow-xl shadow-brand-dark/15 dark:shadow-black/50 backdrop-blur-md"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-sage text-xs font-bold text-white shadow-2xs">
                      MM
                      <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-emerald-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-foreground dark:text-white">
                          &ldquo;Napakain Ako!&rdquo;
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-300">
                          <span className="size-1.5 rounded-full bg-emerald-500" />
                          Live
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        Mommy Maria logged Breakfast at 7:30 AM.
                      </p>
                    </div>
                  </div>
                </div>

                <PhoneMockup
                  appTitle="Bruno's Daily Plate"
                  badgeText="Sample Preview"
                  className="z-10 sm:mr-auto sm:ml-0"
                >
                  {/* 1. Pet Profile & Live Household Sync Header */}
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-card p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-foreground dark:text-white">
                        Bruno&apos;s Daily Plate
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Golden Retriever · 12 kg · Neutered
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100/90 dark:bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-300">
                      <Users className="size-2.5" />
                      Synced
                    </span>
                  </div>

                  {/* 2. Circular Calorie Ring & RER Summary */}
                  <div className="rounded-2xl bg-brand-dark p-3.5 text-white shadow-sm">
                    <div className="flex items-center gap-3.5">
                      <div className="relative flex size-16 shrink-0 items-center justify-center">
                        <svg viewBox="0 0 68 68" className="size-full -rotate-90" aria-hidden="true">
                          <circle
                            cx="34"
                            cy="34"
                            r={PLATE_RING_RADIUS}
                            fill="none"
                            strokeWidth="6"
                            className="stroke-white/15"
                          />
                          <circle
                            cx="34"
                            cy="34"
                            r={PLATE_RING_RADIUS}
                            fill="none"
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeDasharray={PLATE_RING_CIRCUMFERENCE}
                            strokeDashoffset={PLATE_STROKE_OFFSET}
                            className="stroke-emerald-400"
                          />
                        </svg>
                        <span className="absolute font-mono text-xs font-extrabold text-white tabular-nums">
                          75%
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/70">
                            Scientific RER/MER
                          </span>
                          <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[9px] font-bold text-emerald-200">
                            On Track
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-base font-extrabold text-white tabular-nums">
                          540 <span className="text-xs font-normal text-white/70">/ 720 kcal</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-amber-200 font-medium">
                          180 kcal remaining for Dinner
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 3. Shared Household Meal History */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Today&apos;s Meal History
                      </span>
                      <span className="text-[10px] font-medium text-muted-foreground">
                        2 meals logged
                      </span>
                    </div>

                    {/* Meal 1 */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-card p-2.5 shadow-2xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-sage text-[10px] font-bold text-white">
                          MM
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-foreground dark:text-white">
                            Morning Kibble · 110g
                          </p>
                          <p className="flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                            <Clock className="size-2.5 shrink-0" />
                            <span>7:30 AM · Mommy Maria</span>
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold text-foreground dark:text-white tabular-nums">
                        360 kcal
                      </span>
                    </div>

                    {/* Meal 2 */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-card p-2.5 shadow-2xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-amber-700 text-[10px] font-bold text-white">
                          KJ
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-foreground dark:text-white">
                            Boiled Chicken &amp; Pumpkin
                          </p>
                          <p className="flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                            <Clock className="size-2.5 shrink-0" />
                            <span>12:45 PM · Kuya Josh</span>
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold text-foreground dark:text-white tabular-nums">
                        180 kcal
                      </span>
                    </div>
                  </div>
                </PhoneMockup>
              </div>
            </div>

            {/* Right Column: Feature Copy */}
            <div className="lg:col-span-6">
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12] text-balance">
                Everyone Knows When It&apos;s Mealtime.
              </h2>

              <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-foreground/80 dark:text-slate-300 sm:text-lg">
                Keep every caregiver in sync. Track meals, monitor daily calorie intake, and
                instantly share feeding updates so your pet never accidentally gets fed twice.
              </p>

              <ul className="mt-7 space-y-3.5 text-sm sm:text-base text-foreground/85 dark:text-slate-200">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-brand-sage/15 text-brand-accent">
                    <Sparkles className="size-3.5" />
                  </span>
                  <div>
                    <strong className="font-semibold text-foreground dark:text-white">
                      One-Tap &ldquo;Napakain Ako!&rdquo; Broadcast:
                    </strong>{' '}
                    Family members, helpers, and sitters see exactly who fed your pet and when.
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-brand-sage/15 text-brand-accent">
                    <Utensils className="size-3.5" />
                  </span>
                  <div>
                    <strong className="font-semibold text-foreground dark:text-white">
                      Remaining Calorie Guardrails:
                    </strong>{' '}
                    Live progress adjusts after breakfast and treats so dinner portions stay
                    accurate.
                  </div>
                </li>
              </ul>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Button
                  to="/meal-tracker"
                  size="lg"
                  className="rounded-full bg-brand-dark px-6 font-semibold text-white shadow-sm hover:bg-brand-sage"
                >
                  <span>Open Meal Tracker</span>
                  <ArrowRight className="size-4.5" />
                </Button>
                <Button
                  to="/household"
                  variant="ghost"
                  size="lg"
                  className="rounded-full px-4 font-semibold text-brand-accent hover:bg-brand-sage/10"
                >
                  <span>Manage Shared Household</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
