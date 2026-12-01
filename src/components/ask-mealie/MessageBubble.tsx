import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  AlertCircle,
  ExternalLink,
  Sparkles,
  Siren,
  PhoneCall,
  User,
  Volume2,
  Square,
  Copy,
  Check,
} from 'lucide-react'
import type { ChatMessage, ChatAction } from '../../types'
import { formatTime } from '../../utils/formatters'

export type ExtendedChatMessage = ChatMessage & {
  severity?: 'info' | 'caution' | 'emergency'
  imageUrl?: string
}

type MessageBubbleProps = {
  message: ExtendedChatMessage
  onActionClick?: (action: ChatAction) => void
  isSpeaking?: boolean
  onToggleSpeak?: (message: ExtendedChatMessage) => void
  canSpeak?: boolean
  isStreaming?: boolean
}

/**
 * Parses **bold** and *italic* inline markdown segments safely without HTML injection.
 */
function renderInlineText(text: string, isUser: boolean): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g)
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2)
      return (
        <strong
          key={index}
          className={`font-semibold ${
            isUser
              ? 'text-white underline decoration-white/30'
              : 'text-foreground dark:text-white font-bold'
          }`}
        >
          {inner}
        </strong>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const inner = part.slice(1, -1)
      return (
        <em key={index} className="italic opacity-95">
          {inner}
        </em>
      )
    }
    return part
  })
}

/**
 * Lightweight markdown parser for headings, bold/italic inline text, bullet/numbered lists, and paragraphs.
 */
function FormattedContent({
  content,
  isUser,
}: {
  content: string
  isUser: boolean
}) {
  const blocks = content.split(/\n\n+/)

  return (
    <div
      className={`min-w-0 [overflow-wrap:anywhere] space-y-2.5 leading-relaxed text-[14.5px] ${
        isUser ? 'text-white' : 'text-foreground dark:text-slate-100'
      }`}
    >
      {blocks.map((block, bIdx) => {
        const trimmed = block.trim()
        const lines = block.split('\n')

        // Horizontal divider
        if (trimmed.startsWith('━━━') || trimmed === '---') {
          return (
            <hr
              key={bIdx}
              className={`my-2 border-t ${
                isUser ? 'border-white/20' : 'border-foreground/15'
              }`}
            />
          )
        }

        // Single-line markdown heading (###, ##, #)
        if (lines.length === 1 && /^#{1,3}\s+/.test(trimmed)) {
          const headingText = trimmed.replace(/^#{1,3}\s+/, '')
          return (
            <h3
              key={bIdx}
              className={`font-display text-sm font-bold tracking-tight ${
                isUser ? 'text-white' : 'text-foreground dark:text-white'
              }`}
            >
              {renderInlineText(headingText, isUser)}
            </h3>
          )
        }

        // Pure bullet or numbered list
        const isList =
          lines.length > 0 &&
          lines.every((l) => /^(\s*[-•*]|\s*\d+\.)\s+/.test(l.trim()))

        if (isList) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-1">
              {lines.map((line, lIdx) => {
                const cleaned = line.replace(/^(\s*[-•*]|\s*\d+\.)\s+/, '')
                return (
                  <li key={lIdx} className="flex items-start gap-2.5">
                    <span
                      className={`mt-2 size-1.5 shrink-0 rounded-full ${
                        isUser ? 'bg-card/85' : 'bg-brand-sage'
                      }`}
                    />
                    <span className="flex-1">{renderInlineText(cleaned, isUser)}</span>
                  </li>
                )
              })}
            </ul>
          )
        }

        // Mixed paragraph (e.g. a heading line followed by a paragraph or bullets)
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const lineTrim = line.trim()
              if (/^#{1,3}\s+/.test(lineTrim)) {
                return (
                  <h4
                    key={lIdx}
                    className={`font-display text-sm font-bold pt-0.5 ${
                      isUser ? 'text-white' : 'text-foreground dark:text-white'
                    }`}
                  >
                    {renderInlineText(lineTrim.replace(/^#{1,3}\s+/, ''), isUser)}
                  </h4>
                )
              }
              if (/^(\s*[-•*]|\s*\d+\.)\s+/.test(lineTrim)) {
                const cleaned = line.replace(/^(\s*[-•*]|\s*\d+\.)\s+/, '')
                return (
                  <div key={lIdx} className="flex items-start gap-2.5 pl-1">
                    <span
                      className={`mt-2 size-1.5 shrink-0 rounded-full ${
                        isUser ? 'bg-card/85' : 'bg-brand-sage'
                      }`}
                    />
                    <span className="flex-1">{renderInlineText(cleaned, isUser)}</span>
                  </div>
                )
              }
              return (
                <p key={lIdx} className="whitespace-pre-line">
                  {renderInlineText(line, isUser)}
                </p>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

export default function MessageBubble({
  message,
  onActionClick,
  isSpeaking = false,
  onToggleSpeak,
  canSpeak = false,
  isStreaming = false,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false)
  const isUser = message.role === 'user'
  const severity = message.severity || 'info'
  const isEmergency = severity === 'emergency'
  const isCaution = severity === 'caution'

  const formattedTime = message.timestamp
    ? formatTime(message.timestamp)
    : formatTime(new Date())

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) return
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard permission denial
    }
  }

  if (isUser) {
    return (
      <div
        id={`msg-${message.id}`}
        className="flex justify-end gap-2.5 animate-slide-up pl-8 sm:pl-16"
      >
        <div className="flex max-w-[85%] sm:max-w-[75%] flex-col items-end">
          <div className="space-y-2 rounded-3xl rounded-br-md bg-brand-sage px-4 py-2.5 text-white shadow-xs ring-1 ring-black/5">
            {message.imageUrl && (
              <img
                src={message.imageUrl}
                alt="Attached pet food or question photo"
                className="max-h-56 w-auto rounded-2xl border border-white/20 object-cover"
              />
            )}
            <FormattedContent content={message.content} isUser={true} />
          </div>
          <span className="mt-1 px-1 font-mono text-[11px] text-muted-foreground">
            {formattedTime}
          </span>
        </div>
        <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-sage/15 text-brand-accent shadow-2xs">
          <User className="size-4" />
        </div>
      </div>
    )
  }

  const containerClasses = isEmergency
    ? 'border-2 border-red-500 bg-red-50/85 dark:bg-red-500/15 shadow-md ring-1 ring-red-400/30'
    : isCaution
      ? 'border border-amber-300 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-500/15 shadow-xs'
      : 'border border-border/50 bg-card/75 dark:bg-card/80 shadow-2xs'

  return (
    <div
      id={`msg-${message.id}`}
      className="flex justify-start gap-3 animate-slide-up pr-2 sm:pr-10"
    >
      {/* Mealie Avatar */}
      <div className="relative mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-cream ring-1 ring-brand-sage/25 shadow-2xs">
        <img
          src="/images/logo-only.svg"
          alt="Mealie"
          className="size-5.5 object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none'
            const parent = e.currentTarget.parentElement
            if (parent) {
              parent.innerHTML = '<span class="text-sm">🐾</span>'
            }
          }}
        />
        {isEmergency && (
          <span className="absolute -top-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-brand-alert text-white">
            <Siren className="size-2.5 animate-pulse" />
          </span>
        )}
      </div>

      <div className="flex min-w-0 max-w-[92%] sm:max-w-[85%] flex-col items-start">
        {/* Main Message Bubble */}
        <div
          className={`w-full rounded-2xl rounded-tl-sm px-4 sm:px-5 py-3.5 transition-all ${containerClasses}`}
        >
          {/* Emergency Banner Header */}
          {isEmergency && (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-white shadow-xs">
              <Siren className="size-4.5 shrink-0 animate-bounce" />
              <div className="text-xs font-bold uppercase tracking-wide">
                Urgent Veterinary Warning: Potential Emergency
              </div>
            </div>
          )}

          {/* Caution Banner Header */}
          {isCaution && (
            <div className="mb-2.5 flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
              <span>Pet Care Advisory • Monitor Carefully</span>
            </div>
          )}

          {/* Body Content */}
          <FormattedContent content={message.content} isUser={false} />

          {/* Emergency Urgent Action Box */}
          {isEmergency && (
            <div className="mt-3.5 rounded-xl border border-red-300 dark:border-red-400/30 bg-card/90 p-3">
              <div className="flex items-start gap-2 text-xs text-red-900 dark:text-red-300">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-300" />
                <div>
                  <span className="font-semibold">Do not wait if severe symptoms persist:</span>{' '}
                  Toxic ingestion, breathing difficulty, or trauma require prompt clinical diagnosis.
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link
                  to="/#nearby-vets"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-red-700 focus:ring-2 focus:ring-red-400"
                >
                  <PhoneCall className="size-3.5" />
                  <span>Find Emergency Vet Clinic Now</span>
                </Link>
              </div>
            </div>
          )}

          {/* Contextual Action Buttons */}
          {message.actions && message.actions.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-2 border-t border-border/50 pt-3">
              {message.actions.map((action, idx) => {
                const isEmergencyAction =
                  action.label.includes('Emergency') ||
                  action.label.includes('🚨')

                if (action.type === 'link') {
                  if (action.value.startsWith('tel:') || action.value.startsWith('http')) {
                    return (
                      <a
                        key={idx}
                        href={action.value}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all shadow-2xs ${
                          isEmergencyAction
                            ? 'bg-brand-alert text-white hover:bg-brand-alert/90'
                            : 'border border-border/70 bg-card text-foreground hover:border-brand-sage hover:bg-brand-sage/5 hover:text-brand-accent'
                        }`}
                      >
                        <span>{action.label}</span>
                        <ExternalLink className="size-3 opacity-70" />
                      </a>
                    )
                  }

                  return (
                    <Link
                      key={idx}
                      to={action.value}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all shadow-2xs ${
                        isEmergencyAction
                          ? 'bg-brand-alert text-white hover:bg-brand-alert/90'
                          : 'border border-border/70 bg-card text-foreground hover:border-brand-sage hover:bg-brand-sage/5 hover:text-brand-accent'
                      }`}
                    >
                      <span>{action.label}</span>
                      <ExternalLink className="size-3 opacity-70" />
                    </Link>
                  )
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onActionClick?.(action)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-sage/30 bg-brand-sage/10 px-3 py-1.5 text-xs font-semibold text-brand-accent transition-all hover:bg-brand-sage hover:text-white shadow-2xs cursor-pointer"
                  >
                    <Sparkles className="size-3" />
                    <span>{action.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Utility Toolbar: Read Aloud, Copy, Timestamp */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
          {!isStreaming && canSpeak && onToggleSpeak && (
            <button
              type="button"
              onClick={() => onToggleSpeak(message)}
              aria-pressed={isSpeaking}
              aria-label={isSpeaking ? 'Stop reading reply' : 'Read reply aloud'}
              title={isSpeaking ? 'Stop reading' : 'Read aloud'}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                isSpeaking
                  ? 'bg-brand-sage/15 text-brand-accent ring-1 ring-brand-sage/30'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="size-3 fill-current animate-pulse" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="size-3.5" />
                  <span className="hidden xs:inline">Read aloud</span>
                </>
              )}
            </button>
          )}

          {!isStreaming && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Copied reply' : 'Copy reply'}
              title={copied ? 'Copied!' : 'Copy'}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span className="hidden xs:inline">Copy</span>
                </>
              )}
            </button>
          )}

          <span className="px-1 opacity-75">Mealie • {formattedTime}</span>
        </div>
      </div>
    </div>
  )
}
