import { ArrowRight, BookOpen } from 'lucide-react'
import Button from '../ui/button'

export default function FinalCta() {
  return (
    <section className="reveal-on-scroll bg-background py-14 sm:py-18 lg:py-22">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-brand-dark px-6 py-12 text-white shadow-xl sm:px-12 sm:py-16 lg:flex lg:items-center lg:justify-between lg:gap-12">
          {/* Subtle organic sage highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-sage/35 blur-3xl"
          />

          <div className="relative max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-brand-cream sm:text-4xl lg:text-[2.5rem] lg:leading-[1.12] text-balance">
              Give Your Pet Smarter Meals Starting Today.
            </h2>
            <p className="mt-3 max-w-[56ch] text-sm sm:text-base leading-relaxed text-white/80">
              Set up your dog or cat profile in under a minute. Calculate daily calorie and water
              targets, scan food labels, and keep your whole household on the same feeding schedule.
            </p>
          </div>

          <div className="relative mt-7 flex flex-wrap items-center gap-3 lg:mt-0 lg:shrink-0">
            <Button
              to="/meal-tracker"
              size="lg"
              className="rounded-full bg-brand-cream px-6 font-bold text-brand-dark shadow-md hover:bg-white"
            >
              <span>Get Started Free</span>
              <ArrowRight className="size-4.5" />
            </Button>

            <Button
              to="/food-library"
              variant="outline"
              size="lg"
              className="rounded-full border-white/25 bg-white/10 px-5 font-semibold text-white hover:bg-white/18 hover:border-white/40"
            >
              <BookOpen className="size-4" />
              <span>Browse Food Library</span>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
