import { Droplets, Scale, CalendarCheck, Stethoscope, Shield, ArrowRight } from 'lucide-react'
import Button from '../ui/button'
import { Badge } from '../ui/badge'

const WATER_RING_RADIUS = 44
const WATER_RING_CIRCUMFERENCE = 2 * Math.PI * WATER_RING_RADIUS
const WATER_PCT = 75
const WATER_RING_OFFSET = WATER_RING_CIRCUMFERENCE * (1 - WATER_PCT / 100)

const HYDRATION_WEEK_BARS = [
  { day: 'Mon', ml: 520, met: false },
  { day: 'Tue', ml: 610, met: true },
  { day: 'Wed', ml: 580, met: false },
  { day: 'Thu', ml: 630, met: true },
  { day: 'Fri', ml: 600, met: true },
  { day: 'Sat', ml: 640, met: true },
  { day: 'Today', ml: 450, met: false },
]

const UPCOMING_CARE_ITEMS = [
  {
    title: 'Monthly Tick & Heartworm Chew',
    schedule: 'Due in 4 days · 8:00 AM',
    Icon: Shield,
    tone: 'bg-amber-100/85 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  {
    title: 'Anti-Rabies Annual Booster',
    schedule: 'Scheduled next month',
    Icon: Stethoscope,
    tone: 'bg-brand-sage/15 text-brand-accent',
  },
  {
    title: 'Quarterly Deworming Dose',
    schedule: 'Recurring · Household synced',
    Icon: CalendarCheck,
    tone: 'bg-sky-100/85 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300',
  },
]

export default function WellnessShowcase() {
  return (
    <section
      id="pet-wellness"
      className="reveal-on-scroll bg-card py-16 sm:py-20 lg:py-24 border-b border-border/60"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Badge
              variant="outline"
              className="mb-4 gap-1.5 rounded-full border-sky-300/80 dark:border-sky-400/30 bg-sky-50 dark:bg-sky-500/15 px-3.5 py-1 text-xs font-semibold text-sky-900 dark:text-sky-300"
            >
              <Droplets className="size-3.5 shrink-0" />
              <span>Hydration &amp; Preventive Care</span>
            </Badge>

            <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12]">
              Small Habits. Lifelong Wellness.
            </h2>
            <p className="mt-2 font-display text-lg sm:text-xl font-bold text-brand-accent">
              Keep track of the little things that make a big difference.
            </p>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-foreground/80 dark:text-slate-300">
              Monitor daily water intake, follow weight changes, and stay on top of preventative
              care with simple, easy-to-understand wellness insights.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              to="/pet-wellness"
              size="default"
              className="rounded-full bg-brand-dark px-5 font-semibold text-white hover:bg-brand-sage"
            >
              <span>Open Wellness Analytics</span>
              <ArrowRight className="size-4" />
            </Button>
            <Button
              to="/care-schedule"
              variant="outline"
              size="default"
              className="rounded-full border-border/90 bg-background px-4 font-semibold"
            >
              <span>View Care Schedule</span>
            </Button>
          </div>
        </div>

        {/* Modern 3-Column Analytics Dashboard Bento (No redundant manual water-entry buttons) */}
        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1: Circular Hydration Progress + 7-Day Consistency */}
          <div className="lg:col-span-4 flex flex-col justify-between rounded-3xl border border-border/80 bg-background/60 dark:bg-[#0f1f1f] p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Daily Hydration
                </span>
                <span className="rounded-full bg-sky-100 dark:bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300">
                  Sample Insight
                </span>
              </div>

              <div className="mt-5 flex items-center gap-5">
                <div className="relative flex size-26 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 104 104" className="size-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="52"
                      cy="52"
                      r={WATER_RING_RADIUS}
                      fill="none"
                      strokeWidth="8"
                      className="stroke-sky-100 dark:stroke-sky-950"
                    />
                    <circle
                      cx="52"
                      cy="52"
                      r={WATER_RING_RADIUS}
                      fill="none"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={WATER_RING_CIRCUMFERENCE}
                      strokeDashoffset={WATER_RING_OFFSET}
                      className="stroke-sky-500"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <span className="block font-mono text-lg font-extrabold text-foreground dark:text-white tabular-nums">
                      75%
                    </span>
                    <span className="text-[10px] font-semibold text-muted-foreground">of goal</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <p className="font-mono text-2xl font-extrabold text-foreground dark:text-white tabular-nums">
                    450 <span className="text-sm font-normal text-muted-foreground">/ 600 ml</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    150 ml remaining today to meet tropical hydration target (50 ml/kg).
                  </p>
                </div>
              </div>
            </div>

            {/* 7-Day Mini Bar Spark-Strip */}
            <div className="mt-6 border-t border-border/60 pt-4">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                <span>7-Day Intake Trend</span>
                <span className="font-mono text-sky-700 dark:text-sky-300">Goal: 600 ml</span>
              </div>
              <div className="grid grid-cols-7 items-end gap-1.5 h-14 pt-2">
                {HYDRATION_WEEK_BARS.map((bar) => {
                  const pctHeight = Math.round((bar.ml / 700) * 100)
                  return (
                    <div key={bar.day} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className={`w-full max-w-[18px] rounded-full ${
                          bar.met
                            ? 'bg-emerald-500/85 dark:bg-emerald-400'
                            : 'bg-sky-500/80 dark:bg-sky-400'
                        }`}
                        style={{ height: `${pctHeight}%` }}
                        title={`${bar.day}: ${bar.ml} ml`}
                      />
                      <span className="text-[9px] font-semibold text-muted-foreground">
                        {bar.day}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Card 2: Weight History Line Chart */}
          <div className="lg:col-span-4 flex flex-col justify-between rounded-3xl border border-border/80 bg-background/60 dark:bg-[#0f1f1f] p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <Scale className="size-3.5 text-brand-accent" />
                  <span>Weight Milestone Curve</span>
                </span>
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                  Healthy Band
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between">
                <p className="font-mono text-2xl font-extrabold text-foreground dark:text-white tabular-nums">
                  12.0 kg
                </p>
                <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  -0.6 kg over 90 days
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Ideal adult range: 11.4 kg to 12.6 kg (±5% buffer)
              </p>
            </div>

            {/* Clean SVG Weight Line Chart */}
            <div className="mt-5">
              <svg
                viewBox="0 0 280 120"
                className="w-full h-32 overflow-visible"
                role="img"
                aria-label="Sample 4-month weight history chart showing gradual stabilization from 12.6 kg to 12.0 kg within the healthy target band"
              >
                {/* Healthy Target Shaded Band */}
                <rect
                  x="8"
                  y="32"
                  width="264"
                  height="42"
                  rx="8"
                  className="fill-emerald-500/10 dark:fill-emerald-400/12"
                />
                <line
                  x1="8"
                  y1="53"
                  x2="272"
                  y2="53"
                  strokeDasharray="4 4"
                  strokeWidth="1.2"
                  className="stroke-emerald-600/50 dark:stroke-emerald-400/50"
                />

                {/* Smooth Weight Trend Path */}
                <path
                  d="M 24 22 C 75 28, 105 38, 140 44 C 175 49, 215 52, 256 53"
                  fill="none"
                  strokeWidth="3"
                  strokeLinecap="round"
                  className="stroke-brand-sage dark:stroke-emerald-400"
                />

                {/* Data Points */}
                {[
                  { cx: 24, cy: 22, label: 'Aug', kg: '12.6' },
                  { cx: 102, cy: 36, label: 'Sep', kg: '12.4' },
                  { cx: 180, cy: 48, label: 'Oct', kg: '12.1' },
                  { cx: 256, cy: 53, label: 'Nov', kg: '12.0' },
                ].map((pt) => (
                  <g key={pt.label}>
                    <circle
                      cx={pt.cx}
                      cy={pt.cy}
                      r="4.5"
                      className="fill-card stroke-brand-sage dark:stroke-emerald-400"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.cx}
                      y={pt.cy - 9}
                      textAnchor="middle"
                      className="fill-foreground dark:fill-slate-200 font-mono text-[9px] font-bold"
                    >
                      {pt.kg}
                    </text>
                    <text
                      x={pt.cx}
                      y="112"
                      textAnchor="middle"
                      className="fill-muted-foreground text-[10px] font-semibold"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </div>

          {/* Card 3: Preventative Care & Upcoming Checkups */}
          <div className="lg:col-span-4 flex flex-col justify-between rounded-3xl border border-border/80 bg-background/60 dark:bg-[#0f1f1f] p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Preventative Care
                </span>
                <span className="rounded-full bg-brand-sage/12 px-2.5 py-0.5 text-[10px] font-bold text-brand-accent">
                  Reminders
                </span>
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-foreground dark:text-white">
                Upcoming Medication &amp; Vet Visits
              </h3>

              <ul className="mt-4 space-y-2.5">
                {UPCOMING_CARE_ITEMS.map((item) => {
                  const Icon = item.Icon
                  return (
                    <li
                      key={item.title}
                      className="flex items-center gap-3 rounded-2xl border border-border/75 bg-card p-3 shadow-2xs"
                    >
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${item.tone}`}
                      >
                        <Icon className="size-4" strokeWidth={2} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-foreground dark:text-white">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {item.schedule}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>

            <p className="mt-4 border-t border-border/60 pt-3.5 text-xs text-muted-foreground">
              Browser notifications and snooze options keep vaccinations and deworming on schedule.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
