import { useState } from 'react'
import {
  Droplets,
  Clock,
  Sparkles,
  Info,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  AlertTriangle,
  Plus,
} from 'lucide-react'
import type { Pet } from '../../types'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatTime, percent, isToday } from '../../utils/formatters'

interface WaterTrackerProps {
  pet: Pet
}

export default function WaterTracker({ pet }: WaterTrackerProps) {
  const {
    getTodayWater,
    getHydrationTrend7Days,
    waterLogs,
    logWater,
    household,
    canLogCareForPet,
  } = useApp()
  const { user } = useAuth()
  const { addToast } = useToast()
  const canLogCare = canLogCareForPet(pet)

  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null)
  const [customMl, setCustomMl] = useState('')
  const [selectedLogger, setSelectedLogger] = useState<string>(
    user?.fullName?.split(' ')[0] || household[0]?.name || 'Me'
  )

  const waterGoal = pet.waterGoal > 0 ? pet.waterGoal : Math.round(pet.weight * 50)
  const todayWater = getTodayWater(pet.id)
  const progressPct = percent(todayWater, waterGoal)
  const remaining = Math.max(0, waterGoal - todayWater)

  const trend7Days = getHydrationTrend7Days(pet.id)
  const maxChartMl = Math.max(waterGoal * 1.2, ...trend7Days.map((d) => d.amountMl), 250)

  const todayLogs = waterLogs
    .filter((w) => w.petId === pet.id && isToday(w.timestamp))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

  const handleQuickLogWater = (amountMl: number) => {
    if (!Number.isFinite(amountMl) || amountMl <= 0) return
    logWater(pet.id, Math.round(amountMl), selectedLogger)
    addToast(`Logged +${Math.round(amountMl)}ml water for ${pet.name}! 💧`, 'success')
  }

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = Number(customMl)
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 5000) {
      addToast('Please enter a valid water amount between 1 and 5000 ml.', 'warning')
      return
    }
    handleQuickLogWater(parsed)
    setCustomMl('')
  }

  // Chart SVG dimensions
  const svgWidth = 560
  const svgHeight = 220
  const pad = { top: 22, right: 20, bottom: 34, left: 48 }
  const plotW = svgWidth - pad.left - pad.right
  const plotH = svgHeight - pad.top - pad.bottom
  const goalY = pad.top + plotH - (waterGoal / maxChartMl) * plotH
  const slotW = plotW / trend7Days.length
  const barW = Math.min(34, slotW * 0.56)

  const hydrationTips =
    pet.species === 'cat'
      ? [
          {
            title: 'Cats prefer running water',
            desc: 'Consider a pet water fountain. In the wild, running water signals freshness to felines.',
          },
          {
            title: 'Separate water from food',
            desc: 'Cats instinctively avoid drinking right beside their food bowl to prevent cross-contamination.',
          },
          {
            title: 'Wet food hydration boost',
            desc: 'Quality wet food contains up to 75-80% moisture, significantly aiding feline kidney health.',
          },
          {
            title: 'Try ceramic or stainless bowls',
            desc: 'Plastic bowls can harbor bacteria and cause chin acne. Wide shallow dishes prevent whisker fatigue.',
          },
        ]
      : [
          {
            title: 'Hot tropical climate caution',
            desc: 'Philippine humidity increases dehydration risk. Always bring a travel water bottle on walks.',
          },
          {
            title: 'Fresh bowl every day',
            desc: 'Wash water bowls daily with pet-safe soap to stop biofilm slime and bacterial buildup.',
          },
          {
            title: 'After exercise cool-down',
            desc: 'Offer water in moderation right after heavy play or running, then refill fully once panting slows.',
          },
          {
            title: 'Flavor booster for picky drinkers',
            desc: 'Add a dash of unsalted bone broth (strictly no onion or garlic) to entice drinking.',
          },
        ]

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Conditional Shortfall / Target Achieved Alert */}
      {remaining > 0 ? (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300/70 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/50 px-5 py-4 text-sm text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle className="size-5 shrink-0 text-amber-700 dark:text-amber-300 mt-0.5 sm:mt-0" />
            <p className="font-medium">
              <strong>{pet.name}</strong> is{' '}
              <strong className="font-extrabold">{remaining}ml short</strong> of today&apos;s{' '}
              {waterGoal}ml hydration goal.
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-900/80 dark:text-amber-200/80 shrink-0">
            Use quick-log buttons below ↓
          </span>
        </div>
      ) : (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-300/70 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/50 px-5 py-4 text-sm text-emerald-950 dark:text-emerald-100"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <p className="font-semibold">
              {pet.name} hit today&apos;s {waterGoal}ml hydration target! ✓
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            Great hydration today
          </span>
        </div>
      )}

      {/* Top Banner, Progress & Direct Water Logger */}
      <div className="bg-card rounded-2xl shadow-xs border border-border p-5 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-50 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border border-cyan-100 dark:border-cyan-400/30">
              <Droplets className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
              Daily Hydration Goal: ~50 ml / kg
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              {pet.name}&apos;s Hydration Tracker
            </h2>
            <p className="text-sm text-muted-foreground max-w-xl">
              Based on {pet.name}&apos;s current weight of{' '}
              <span className="font-semibold text-foreground">{pet.weight} kg</span>, healthy daily water intake is roughly{' '}
              <span className="font-semibold text-foreground">{waterGoal} ml</span>.
            </p>
          </div>

          <div className="flex items-baseline md:flex-col md:items-end gap-2 bg-muted/80 p-4 rounded-xl border border-border">
            <div className="text-3xl sm:text-4xl font-extrabold text-foreground">
              <span className="text-cyan-700 dark:text-cyan-300">{todayWater}</span>
              <span className="text-muted-foreground text-xl font-normal"> / {waterGoal} ml</span>
            </div>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {progressPct}% Completed
            </div>
          </div>
        </div>

        {/* Accessible Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs font-semibold">
            <span className="text-muted-foreground">Hydration Progress</span>
            {remaining > 0 ? (
              <span className="text-cyan-700 dark:text-cyan-300 flex items-center gap-1 font-medium">
                <Droplets className="w-3.5 h-3.5" /> {remaining} ml remaining today
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Target achieved today!
              </span>
            )}
          </div>
          <div
            role="progressbar"
            aria-label={`${pet.name}'s daily hydration progress: ${progressPct}%`}
            aria-valuenow={Math.min(100, progressPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-4 bg-muted rounded-full overflow-hidden p-0.5 relative"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                progressPct >= 100
                  ? 'bg-linear-to-r from-teal-500 to-emerald-500'
                  : 'bg-linear-to-r from-cyan-400 to-sky-600'
              }`}
              style={{ width: `${Math.min(100, progressPct)}%` }}
            />
          </div>
        </div>

        {/* Direct Quick-Add Water Controls */}
        {canLogCare ? (
          <div className="pt-4 border-t border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground mr-1">
                Quick Log Water:
              </span>
              {[50, 100, 200, 250].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => handleQuickLogWater(ml)}
                  className="inline-flex items-center gap-1 rounded-xl border border-cyan-200 dark:border-cyan-500/30 bg-cyan-50/70 dark:bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-900 dark:text-cyan-200 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 transition cursor-pointer active:scale-95"
                >
                  <Droplets className="size-3.5 text-cyan-600 dark:text-cyan-300" />
                  <span>+{ml}ml</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {household.length > 1 && (
                <select
                  aria-label="Logged by Care Network member"
                  value={selectedLogger}
                  onChange={(e) => setSelectedLogger(e.target.value)}
                  className="rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-semibold text-foreground"
                >
                  {household.map((m) => (
                    <option key={m.id} value={m.name}>
                      by {m.name}
                    </option>
                  ))}
                </select>
              )}

              <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="5000"
                    step="5"
                    value={customMl}
                    onChange={(e) => setCustomMl(e.target.value)}
                    placeholder="Custom ml"
                    aria-label="Custom water amount in milliliters"
                    className="w-28 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground placeholder:text-muted-foreground focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-brand-sage px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-brand-sage/90 transition cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>Log ml</span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Viewer Role · Read-only hydration history for {pet.name}.</span>
          </div>
        )}
      </div>

      {/* 7-Day Hydration Trend Chart + Today's Log History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card rounded-2xl shadow-xs border border-border p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
              7-Day Hydration Trend
            </h3>
            <p className="text-xs text-muted-foreground">
              Daily water consumption compared against {pet.name}&apos;s {waterGoal} ml goal
            </p>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label={`7-day hydration trend bar chart for ${pet.name}. Daily goal is ${waterGoal} ml.`}
              className="w-full min-w-[360px] h-auto select-none"
            >
              {[0, Math.round(maxChartMl / 2), Math.round(maxChartMl)].map((val) => {
                const y = pad.top + plotH - (val / maxChartMl) * plotH
                return (
                  <g key={val}>
                    <line
                      x1={pad.left}
                      y1={y}
                      x2={svgWidth - pad.right}
                      y2={y}
                      className="stroke-border"
                      strokeWidth="1"
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-muted-foreground text-[10px] font-medium"
                    >
                      {val}ml
                    </text>
                  </g>
                )
              })}

              <line
                x1={pad.left}
                y1={goalY}
                x2={svgWidth - pad.right}
                y2={goalY}
                strokeDasharray="5 4"
                strokeWidth="1.5"
                className="stroke-emerald-600 dark:stroke-emerald-400"
              />
              <text
                x={svgWidth - pad.right}
                y={Math.max(12, goalY - 6)}
                textAnchor="end"
                className="fill-emerald-700 dark:fill-emerald-300 text-[10px] font-bold"
              >
                Goal: {waterGoal} ml
              </text>

              {trend7Days.map((day, idx) => {
                const barH = day.amountMl > 0 ? Math.max(6, (day.amountMl / maxChartMl) * plotH) : 4
                const x = pad.left + idx * slotW + (slotW - barW) / 2
                const y = pad.top + plotH - barH
                const metGoal = day.amountMl >= day.goalMl
                const isHovered = hoveredBarIndex === idx

                return (
                  <g
                    key={day.dateKey}
                    tabIndex={0}
                    role="button"
                    aria-label={`${day.label}: ${day.amountMl} ml of ${day.goalMl} ml goal`}
                    onMouseEnter={() => setHoveredBarIndex(idx)}
                    onMouseLeave={() => setHoveredBarIndex(null)}
                    onFocus={() => setHoveredBarIndex(idx)}
                    onBlur={() => setHoveredBarIndex(null)}
                    className="cursor-pointer outline-none"
                  >
                    <rect
                      x={x}
                      y={pad.top}
                      width={barW}
                      height={plotH}
                      rx={barW / 2}
                      className="fill-muted/50"
                    />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={barW / 2}
                      className={`transition-all duration-300 ${
                        day.amountMl === 0
                          ? 'fill-muted-foreground/25'
                          : metGoal
                            ? 'fill-emerald-500 dark:fill-emerald-400'
                            : 'fill-cyan-500 dark:fill-cyan-400'
                      } ${isHovered ? 'opacity-100' : 'opacity-90'}`}
                    />
                    <text
                      x={x + barW / 2}
                      y={svgHeight - 10}
                      textAnchor="middle"
                      className={`text-[11px] font-semibold ${
                        idx === trend7Days.length - 1
                          ? 'fill-foreground font-bold'
                          : 'fill-muted-foreground'
                      }`}
                    >
                      {day.label}
                    </text>

                    {isHovered && (
                      <g
                        transform={`translate(${Math.min(svgWidth - 135, Math.max(pad.left, x - 34))}, ${Math.max(4, y - 34)})`}
                      >
                        <rect
                          width="120"
                          height="26"
                          rx="8"
                          className="fill-stone-900 dark:fill-slate-100"
                        />
                        <text
                          x="60"
                          y="17"
                          textAnchor="middle"
                          className="fill-white dark:fill-stone-950 text-[11px] font-bold"
                        >
                          {day.label}: {day.amountMl} ml
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}
            </svg>
          </div>
        </div>

        {/* Today's Log History */}
        <div className="bg-card rounded-2xl shadow-xs border border-border p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" />
                Today&apos;s Water Logs
              </h3>
              <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                {todayLogs.length} entries
              </span>
            </div>

            {todayLogs.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground space-y-2">
                <Droplets className="w-8 h-8 mx-auto stroke-1 text-muted-foreground/60" />
                <p className="text-xs">
                  No water logged for {pet.name} yet today. Use the quick-log buttons above to record hydration.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {todayLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-background hover:bg-muted/80 transition-colors text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-full bg-cyan-100 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                        <Droplets className="w-3 h-3" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-semibold text-foreground">+{log.amount} ml</span>
                        {log.loggedBy && (
                          <span className="ml-1.5 text-[11px] text-muted-foreground">
                            by {log.loggedBy}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-muted-foreground shrink-0">{formatTime(log.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 mt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Today:</span>
            <span className="font-bold text-foreground">{todayWater} ml</span>
          </div>
        </div>
      </div>

      {/* Hydration Tips Section */}
      <div className="bg-linear-to-br from-background to-muted rounded-2xl border border-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-foreground">
            <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-300" />
            <h3 className="text-base font-bold">
              Hydration Tips for {pet.species === 'cat' ? 'Cats' : 'Dogs'}
            </h3>
          </div>
          <span className="text-xs font-semibold text-muted-foreground bg-card px-2.5 py-1 rounded-full border border-border">
            Species: {pet.species}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {hydrationTips.map((tip, idx) => (
            <div
              key={idx}
              className="bg-card p-4 rounded-xl border border-border shadow-2xs space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                <Info className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
                <span>{tip.title}</span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">{tip.desc}</p>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-700 text-sm leading-relaxed text-amber-900 dark:text-amber-100">
          <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">How to check for dehydration:</span> Gently pinch the skin
            at the back of {pet.name}&apos;s neck (skin turgor test). In well-hydrated pets, it snaps right back. If it
            tent-folds or returns slowly, or if gums feel sticky or dry, provide fresh water immediately and consult your vet.
          </div>
        </div>
      </div>
    </div>
  )
}
