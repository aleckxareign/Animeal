import { useState, useRef, useEffect } from 'react'
import {
  ChevronDown,
  Check,
  Copy,
  Plus,
  KeyRound,
  Users,
  ShieldOff,
  X,
} from 'lucide-react'
import type { CareNetwork } from '../../types'
import { ROLE_META } from '../../utils/care-network'
import { useToast } from '../../context/ToastContext'

interface CareNetworkSelectorProps {
  networks: CareNetwork[]
  activeNetwork: CareNetwork
  onSelectNetwork: (networkId: string) => void
  onOpenCreate: () => void
  onOpenJoin: () => void
}

export default function CareNetworkSelector({
  networks,
  activeNetwork,
  onSelectNetwork,
  onOpenCreate,
  onOpenJoin,
}: CareNetworkSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const { addToast } = useToast()

  useEffect(() => {
    if (!isOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isOpen])

  const handleCopyActiveCode = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!activeNetwork.inviteCode) return
    try {
      await navigator.clipboard.writeText(activeNetwork.inviteCode)
      setCopiedCode(true)
      addToast(
        `Copied invitation code ${activeNetwork.inviteCode} to clipboard!`,
        'success',
      )
      window.setTimeout(() => setCopiedCode(false), 2200)
    } catch {
      addToast(`Invitation code: ${activeNetwork.inviteCode}`, 'info')
    }
  }

  const renderPanelContent = () => (
    <div className="space-y-4">
      {/* A. Current Network Highlight Card */}
      <div className="rounded-2xl border border-brand-sage/30 bg-[#eef5ef]/85 dark:bg-[#10261f] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white font-display font-bold text-sm shadow-xs"
              style={{ backgroundColor: activeNetwork.avatarColor || '#164040' }}
            >
              {activeNetwork.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-accent">
                  Selected Network
                </span>
              </div>
              <p className="font-display font-bold text-base text-foreground truncate">
                {activeNetwork.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {activeNetwork.memberCount}{' '}
                {activeNetwork.memberCount === 1 ? 'member' : 'members'} ·{' '}
                {activeNetwork.petCount}{' '}
                {activeNetwork.petCount === 1 ? 'pet' : 'pets'}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
              ROLE_META[activeNetwork.myRole].badgeCls
            }`}
          >
            {ROLE_META[activeNetwork.myRole].shortLabel}
          </span>
        </div>

        {/* Invitation Code Strip */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-3 py-2">
          <div className="min-w-0">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              Invitation Code
            </span>
            {activeNetwork.inviteCode &&
            activeNetwork.inviteCodeStatus === 'active' ? (
              <span className="font-mono text-xs font-extrabold tracking-wider text-foreground">
                {activeNetwork.inviteCode}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <ShieldOff className="size-3 text-amber-600 dark:text-amber-400" />
                Code revoked
              </span>
            )}
          </div>

          {activeNetwork.inviteCode &&
            activeNetwork.inviteCodeStatus === 'active' && (
              <button
                type="button"
                onClick={handleCopyActiveCode}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-sage/12 hover:bg-brand-sage hover:text-white px-2.5 py-1.5 text-[11px] font-bold text-brand-accent transition cursor-pointer shrink-0"
              >
                {copiedCode ? (
                  <>
                    <Check className="size-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
        </div>
      </div>

      {/* B. Your Care Networks List */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Your Care Networks ({networks.length})
          </span>
        </div>

        <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
          {networks.map((net) => {
            const isSelected = net.id === activeNetwork.id
            return (
              <button
                key={net.id}
                type="button"
                onClick={() => {
                  onSelectNetwork(net.id)
                  setIsOpen(false)
                }}
                className={`w-full flex items-center justify-between gap-3 rounded-2xl border p-2.5 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-brand-sage bg-brand-sage/10 ring-1 ring-brand-sage/25'
                    : 'border-transparent hover:border-border/80 hover:bg-muted/60'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white font-bold text-xs shadow-2xs"
                    style={{ backgroundColor: net.avatarColor || '#164040' }}
                  >
                    {net.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">
                      {net.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {net.memberCount}{' '}
                      {net.memberCount === 1 ? 'member' : 'members'} ·{' '}
                      {ROLE_META[net.myRole].shortLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isSelected && (
                    <span className="flex size-6 items-center justify-center rounded-full bg-brand-sage text-white shadow-2xs">
                      <Check className="size-3.5" strokeWidth={2.8} />
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* C & D. Create New Network & Join with Invite Code Actions */}
      <div className="grid grid-cols-1 gap-2 border-t border-border/80 pt-3">
        <button
          type="button"
          onClick={() => {
            setIsOpen(false)
            onOpenCreate()
          }}
          className="flex items-center justify-center gap-2 rounded-xl bg-brand-dark hover:bg-brand-sage px-4 py-2.5 text-xs font-bold text-white shadow-xs transition cursor-pointer"
        >
          <Plus className="size-4" />
          <span>Create New Network</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsOpen(false)
            onOpenJoin()
          }}
          className="flex items-center justify-center gap-2 rounded-xl border border-border bg-background hover:bg-muted px-4 py-2.5 text-xs font-bold text-foreground transition cursor-pointer"
        >
          <KeyRound className="size-3.5 text-brand-accent" />
          <span>Join with Invite Code</span>
        </button>
      </div>
    </div>
  )

  return (
    <div ref={containerRef} className="relative">
      {/* Selector Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="group inline-flex items-center gap-3 rounded-2xl border border-border/90 bg-card hover:border-brand-sage/60 px-3.5 py-2 text-left shadow-xs transition cursor-pointer max-w-full"
      >
        <div
          className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white font-display font-bold text-xs shadow-2xs"
          style={{ backgroundColor: activeNetwork.avatarColor || '#164040' }}
        >
          {activeNetwork.name.slice(0, 2).toUpperCase()}
        </div>

        <div className="min-w-0 pr-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Care Network
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-sage/12 px-1.5 py-0.2 text-[10px] font-bold text-brand-accent">
              <Users className="size-2.5" />
              {activeNetwork.memberCount}
            </span>
          </div>
          <p className="text-sm font-bold text-foreground truncate max-w-[180px] sm:max-w-[230px]">
            {activeNetwork.name}
          </p>
        </div>

        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-brand-accent' : ''
          }`}
        />
      </button>

      {/* Desktop Popover Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Care Network Selector"
          className="hidden sm:block absolute right-0 top-full z-40 mt-2.5 w-[24rem] rounded-3xl border border-border/90 bg-card p-4 shadow-2xl ring-1 ring-black/5 animate-scale-in"
        >
          {renderPanelContent()}
        </div>
      )}

      {/* Mobile Bottom Sheet Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Care Network Selector"
          className="sm:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/55 backdrop-blur-xs animate-fade-in"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-h-[86dvh] overflow-y-auto rounded-t-3xl border-t border-border bg-card p-5 pb-7 shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-border" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-foreground">
                Switch Care Network
              </h3>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close selector"
                className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            {renderPanelContent()}
          </div>
        </div>
      )}
    </div>
  )
}
