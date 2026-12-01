import { useState, useEffect, useCallback } from 'react'
import { X, ArrowLeft, ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const TOUR_STORAGE_PREFIX = 'animeal_tour_completed_'

interface TourStep {
  stepNumber: number
  targetId: string
  badge: string
  title: string
  description: string
  primaryButtonText: string
  bannerBg: string
  arrowFillClass: string
  renderHeaderGraphic: () => React.ReactNode
}

const TOUR_STEPS: TourStep[] = [
  // ── Step 1/5: Explore Tools ──
  {
    stepNumber: 1,
    targetId: 'tour-explore-tools',
    badge: 'Explore Tools',
    title: 'Meet Explore Tools, your pet care suite',
    description:
      'All our scientific nutrition tools in one place. Estimate daily calorie budgets with RER, scan food packaging labels, and compare local brands by cost-per-calorie.',
    primaryButtonText: 'Show Me Around',
    bannerBg: 'bg-[#edf7f0] dark:bg-[#10261e]',
    arrowFillClass: 'bg-[#edf7f0] dark:bg-[#10261e]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-2 bg-[#1b4332] p-3 text-white">
          <div className="flex size-7 items-center justify-center rounded-lg bg-white/15 text-sm animate-tour-float">
            🍲
          </div>
          <div className="flex size-7 items-center justify-center rounded-lg bg-white/15 text-sm animate-tour-pulse">
            📷
          </div>
          <div className="flex size-7 items-center justify-center rounded-lg bg-white/15 text-sm animate-tour-float">
            📖
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-4 text-left text-xs">
          <div className="flex items-center gap-2 font-bold text-emerald-950 dark:text-emerald-200">
            <span className="text-emerald-600 dark:text-emerald-400">✓</span> Meal Tracker &amp; RER
          </div>
          <div className="flex items-center gap-2 font-bold text-emerald-950 dark:text-emerald-200">
            <span className="text-emerald-600 dark:text-emerald-400">✓</span> AI Food Label Scanner
          </div>
          <div className="flex items-center gap-2 font-bold text-emerald-950 dark:text-emerald-200">
            <span className="text-emerald-600 dark:text-emerald-400">✓</span> Philippine Food Library
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 2/5: Care Schedule ──
  {
    stepNumber: 2,
    targetId: 'tour-care-schedule',
    badge: 'Care Schedule',
    title: 'Stay on top of meals, meds & checkups',
    description:
      'Keep track of daily feeding times, upcoming veterinary checkups, vaccination boosters, and deworming schedules in one synchronized calendar.',
    primaryButtonText: 'Next',
    bannerBg: 'bg-[#fef7e6] dark:bg-[#271d0e]',
    arrowFillClass: 'bg-[#fef7e6] dark:bg-[#271d0e]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#92400e] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-lg bg-white/15 text-base animate-tour-float">
            📅
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-amber-200">Alerts</span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 text-left text-xs">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/90 dark:bg-[#1a1610] px-2.5 py-1.5 shadow-2xs border border-amber-200/70 dark:border-amber-500/25">
            <span className="font-bold text-amber-950 dark:text-amber-200 truncate">⏰ 7:30 AM Breakfast</span>
            <span className="shrink-0 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">Done ✓</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-100/80 dark:bg-amber-500/15 px-2.5 py-1.5">
            <span className="font-semibold text-amber-950 dark:text-amber-200 truncate">💊 Deworming</span>
            <span className="shrink-0 text-[10px] text-amber-800 dark:text-amber-300 font-bold">In 5 days</span>
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 3/5: Shared Household ──
  {
    stepNumber: 3,
    targetId: 'tour-household',
    badge: 'Household',
    title: 'Coordinate care with your family',
    description:
      'Prevent duplicate feedings! Add family members or pet sitters to your household so one-tap "Napakain ako" logs keep everyone on the same page.',
    primaryButtonText: 'Next',
    bannerBg: 'bg-[#eef6f6] dark:bg-[#0f2525]',
    arrowFillClass: 'bg-[#eef6f6] dark:bg-[#0f2525]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#164040] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-lg bg-white/15 text-base animate-tour-float">
            👨‍👩‍👧‍👦
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-teal-200">Family</span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 text-left text-xs">
          <div className="flex items-center gap-2 font-bold text-teal-950 dark:text-teal-100">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-[10px] text-emerald-800 dark:text-emerald-300 animate-tour-pulse">
              ✓
            </span>
            Mommy logged breakfast at 7:30 AM
          </div>
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
            🔔 No more accidental double meals!
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 4/5: Find Vets ──
  {
    stepNumber: 4,
    targetId: 'tour-find-vets',
    badge: 'Find Vets',
    title: 'Locate nearby veterinary clinics fast',
    description:
      'Discover trusted veterinary clinics and 24/7 emergency hospitals near you with live distance sorting, contact numbers, and one-tap directions.',
    primaryButtonText: 'Next',
    bannerBg: 'bg-[#eef5ff] dark:bg-[#101e30]',
    arrowFillClass: 'bg-[#eef5ff] dark:bg-[#101e30]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#0369a1] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-lg bg-white/15 text-base animate-tour-pulse">
            🏥
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-sky-200">GPS Map</span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 text-left text-xs">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/90 dark:bg-[#15263b] px-2.5 py-1.5 border border-sky-200/70 dark:border-sky-500/25">
            <span className="font-bold text-sky-950 dark:text-sky-100 truncate">📍 Closest Vet Clinic</span>
            <span className="shrink-0 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">1.2 km</span>
          </div>
          <div className="rounded-lg bg-rose-50 dark:bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 dark:text-rose-300 border border-rose-200/60 dark:border-rose-500/25">
            🚨 24/7 Emergency &amp; directions ready
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 5/5: Ask Mealie AI ──
  {
    stepNumber: 5,
    targetId: 'tour-ask-mealie',
    badge: 'Ask Mealie AI',
    title: 'Meet Ask Mealie, your 24/7 AI pet assistant',
    description:
      'Have questions about toxic human foods, portion sizes, or sensitive stomachs? Chat anytime with Mealie for instant English & Taglish guidance.',
    primaryButtonText: 'Get Started',
    bannerBg: 'bg-[#f6effc] dark:bg-[#22142b]',
    arrowFillClass: 'bg-[#f6effc] dark:bg-[#22142b]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#4a154b] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-full bg-white/15 text-base animate-tour-float">
            🐾
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-purple-200">AI Care</span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-1.5 p-3.5 text-left text-xs">
          <div className="rounded-lg bg-white/90 dark:bg-[#1a1321] px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground border border-purple-200/70 dark:border-purple-500/25">
            &quot;Pwede ba ang sibuyas sa aso?&quot;
          </div>
          <div className="rounded-lg bg-purple-100/90 dark:bg-purple-500/20 px-2.5 py-1.5 text-[11px] font-bold text-purple-950 dark:text-purple-200">
            Mealie: Never! Onions &amp; garlic are toxic.
          </div>
        </div>
      </div>
    ),
  },
]

export default function NewUserTourModal() {
  const { isLoggedIn, user } = useAuth()
  const userId = user?.id ?? null
  const [isOpen, setIsOpen] = useState(false)
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null)

  const updateTargetGeometry = useCallback(() => {
    const step = TOUR_STEPS[currentStepIndex]
    if (!step) return

    const targetEl = document.getElementById(step.targetId)
    if (targetEl) {
      const rect = targetEl.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setTargetRect(rect)
        return
      }
    }
    setTargetRect(null)
  }, [currentStepIndex])

  // Auto-open tour once for newly signed-up / first-time users
  useEffect(() => {
    if (!isLoggedIn || !userId) return

    const storageKey = `${TOUR_STORAGE_PREFIX}${userId}`
    const hasSeenTour = localStorage.getItem(storageKey)

    if (hasSeenTour !== 'true') {
      const timer = setTimeout(() => {
        setIsOpen(true)
        setCurrentStepIndex(0)
      }, 650)
      return () => clearTimeout(timer)
    }
  }, [isLoggedIn, userId])

  // Support manual replay from Navbar / Help Center
  useEffect(() => {
    function handleOpenTour() {
      setCurrentStepIndex(0)
      setIsOpen(true)
    }

    window.addEventListener('open-animeal-tour', handleOpenTour)
    return () => window.removeEventListener('open-animeal-tour', handleOpenTour)
  }, [])

  const markTourCompleted = useCallback(() => {
    if (userId) {
      localStorage.setItem(`${TOUR_STORAGE_PREFIX}${userId}`, 'true')
    }
    localStorage.setItem('animeal_tour_completed', 'true')
    setIsOpen(false)
  }, [userId])

  // Keep spotlight & arrow anchored to target element on step change, resize, or scroll
  useEffect(() => {
    if (!isOpen) return

    const rafId = window.requestAnimationFrame(updateTargetGeometry)

    window.addEventListener('resize', updateTargetGeometry)
    window.addEventListener('scroll', updateTargetGeometry, true)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', updateTargetGeometry)
      window.removeEventListener('scroll', updateTargetGeometry, true)
    }
  }, [isOpen, updateTargetGeometry])

  // Keyboard navigation (Escape to skip, Left/Right arrows to step)
  useEffect(() => {
    if (!isOpen) return

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        markTourCompleted()
      } else if (e.key === 'ArrowRight') {
        setCurrentStepIndex((prev) => {
          if (prev < TOUR_STEPS.length - 1) return prev + 1
          markTourCompleted()
          return prev
        })
      } else if (e.key === 'ArrowLeft') {
        setCurrentStepIndex((prev) => Math.max(0, prev - 1))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, markTourCompleted])

  const handleNext = () => {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1)
    } else {
      markTourCompleted()
    }
  }

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1)
    }
  }

  if (!isOpen) return null

  const step = TOUR_STEPS[currentStepIndex]
  const totalSteps = TOUR_STEPS.length
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800
  const cardWidth = Math.min(410, viewportWidth - 32)
  const hasAnchor = Boolean(targetRect)
  const isBottomTarget = Boolean(targetRect && targetRect.top > viewportHeight * 0.6)

  // Compute anchored popover coordinates above (bottom targets) or below (navbar targets)
  let popoverLeft = Math.max(16, (viewportWidth - cardWidth) / 2)
  let popoverTop = 92
  let popoverBottom = 24
  let arrowOffsetLeft = cardWidth / 2

  if (targetRect) {
    const targetCenterX = targetRect.left + targetRect.width / 2
    const idealLeft = targetCenterX - cardWidth / 2
    const minLeft = 16
    const maxLeft = Math.max(minLeft, viewportWidth - cardWidth - 16)
    popoverLeft = Math.max(minLeft, Math.min(idealLeft, maxLeft))
    popoverTop = targetRect.bottom + 18
    popoverBottom = Math.max(20, viewportHeight - targetRect.top + 18)
    arrowOffsetLeft = Math.max(28, Math.min(targetCenterX - popoverLeft, cardWidth - 28))
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="animeal-tour-title"
      className="fixed inset-0 z-90 font-sans"
    >
      {/* ── 1. Dimmed Backdrop / Spotlight Cutout ── */}
      {hasAnchor && targetRect ? (
        <>
          {/* Click-outside capture layer */}
          <div
            className="fixed inset-0 z-90"
            onClick={markTourCompleted}
            aria-hidden="true"
          />
          {/* Crisp spotlight hole around the real navbar feature */}
          <div
            style={{
              position: 'fixed',
              top: targetRect.top - 6,
              left: targetRect.left - 10,
              width: targetRect.width + 20,
              height: targetRect.height + 12,
              boxShadow: '0 0 0 9999px rgba(4, 12, 12, 0.62)',
            }}
            className="pointer-events-none z-95 rounded-xl border-2 border-emerald-400 ring-4 ring-emerald-400/25 transition-all duration-300"
          />
        </>
      ) : (
        <div
          className="fixed inset-0 z-90 bg-black/60 backdrop-blur-xs transition-opacity duration-300"
          onClick={markTourCompleted}
          aria-hidden="true"
        />
      )}

      {/* ── 2. Anchored Popover Wrapper (no overflow clip so the pointer arrow stays visible) ── */}
      <div
        style={
          hasAnchor
            ? isBottomTarget
              ? {
                  position: 'fixed',
                  bottom: `${popoverBottom}px`,
                  left: `${popoverLeft}px`,
                  width: `${cardWidth}px`,
                }
              : {
                  position: 'fixed',
                  top: `${popoverTop}px`,
                  left: `${popoverLeft}px`,
                  width: `${cardWidth}px`,
                }
            : {
                width: `${cardWidth}px`,
              }
        }
        className={`z-100 transition-all duration-300 ${
          hasAnchor
            ? ''
            : 'fixed bottom-6 left-1/2 -translate-x-1/2'
        }`}
      >
        {/* Directional Pointer Arrow / Beak pointing toward the highlighted feature */}
        {hasAnchor && !isBottomTarget && (
          <div
            style={{ left: `${arrowOffsetLeft}px` }}
            className={`pointer-events-none absolute -top-2 z-20 size-4 -translate-x-1/2 rotate-45 border-t border-l border-border/90 dark:border-emerald-500/40 ${step.arrowFillClass}`}
            aria-hidden="true"
          />
        )}
        {hasAnchor && isBottomTarget && (
          <div
            style={{ left: `${arrowOffsetLeft}px` }}
            className="pointer-events-none absolute -bottom-2 z-20 size-4 -translate-x-1/2 rotate-45 border-r border-b border-border/90 dark:border-emerald-500/40 bg-card"
            aria-hidden="true"
          />
        )}

        {/* Inner Card with rounded corners & shadow */}
        <div className="relative overflow-hidden rounded-2xl border border-border/90 dark:border-emerald-500/30 bg-card shadow-2xl ring-1 ring-black/10">
          {/* ── Top Graphic Header Banner ── */}
          <div key={step.targetId} className={`relative h-28 w-full border-b border-border/80 ${step.bannerBg}`}>
            <button
              type="button"
              onClick={markTourCompleted}
              className="absolute top-2.5 right-2.5 z-10 flex size-7 items-center justify-center rounded-full bg-black/10 dark:bg-white/10 hover:bg-black/20 dark:hover:bg-white/20 text-foreground/75 dark:text-slate-200 transition cursor-pointer"
              title="Close Tour"
              aria-label="Close Tour"
            >
              <X className="size-4" />
            </button>

            {step.renderHeaderGraphic()}
          </div>

          {/* ── Content Body ── */}
          <div className="p-5 text-left">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-full bg-brand-sage/15 px-2.5 py-0.5 text-[11px] font-bold text-brand-accent">
                {step.badge}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs font-bold text-foreground">
                {step.stepNumber} / {totalSteps}
              </span>
            </div>

            <h3
              id="animeal-tour-title"
              className="font-display text-lg font-bold text-foreground tracking-tight leading-snug"
            >
              {step.title}
            </h3>

            <p className="mt-2 text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
              {step.description}
            </p>

            {/* Stretched Pill Step Indicators (Accessible) */}
            <nav className="mt-4 flex items-center gap-1.5" aria-label="Onboarding tour steps">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.targetId}
                  type="button"
                  onClick={() => setCurrentStepIndex(idx)}
                  aria-label={`Go to step ${idx + 1} of ${totalSteps}: ${s.badge}`}
                  aria-current={idx === currentStepIndex ? 'step' : undefined}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage ${
                    idx === currentStepIndex
                      ? 'w-8 bg-brand-sage'
                      : idx < currentStepIndex
                        ? 'w-3 bg-brand-sage/55 hover:bg-brand-sage/75'
                        : 'w-2 bg-foreground/20 hover:bg-foreground/40'
                  }`}
                />
              ))}
            </nav>

            {/* ── Action Footer ── */}
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-4">
              {/* Left: Skip button */}
              <button
                type="button"
                onClick={markTourCompleted}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer"
              >
                Skip
              </button>

              {/* Right: Back + Next / Get Started */}
              <div className="flex items-center gap-2">
                {currentStepIndex > 0 && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-muted transition cursor-pointer"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Back</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-sage hover:bg-brand-sage/90 text-white px-4 py-2 text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer"
                >
                  <span>{step.primaryButtonText}</span>
                  {currentStepIndex < totalSteps - 1 && <ArrowRight className="size-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
