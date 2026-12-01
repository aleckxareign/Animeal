import { Link, useLocation } from 'react-router-dom'
import { Sparkles, MessageCircle } from 'lucide-react'

export default function FloatingMealieBubble() {
  const { pathname } = useLocation()

  // Hide the floating launcher while already on the Ask Mealie workspace
  if (pathname === '/ask-mealie') {
    return null
  }

  return (
    <aside
      aria-label="Ask Mealie AI Assistant"
      className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-40 animate-fade-in"
    >
      <Link
        id="tour-ask-mealie"
        to="/ask-mealie"
        aria-label="Ask Mealie — AI Pet Nutrition Assistant"
        title="Ask Mealie — AI Pet Nutrition Assistant"
        className="group relative flex items-center rounded-full border border-brand-sage/35 bg-card/95 p-1.5 shadow-xl backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-2xl hover:border-brand-sage hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sage active:scale-95"
      >
        {/* Subtle ambient glow on hover */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-0.5 rounded-full bg-linear-to-r from-brand-sage to-emerald-400 opacity-15 blur-xs transition-opacity group-hover:opacity-35"
        />

        {/* Compact Default Avatar Circle */}
        <div className="relative flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-full bg-brand-cream ring-2 ring-brand-sage/30 shadow-2xs">
          <img
            src="/images/logo-only.svg"
            alt="Mealie AI"
            className="size-7 sm:size-8 object-contain transition-transform duration-300 group-hover:scale-105"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
              const parent = e.currentTarget.parentElement
              if (parent) {
                parent.innerHTML = '<span class="text-xl">🐾</span>'
              }
            }}
          />
          <span className="absolute bottom-0 right-0 flex size-3 items-center justify-center">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full border border-white bg-emerald-500" />
          </span>
        </div>

        {/* Expandable Label & Icon revealed on hover / keyboard focus */}
        <div className="flex max-w-0 items-center gap-2.5 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-out group-hover:ml-2.5 group-hover:max-w-[235px] group-hover:pr-2 group-hover:opacity-100 group-focus-visible:ml-2.5 group-focus-visible:max-w-[235px] group-focus-visible:pr-2 group-focus-visible:opacity-100">
          <div className="flex flex-col text-left">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs sm:text-sm text-foreground dark:text-white group-hover:text-brand-accent transition-colors">
                Ask Mealie
              </span>
              <span className="flex items-center gap-0.5 rounded-full bg-brand-sage/10 dark:bg-brand-sage/20 px-1.5 py-0.2 text-[10px] font-bold text-brand-accent dark:text-emerald-300">
                <Sparkles className="size-2.5" /> AI
              </span>
            </div>
            <span className="text-[11px] font-medium text-muted-foreground">
              Pet Nutrition Assistant
            </span>
          </div>

          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-sage/10 text-brand-accent">
            <MessageCircle className="size-3.5" />
          </div>
        </div>
      </Link>
    </aside>
  )
}
