import type { ReactNode } from 'react'
import { Wifi } from 'lucide-react'

type PhoneMockupProps = {
  appTitle: string
  badgeText?: string
  children: ReactNode
  className?: string
}

export default function PhoneMockup({
  appTitle,
  badgeText = 'Sample Preview',
  children,
  className = '',
}: PhoneMockupProps) {
  return (
    <div
      className={`relative mx-auto w-full max-w-[330px] sm:max-w-[356px] select-none ${className}`}
    >
      {/* Physical Hardware Side Buttons (Decorative) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-[3px] top-24 h-7 w-[3px] rounded-l-sm bg-[#2b4242] dark:bg-[#355252]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-[3px] top-36 h-12 w-[3px] rounded-l-sm bg-[#2b4242] dark:bg-[#355252]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-[3px] top-50 h-12 w-[3px] rounded-l-sm bg-[#2b4242] dark:bg-[#355252]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-[3px] top-40 h-16 w-[3px] rounded-r-sm bg-[#2b4242] dark:bg-[#355252]"
      />

      {/* Device Metallic Chassis / Bezel */}
      <div className="relative rounded-[2.85rem] bg-linear-to-b from-[#253a3a] via-[#132222] to-[#0b1515] p-[10px] shadow-[0_28px_60px_-15px_rgba(22,64,64,0.28),0_0_0_1px_rgba(255,255,255,0.16)_inset] dark:shadow-[0_30px_65px_-12px_rgba(0,0,0,0.7),0_0_0_1px_rgba(255,255,255,0.2)_inset]">
        {/* Inner Display Screen */}
        <div className="relative flex flex-col overflow-hidden rounded-[2.25rem] bg-background dark:bg-[#0e1b1b] ring-1 ring-black/40">
          {/* Mobile Status Bar + Dynamic Island */}
          <div className="flex items-center justify-between px-5 pt-2.5 pb-1.5 text-[11px] font-semibold text-foreground dark:text-white">
            <span className="font-mono tracking-tight tabular-nums">9:41</span>

            {/* Dynamic Island Pill */}
            <div
              aria-hidden="true"
              className="flex h-5 w-22 items-center justify-end rounded-full bg-[#091111] px-2 shadow-inner ring-1 ring-white/10"
            >
              <span className="size-2 rounded-full bg-[#1a2e2e] ring-1 ring-emerald-400/25" />
            </div>

            {/* Signal, Wi-Fi & Battery */}
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <div className="flex items-end gap-[1.5px] h-2.5">
                <span className="w-[2px] h-1 rounded-xs bg-current opacity-80" />
                <span className="w-[2px] h-1.5 rounded-xs bg-current opacity-85" />
                <span className="w-[2px] h-2 rounded-xs bg-current opacity-90" />
                <span className="w-[2px] h-2.5 rounded-xs bg-current" />
              </div>
              <Wifi className="size-3" strokeWidth={2.2} />
              <div className="flex items-center">
                <span className="flex h-2.5 w-4.5 items-center rounded-[3px] border border-current p-[1px]">
                  <span className="h-full w-3 rounded-[1.5px] bg-current" />
                </span>
              </div>
            </div>
          </div>

          {/* In-App Top Navigation Bar */}
          <div className="flex items-center justify-between border-b border-border/60 bg-card/85 px-4 py-2 backdrop-blur-xs">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/images/logo-only.svg"
                alt=""
                className="size-5 shrink-0 rounded-full bg-brand-cream p-0.5 object-contain ring-1 ring-brand-sage/25"
              />
              <span className="truncate text-xs font-bold text-foreground dark:text-white">
                {appTitle}
              </span>
            </div>
            <span className="shrink-0 rounded-full bg-brand-sage/12 px-2 py-0.5 text-[10px] font-bold text-brand-accent">
              {badgeText}
            </span>
          </div>

          {/* Application Screen Viewport */}
          <div className="p-3.5 space-y-2.5 text-left">{children}</div>

          {/* Bottom Home Indicator */}
          <div className="pb-2 pt-1 flex justify-center" aria-hidden="true">
            <span className="h-1 w-24 rounded-full bg-foreground/20 dark:bg-white/25" />
          </div>
        </div>
      </div>
    </div>
  )
}
