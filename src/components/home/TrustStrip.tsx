import { Scale, ScanLine, Users, Wallet } from 'lucide-react'

const highlights = [
  {
    Icon: Scale,
    title: 'Veterinary RER Formulas',
    desc: 'Calorie targets calibrated for canine and feline weight, life stage, and neutered status.',
  },
  {
    Icon: ScanLine,
    title: 'AI Packaging Scanner',
    desc: 'Instant guaranteed analysis extraction, AAFCO adequacy checks, and ingredient flags.',
  },
  {
    Icon: Users,
    title: 'Shared Pinoy Households',
    desc: 'Live "Napakain Ako!" meal logs keep family members and sitters from double-feeding.',
  },
  {
    Icon: Wallet,
    title: 'Peso-per-Calorie Value',
    desc: 'Compare local supermarket and clinic brands by real cost per 100 kcal in PHP.',
  },
]

export default function TrustStrip({ className = '' }: { className?: string }) {
  return (
    <section
      aria-label="Core platform highlights"
      className={`bg-brand-dark text-white border-y border-white/10 ${className}`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-7 sm:py-8">
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-white/12">
          {highlights.map((item, idx) => {
            const Icon = item.Icon
            return (
              <li
                key={item.title}
                className={`flex items-start gap-3.5 ${
                  idx > 0 ? 'lg:pl-6' : ''
                } ${idx < highlights.length - 1 ? 'lg:pr-6' : ''}`}
              >
                <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15 text-brand-cream">
                  <Icon className="size-4.5" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-tight text-brand-cream">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-white/75">{item.desc}</p>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
