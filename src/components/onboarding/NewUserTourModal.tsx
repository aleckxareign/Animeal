import { useState, useEffect, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  X,
  ArrowLeft,
  ArrowRight,
  Utensils,
  ScanLine,
  BookOpen,
  CalendarCheck2,
  Clock,
  ShieldCheck,
  Users,
  Check,
  Bell,
  MapPin,
  Stethoscope,
  Sparkles,
  Rocket,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const TOUR_STORAGE_PREFIX = 'animeal_tour_completed_'

interface RectSnapshot {
  top: number
  left: number
  width: number
  height: number
  right: number
  bottom: number
}

interface TourStep {
  stepNumber: number
  targetId: string
  badge: string
  badgeClass: string
  title: string
  description: string
  primaryButtonText: string
  spotlightShape: 'pill' | 'circle'
  preferredPlacement?: 'top' | 'bottom'
  bannerBg: string
  arrowFillClass: string
  renderHeaderGraphic: () => React.ReactNode
}

const TOUR_STEPS: TourStep[] = [
  // ── Step 1/6: Explore Tools ──
  {
    stepNumber: 1,
    targetId: 'tour-explore-tools',
    badge: 'Explore Tools',
    badgeClass: 'bg-emerald-500/12 text-brand-accent dark:text-emerald-300',
    title: 'Meet Explore Tools, your pet care suite',
    description:
      'All our scientific nutrition tools in one place. Estimate daily calorie budgets with RER, scan food packaging labels, and compare local brands by cost per calorie.',
    primaryButtonText: 'Show Me Around',
    spotlightShape: 'pill',
    preferredPlacement: 'bottom',
    bannerBg: 'bg-[#eef6f0] dark:bg-[#10241d]',
    arrowFillClass: 'bg-[#eef6f0] dark:bg-[#10241d]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-2 bg-[#164040] p-3 text-white">
          <div className="flex size-7 items-center justify-center rounded-lg bg-white/12 text-emerald-200 animate-tour-float">
            <Utensils className="size-3.5" strokeWidth={2.2} />
          </div>
          <div className="flex size-7 items-center justify-center rounded-lg bg-white/12 text-emerald-200 animate-tour-pulse">
            <ScanLine className="size-3.5" strokeWidth={2.2} />
          </div>
          <div className="flex size-7 items-center justify-center rounded-lg bg-white/12 text-emerald-200 animate-tour-float">
            <BookOpen className="size-3.5" strokeWidth={2.2} />
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-4 pr-10 text-left text-xs">
          <div className="flex items-center gap-2 font-bold text-[#164040] dark:text-emerald-100">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-sage/15 text-brand-accent dark:text-emerald-300">
              <Check className="size-2.5" strokeWidth={3} />
            </span>
            <span>Meal Tracker &amp; RER</span>
          </div>
          <div className="flex items-center gap-2 font-bold text-[#164040] dark:text-emerald-100">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-sage/15 text-brand-accent dark:text-emerald-300">
              <Check className="size-2.5" strokeWidth={3} />
            </span>
            <span>AI Food Label Scanner</span>
          </div>
          <div className="flex items-center gap-2 font-bold text-[#164040] dark:text-emerald-100">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-sage/15 text-brand-accent dark:text-emerald-300">
              <Check className="size-2.5" strokeWidth={3} />
            </span>
            <span>Philippine Food Library</span>
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 2/6: Care Schedule ──
  {
    stepNumber: 2,
    targetId: 'tour-care-schedule',
    badge: 'Care Schedule',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    title: 'Stay on top of meals, meds & checkups',
    description:
      'Keep track of daily feeding times, upcoming veterinary checkups, vaccination boosters, and deworming schedules in one synchronized calendar.',
    primaryButtonText: 'Next',
    spotlightShape: 'pill',
    preferredPlacement: 'bottom',
    bannerBg: 'bg-[#fbf5ea] dark:bg-[#241c10]',
    arrowFillClass: 'bg-[#fbf5ea] dark:bg-[#241c10]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#7c4a15] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-xl bg-white/15 text-amber-100 animate-tour-float">
            <CalendarCheck2 className="size-4" strokeWidth={2.2} />
          </div>
          <span className="text-[9px] font-bold tracking-wider uppercase text-amber-100/90">
            Alerts
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 pr-10 text-left text-xs">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/95 dark:bg-[#1a150e] px-2.5 py-1.5 shadow-2xs border border-amber-200/70 dark:border-amber-500/25">
            <span className="flex items-center gap-1.5 font-bold text-foreground dark:text-amber-100 truncate">
              <Clock className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />
              7:30 AM Breakfast
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
              Done <Check className="size-2.5" strokeWidth={3} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-100/75 dark:bg-amber-500/15 px-2.5 py-1.5 border border-amber-200/50 dark:border-amber-500/20">
            <span className="flex items-center gap-1.5 font-semibold text-amber-950 dark:text-amber-200 truncate">
              <ShieldCheck className="size-3 shrink-0 text-amber-700 dark:text-amber-300" />
              Deworming Booster
            </span>
            <span className="shrink-0 text-[10px] text-amber-800 dark:text-amber-300 font-bold">
              In 5 days
            </span>
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 3/6: Care Network ──
  {
    stepNumber: 3,
    targetId: 'tour-household',
    badge: 'Care Network',
    badgeClass: 'bg-teal-500/12 text-[#164040] dark:text-teal-300',
    title: 'Coordinate in your Care Network',
    description:
      "Bring everyone involved in your pet's care together. Invite members, share invitation codes, manage roles, and keep every feeding and health update synced.",
    primaryButtonText: 'Next',
    spotlightShape: 'pill',
    preferredPlacement: 'bottom',
    bannerBg: 'bg-[#edf5f5] dark:bg-[#0e2323]',
    arrowFillClass: 'bg-[#edf5f5] dark:bg-[#0e2323]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#164040] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-xl bg-white/15 text-teal-100 animate-tour-float">
            <Users className="size-4" strokeWidth={2.2} />
          </div>
          <span className="text-[9px] font-bold tracking-wider uppercase text-teal-100/90">
            Family
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 pr-10 text-left text-xs">
          <div className="flex items-center gap-2 font-bold text-[#164040] dark:text-teal-100">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 animate-tour-pulse">
              <Check className="size-3" strokeWidth={2.8} />
            </span>
            <span className="leading-snug">Mommy logged breakfast at 7:30 AM</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-white/90 dark:bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 border border-emerald-200/70 dark:border-emerald-500/25">
            <Bell className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>No more accidental double meals!</span>
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 4/6: Find Vets ──
  {
    stepNumber: 4,
    targetId: 'tour-find-vets',
    badge: 'Find Vets',
    badgeClass: 'bg-sky-500/12 text-sky-800 dark:text-sky-300',
    title: 'Locate nearby veterinary clinics fast',
    description:
      'Discover trusted veterinary clinics and 24/7 emergency hospitals near you with live distance sorting, contact numbers, and one-tap directions.',
    primaryButtonText: 'Next',
    spotlightShape: 'pill',
    preferredPlacement: 'bottom',
    bannerBg: 'bg-[#eef5fb] dark:bg-[#101e2e]',
    arrowFillClass: 'bg-[#eef5fb] dark:bg-[#101e2e]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#0e5273] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-xl bg-white/15 text-sky-100 animate-tour-pulse">
            <Stethoscope className="size-4" strokeWidth={2.2} />
          </div>
          <span className="text-[9px] font-bold tracking-wider uppercase text-sky-100/90">
            GPS Map
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 pr-10 text-left text-xs">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/95 dark:bg-[#152538] px-2.5 py-1.5 border border-sky-200/70 dark:border-sky-500/25">
            <span className="flex items-center gap-1.5 font-bold text-sky-950 dark:text-sky-100 truncate">
              <MapPin className="size-3 shrink-0 text-sky-600 dark:text-sky-400" />
              Closest Vet Clinic
            </span>
            <span className="shrink-0 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
              1.2 km
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 dark:text-rose-200 border border-rose-200/60 dark:border-rose-500/25">
            <ShieldCheck className="size-3 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>24/7 emergency &amp; directions ready</span>
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 5/6: Ask Mealie AI ──
  {
    stepNumber: 5,
    targetId: 'tour-ask-mealie',
    badge: 'Ask Mealie AI',
    badgeClass: 'bg-purple-500/12 text-purple-800 dark:text-purple-300',
    title: 'Meet Ask Mealie, your 24/7 AI pet assistant',
    description:
      'Have questions about toxic human foods, portion sizes, or sensitive stomachs? Chat anytime with Mealie for instant English & Taglish guidance.',
    primaryButtonText: 'Next',
    spotlightShape: 'circle',
    preferredPlacement: 'top',
    bannerBg: 'bg-[#f5effa] dark:bg-[#21152b]',
    arrowFillClass: 'bg-[#f5effa] dark:bg-[#21152b]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#4a154b] p-3 text-white">
          <div className="flex size-9 items-center justify-center rounded-full bg-brand-cream ring-2 ring-white/25 animate-tour-float">
            <img
              src="/images/logo-only.svg"
              alt="Mealie AI"
              className="size-6 object-contain"
            />
          </div>
          <span className="text-[9px] font-bold tracking-wider uppercase text-purple-200">
            AI Care
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-1.5 p-3.5 pr-10 text-left text-xs">
          <div className="rounded-xl bg-white/95 dark:bg-[#1a1321] px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground border border-purple-200/70 dark:border-purple-500/25">
            &quot;Pwede ba ang sibuyas sa aso?&quot;
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-purple-100/90 dark:bg-purple-500/20 px-2.5 py-1.5 text-[11px] font-bold text-purple-950 dark:text-purple-200">
            <Sparkles className="size-3 shrink-0 text-purple-600 dark:text-purple-300" />
            <span>Mealie: Never! Onions &amp; garlic are toxic.</span>
          </div>
        </div>
      </div>
    ),
  },

  // ── Step 6/6: Get Started Free ──
  {
    stepNumber: 6,
    targetId: 'tour-get-started',
    badge: 'Start Here',
    badgeClass: 'bg-brand-sage/15 text-brand-accent dark:text-emerald-300',
    title: "Ready? Start your pet's care plan",
    description:
      'Tap "Get Started Free" to set up your pet\'s daily calorie target, log meals, and keep your whole household in sync.',
    primaryButtonText: 'Get Started Free',
    spotlightShape: 'pill',
    preferredPlacement: 'top',
    bannerBg: 'bg-[#eef6f0] dark:bg-[#10241d]',
    arrowFillClass: 'bg-[#eef6f0] dark:bg-[#10241d]',
    renderHeaderGraphic: () => (
      <div className="flex h-full w-full items-stretch animate-tour-slide">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 bg-[#164040] p-3 text-white">
          <div className="flex size-8 items-center justify-center rounded-xl bg-white/15 text-emerald-200 animate-tour-float">
            <Rocket className="size-4" strokeWidth={2.2} />
          </div>
          <span className="text-[9px] font-bold tracking-wider uppercase text-emerald-200/90">
            Ready
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-3.5 pr-10 text-left text-xs">
          <div className="flex items-center gap-1.5 font-bold text-[#164040] dark:text-emerald-100">
            <Sparkles className="size-3.5 shrink-0 text-brand-sage dark:text-emerald-400 animate-tour-pulse" />
            <span>Your personalized care workspace awaits</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-white/95 dark:bg-[#152d25] border border-emerald-200/80 dark:border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-[#164040] dark:text-emerald-200">
              Daily RER
            </span>
            <span className="rounded-full bg-white/95 dark:bg-[#152d25] border border-emerald-200/80 dark:border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-[#164040] dark:text-emerald-200">
              Meal Logs
            </span>
            <span className="rounded-full bg-white/95 dark:bg-[#152d25] border border-emerald-200/80 dark:border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-[#164040] dark:text-emerald-200">
              Hydration
            </span>
          </div>
        </div>
      </div>
    ),
  },
]

export default function NewUserTourModal() {
  const { isLoggedIn, user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const userId = user?.id ?? null
  const [isOpen, setIsOpen] = useState(false)
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<RectSnapshot | null>(null)
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))

  const updateTargetGeometry = useCallback(() => {
    if (typeof window !== 'undefined') {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      })
    }

    const step = TOUR_STEPS[currentStepIndex]
    if (!step) return

    const targetEl = document.getElementById(step.targetId)
    if (targetEl) {
      const rect = targetEl.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setTargetRect({
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        })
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

  const completeAndLaunch = useCallback(() => {
    markTourCompleted()
    navigate('/meal-tracker')
  }, [markTourCompleted, navigate])

  // Keep spotlight & arrow anchored accurately to the target element
  useEffect(() => {
    if (!isOpen) return

    const step = TOUR_STEPS[currentStepIndex]
    if (!step) return

    if (step.targetId === 'tour-get-started' && pathname !== '/') {
      navigate('/')
    }

    let cancelled = false

    const syncGeometry = () => {
      if (cancelled) return
      updateTargetGeometry()
    }

    const rafId = window.requestAnimationFrame(() => {
      syncGeometry()
      if (step.targetId === 'tour-get-started') {
        const el = document.getElementById(step.targetId)
        if (el) {
          const rect = el.getBoundingClientRect()
          if (rect.top < 96 || rect.bottom > window.innerHeight - 60) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }
      }
    })

    const settleFast = window.setTimeout(syncGeometry, 180)
    const settleLate = window.setTimeout(syncGeometry, 450)

    window.addEventListener('resize', syncGeometry)
    window.addEventListener('scroll', syncGeometry, true)

    const targetEl = document.getElementById(step.targetId)
    const headerEl = targetEl?.closest('header') ?? document.querySelector('header')

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncGeometry())
        : null
    if (ro) {
      if (targetEl) ro.observe(targetEl)
      if (headerEl) ro.observe(headerEl)
      ro.observe(document.body)
    }

    const mo =
      typeof MutationObserver !== 'undefined' && headerEl
        ? new MutationObserver(() => syncGeometry())
        : null
    if (mo && headerEl) {
      mo.observe(headerEl, { childList: true, subtree: true })
    }

    document.fonts?.ready.then(() => {
      if (!cancelled) syncGeometry()
    })

    return () => {
      cancelled = true
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(settleFast)
      window.clearTimeout(settleLate)
      window.removeEventListener('resize', syncGeometry)
      window.removeEventListener('scroll', syncGeometry, true)
      ro?.disconnect()
      mo?.disconnect()
    }
  }, [isOpen, currentStepIndex, pathname, navigate, updateTargetGeometry])

  // Keyboard navigation (Escape to skip, Left/Right arrows to step)
  useEffect(() => {
    if (!isOpen) return

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        markTourCompleted()
      } else if (e.key === 'ArrowRight') {
        if (currentStepIndex < TOUR_STEPS.length - 1) {
          setCurrentStepIndex((prev) => prev + 1)
        } else {
          markTourCompleted()
        }
      } else if (e.key === 'ArrowLeft') {
        setCurrentStepIndex((prev) => Math.max(0, prev - 1))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, currentStepIndex, markTourCompleted])

  const handleNext = () => {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1)
    } else {
      completeAndLaunch()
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
  const isFinalStep = currentStepIndex === totalSteps - 1
  const viewportWidth = viewportSize.width
  const viewportHeight = viewportSize.height
  const cardWidth = Math.min(410, viewportWidth - 32)
  const hasAnchor = Boolean(targetRect)

  // Smart vertical placement & pointer arrow calculation
  const estCardHeight = 315
  const padX = step.spotlightShape === 'circle' ? 6 : 6
  const padY = step.spotlightShape === 'circle' ? 6 : 4
  let placeAbove = false
  let popoverLeft = Math.max(16, (viewportWidth - cardWidth) / 2)
  let popoverTop = 92
  let popoverBottom = 24
  let arrowOffsetLeft = cardWidth / 2

  if (targetRect) {
    const spaceAbove = targetRect.top - 16
    const spaceBelow = viewportHeight - targetRect.bottom - 16

    if (step.preferredPlacement === 'top' && spaceAbove >= 260) {
      placeAbove = true
    } else if (targetRect.top > viewportHeight * 0.55) {
      placeAbove = true
    } else if (spaceBelow < estCardHeight && spaceAbove > spaceBelow) {
      placeAbove = true
    }

    const targetCenterX = targetRect.left + targetRect.width / 2
    const idealLeft = targetCenterX - cardWidth / 2
    const minLeft = 16
    const maxLeft = Math.max(minLeft, viewportWidth - cardWidth - 16)
    popoverLeft = Math.max(minLeft, Math.min(idealLeft, maxLeft))
    popoverTop = Math.min(targetRect.bottom + 16, Math.max(16, viewportHeight - estCardHeight - 16))
    popoverBottom = Math.max(20, viewportHeight - targetRect.top + 16)
    arrowOffsetLeft = Math.max(26, Math.min(targetCenterX - popoverLeft, cardWidth - 26))
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="animeal-tour-title"
      className="fixed inset-0 z-[90] font-sans"
    >
      {/* ── 1. Dimmed Backdrop / Spotlight Cutout ── */}
      {hasAnchor && targetRect ? (
        <>
          <div
            className="fixed inset-0 z-[90]"
            onClick={markTourCompleted}
            aria-hidden="true"
          />
          <div
            style={{
              position: 'fixed',
              top: targetRect.top - padY,
              left: targetRect.left - padX,
              width: targetRect.width + padX * 2,
              height: targetRect.height + padY * 2,
              boxShadow: '0 0 0 9999px rgba(4, 16, 16, 0.64)',
            }}
            className="pointer-events-none z-[95] rounded-full border-2 border-emerald-400 ring-4 ring-emerald-400/25 transition-all duration-300"
          />
        </>
      ) : (
        <div
          className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs transition-opacity duration-300"
          onClick={markTourCompleted}
          aria-hidden="true"
        />
      )}

      {/* ── 2. Anchored Popover Card ── */}
      <div
        style={
          hasAnchor
            ? placeAbove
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
        className={`z-[100] transition-all duration-300 ${
          hasAnchor ? '' : 'fixed bottom-6 left-1/2 -translate-x-1/2'
        }`}
      >
        {/* Directional Pointer Arrow */}
        {hasAnchor && !placeAbove && (
          <div
            style={{ left: `${arrowOffsetLeft}px` }}
            className={`pointer-events-none absolute -top-2 z-20 size-4 -translate-x-1/2 rotate-45 border-t border-l border-border/85 dark:border-emerald-500/30 ${step.arrowFillClass}`}
            aria-hidden="true"
          />
        )}
        {hasAnchor && placeAbove && (
          <div
            style={{ left: `${arrowOffsetLeft}px` }}
            className="pointer-events-none absolute -bottom-2 z-20 size-4 -translate-x-1/2 rotate-45 border-r border-b border-border/85 dark:border-emerald-500/30 bg-card"
            aria-hidden="true"
          />
        )}

        {/* Inner Card */}
        <div className="relative overflow-hidden rounded-2xl border border-border/85 dark:border-emerald-500/25 bg-card shadow-[0_24px_60px_-15px_rgba(6,28,28,0.45)] ring-1 ring-black/10">
          {/* ── Top Graphic Header Banner ── */}
          <div key={step.targetId} className={`relative h-28 w-full border-b border-border/80 ${step.bannerBg}`}>
            <button
              type="button"
              onClick={markTourCompleted}
              className="absolute top-2.5 right-2.5 z-10 flex size-7 items-center justify-center rounded-full bg-black/8 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 text-foreground/75 dark:text-slate-200 transition cursor-pointer"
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
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${step.badgeClass}`}
              >
                {step.badge}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-muted-foreground">
                Step {step.stepNumber} of {totalSteps}
              </span>
            </div>

            <h3
              id="animeal-tour-title"
              className="font-display text-[18px] sm:text-[19px] font-bold text-foreground tracking-tight leading-snug"
            >
              {step.title}
            </h3>

            <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed">
              {step.description}
            </p>

            {/* Segmented Progress Bar */}
            <nav className="mt-4 flex items-center gap-1.5" aria-label="Onboarding tour steps">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.targetId}
                  type="button"
                  onClick={() => setCurrentStepIndex(idx)}
                  aria-label={`Go to step ${idx + 1} of ${totalSteps}: ${s.badge}`}
                  aria-current={idx === currentStepIndex ? 'step' : undefined}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage ${
                    idx === currentStepIndex
                      ? 'flex-[2] bg-brand-sage'
                      : idx < currentStepIndex
                        ? 'flex-1 bg-brand-sage/50 hover:bg-brand-sage/75'
                        : 'flex-1 bg-foreground/15 hover:bg-foreground/30'
                  }`}
                />
              ))}
            </nav>

            {/* ── Action Footer ── */}
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/80 pt-3.5">
              <button
                type="button"
                onClick={markTourCompleted}
                className="rounded-lg px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer"
              >
                Skip tour
              </button>

              <div className="flex items-center gap-2">
                {currentStepIndex > 0 && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-muted transition cursor-pointer"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Back</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className={`inline-flex items-center gap-1.5 rounded-xl text-white px-4 py-2 text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer ${
                    isFinalStep
                      ? 'bg-brand-dark hover:bg-brand-sage'
                      : 'bg-brand-sage hover:bg-emerald-700'
                  }`}
                >
                  <span>{step.primaryButtonText}</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
