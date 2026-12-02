import { useState, useRef, useEffect, useCallback } from 'react'
import type { KeyboardEvent, ChangeEvent } from 'react'
import { ArrowUp, Mic, Square, Camera, X, Loader2 } from 'lucide-react'

export type ChatImageAttachment = {
  imageBase64: string
  imageMimeType: string
  imagePreviewUrl: string
}

type VoiceState = 'idle' | 'listening' | 'recording' | 'transcribing'

type ChatInputProps = {
  onSendMessage: (content: string, attachment?: ChatImageAttachment) => void
  disabled?: boolean
  petName?: string
  petSpecies?: 'dog' | 'cat'
  onVoiceUnsupported?: () => void
  onVoiceError?: (msg: string) => void
  onTranscribeAudio?: (audioBase64: string, mimeType: string) => Promise<string>
  onImageError?: (msg: string) => void
}

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike {
  error?: string
}

interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return ''
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) || ''
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const base64 = result.includes(',') ? result.split(',')[1] || '' : ''
      if (!base64) {
        reject(new Error('Failed to encode audio recording.'))
        return
      }
      resolve(base64)
    }
    reader.onerror = () => reject(new Error('Failed to read audio recording.'))
    reader.readAsDataURL(blob)
  })
}

async function compressChatImage(file: File): Promise<ChatImageAttachment> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const maxDim = 1024
      let width = img.width
      let height = img.height
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width)
          width = maxDim
        } else {
          width = Math.round((width * maxDim) / height)
          height = maxDim
        }
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Canvas context unavailable'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
      const base64 = dataUrl.split(',')[1] || ''
      resolve({
        imageBase64: base64,
        imageMimeType: 'image/jpeg',
        imagePreviewUrl: dataUrl,
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Failed to load image'))
    }
    img.src = objectUrl
  })
}

export default function ChatInput({
  onSendMessage,
  disabled = false,
  petName,
  petSpecies = 'dog',
  onVoiceUnsupported,
  onVoiceError,
  onTranscribeAudio,
  onImageError,
}: ChatInputProps) {
  const [text, setText] = useState('')
  const [placeholderIndex, setPlaceholderIndex] = useState(0)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [attachment, setAttachment] = useState<ChatImageAttachment | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const recordingTimerRef = useRef<number | null>(null)
  const discardRecordingRef = useRef(false)
  const intentionalSpeechStopRef = useRef(false)
  const baseTextBeforeSpeechRef = useRef('')
  const finalTranscriptRef = useRef('')

  const displayPet = petName?.trim() || 'alaga ko'
  const shortPet =
    petName && petName.trim().length <= 12 ? petName.trim() : 'my pet'
  const speciesTagalog = petSpecies === 'cat' ? 'pusa' : 'aso'

  // Concise single-line placeholders that never wrap on narrow mobile screens
  const rotatingPlaceholders = [
    `Ask Mealie about ${shortPet}...`,
    `Safe or bawal ba ito sa ${speciesTagalog}?`,
    `Daily kibble portion for ${shortPet}?`,
    `Ask in English or Taglish...`,
    `Attach a food label or ask a question...`,
  ]

  const quickPresets = [
    {
      label: petName?.trim() ? `🍲 ${shortPet}'s portion` : '🍲 Daily portion',
      prompt: `Ilang grams at calories dapat kainin ni ${displayPet} bawat araw?`,
    },
    {
      label: '🧅 Toxic foods check',
      prompt: `Anong mga human foods ang bawal at nakakalason sa ${speciesTagalog}?`,
    },
    {
      label: '🍗 Safe homemade treats',
      prompt: `Safe ba ang boiled chicken at kalabasa para kay ${displayPet}?`,
    },
    {
      label: '💧 Daily water goal',
      prompt: `Gaano karaming tubig dapat inumin ni ${displayPet} araw-araw?`,
    },
    {
      label: '🩺 When to visit vet',
      prompt: `Anong symptoms ang kailangan nang dalhin agad sa vet?`,
    },
  ]

  const clearRecordingResources = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current)
      recordingTimerRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
    mediaRecorderRef.current = null
  }, [])

  // Rotate contextual Taglish placeholder every 4 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % 5)
    }, 4000)
    return () => window.clearInterval(id)
  }, [])

  // Clean up speech recognition & audio recorder on unmount
  useEffect(() => {
    return () => {
      intentionalSpeechStopRef.current = true
      try {
        recognitionRef.current?.stop()
      } catch {
        // Ignore cleanup errors
      }
      discardRecordingRef.current = true
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop()
        }
      } catch {
        // Ignore cleanup errors
      }
      clearRecordingResources()
    }
  }, [clearRecordingResources])

  // Auto-resize textarea height only when user types (prevents iOS WebKit multi-line placeholder inflation)
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    if (!text) {
      el.style.height = '38px'
      return
    }
    el.style.height = 'auto'
    const newHeight = Math.max(38, Math.min(el.scrollHeight, 132))
    el.style.height = `${newHeight}px`
  }, [text])

  const startMediaRecorderFallback = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined' ||
      !onTranscribeAudio
    ) {
      onVoiceUnsupported?.()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      discardRecordingRef.current = false

      const preferredMime = pickSupportedAudioMimeType()
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      const chunks: BlobPart[] = []

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunks.push(evt.data)
        }
      }

      recorder.onstop = async () => {
        const shouldDiscard = discardRecordingRef.current
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm'
        clearRecordingResources()

        if (shouldDiscard || chunks.length === 0) {
          setVoiceState('idle')
          setRecordingSeconds(0)
          return
        }

        const audioBlob = new Blob(chunks, { type: mimeType })
        setVoiceState('transcribing')
        setRecordingSeconds(0)

        try {
          const base64 = await readBlobAsBase64(audioBlob)
          const transcript = (await onTranscribeAudio(base64, mimeType)).trim()
          if (transcript) {
            setText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript))
            textareaRef.current?.focus()
          } else {
            onVoiceError?.('Could not hear any speech in that recording. Please try again.')
          }
        } catch {
          onVoiceError?.('Could not transcribe voice recording. Please try again.')
        } finally {
          setVoiceState('idle')
        }
      }

      mediaRecorderRef.current = recorder
      setRecordingSeconds(0)
      setVoiceState('recording')
      recorder.start(250)

      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1
          if (next >= 60 && mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop()
          }
          return next
        })
      }, 1000)
    } catch (err) {
      clearRecordingResources()
      setVoiceState('idle')
      const errName = err instanceof DOMException ? err.name : ''
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        onVoiceError?.('Microphone permission denied. Please allow microphone access in your browser settings.')
      } else {
        onVoiceError?.('Could not access your microphone. Check device permissions and try again.')
      }
    }
  }, [clearRecordingResources, onTranscribeAudio, onVoiceError, onVoiceUnsupported])

  const stopVoiceInput = useCallback((discard = false) => {
    if (voiceState === 'listening' && recognitionRef.current) {
      intentionalSpeechStopRef.current = true
      try {
        recognitionRef.current.stop()
      } catch {
        // Ignore stop errors
      }
      if (discard) {
        setText(baseTextBeforeSpeechRef.current)
      }
      setVoiceState('idle')
      return
    }

    if (voiceState === 'recording' && mediaRecorderRef.current) {
      discardRecordingRef.current = discard
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop()
        }
      } catch {
        clearRecordingResources()
        setVoiceState('idle')
      }
    }
  }, [voiceState, clearRecordingResources])

  const handleToggleVoice = () => {
    if (disabled || voiceState === 'transcribing') return

    if (voiceState === 'listening' || voiceState === 'recording') {
      stopVoiceInput(false)
      return
    }

    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      void startMediaRecorderFallback()
      return
    }

    const recognition = new Ctor()
    recognition.lang = 'en-PH'
    recognition.continuous = true
    recognition.interimResults = true
    baseTextBeforeSpeechRef.current = text.trim()
    finalTranscriptRef.current = ''
    intentionalSpeechStopRef.current = false

    recognition.onresult = (event) => {
      let newFinal = ''
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || ''
        if (event.results[i].isFinal) {
          newFinal += piece
        } else {
          interim += piece
        }
      }
      if (newFinal) {
        finalTranscriptRef.current = `${finalTranscriptRef.current} ${newFinal}`.trim()
      }
      const prefix = baseTextBeforeSpeechRef.current
      const spoken = [finalTranscriptRef.current, interim.trim()].filter(Boolean).join(' ')
      const combined = [prefix, spoken].filter(Boolean).join(' ')
      setText(combined)
    }

    recognition.onerror = (event) => {
      const code = event?.error || ''
      if (code === 'aborted' && intentionalSpeechStopRef.current) {
        setVoiceState('idle')
        return
      }

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setVoiceState('idle')
        onVoiceError?.('Microphone permission denied. Please allow microphone access in your browser settings.')
        return
      }

      if (code === 'no-speech') {
        setVoiceState('idle')
        onVoiceError?.('No speech detected — try speaking closer to the mic.')
        return
      }

      // Network / engine unavailable -> seamless Gemini audio recorder fallback
      if (onTranscribeAudio) {
        intentionalSpeechStopRef.current = true
        try {
          recognition.stop()
        } catch {
          // Ignore stop errors before fallback
        }
        setVoiceState('idle')
        void startMediaRecorderFallback()
        return
      }

      setVoiceState('idle')
      onVoiceError?.('Browser speech dictation failed. Please try again.')
    }

    recognition.onend = () => {
      setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev))
    }

    recognitionRef.current = recognition
    setVoiceState('listening')
    try {
      recognition.start()
    } catch {
      setVoiceState('idle')
      void startMediaRecorderFallback()
    }
  }

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onImageError?.('Please choose a JPG, PNG, or WebP image.')
      return
    }
    try {
      const compressed = await compressChatImage(file)
      setAttachment(compressed)
    } catch {
      onImageError?.('Could not read that image. Please try another photo.')
    }
  }

  const handleSend = () => {
    const trimmed = text.trim()
    if ((!trimmed && !attachment) || disabled || voiceState === 'transcribing') return
    if (voiceState === 'listening' || voiceState === 'recording') {
      stopVoiceInput(false)
    }
    const effectiveText =
      trimmed || 'Pwede mo bang i-check kung safe ito para sa alaga ko?'
    onSendMessage(effectiveText, attachment ?? undefined)
    setText('')
    setAttachment(null)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value)
  }

  const isBusyVoice = voiceState === 'listening' || voiceState === 'recording'
  const canSend =
    (text.trim().length > 0 || Boolean(attachment)) &&
    !disabled &&
    voiceState !== 'transcribing'

  return (
    <div className="w-full min-w-0">
      {/* Horizontally scrollable quick-tap preset chips */}
      {!text.trim() && !attachment && voiceState === 'idle' && !disabled && (
        <div
          role="region"
          aria-label="Suggested questions"
          className="mb-2 -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {quickPresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSendMessage(preset.prompt)}
              className="shrink-0 whitespace-nowrap rounded-full border border-border/80 bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground/85 shadow-2xs transition-all hover:border-brand-sage/60 hover:bg-brand-sage/10 hover:text-brand-accent active:scale-95 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-3xl border border-border/80 bg-card px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-md shadow-black/5 dark:shadow-black/25 transition-all focus-within:border-brand-sage focus-within:ring-2 focus-within:ring-brand-sage/20">
        {/* Voice Active Status Bar */}
        {voiceState !== 'idle' && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-brand-sage/25 bg-brand-sage/10 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              {voiceState === 'transcribing' ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-brand-accent" />
              ) : (
                <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
                  <span className="h-2.5 w-1 rounded-full bg-rose-500 animate-pulse motion-reduce:animate-none" />
                  <span className="h-4 w-1 rounded-full bg-rose-500 animate-pulse [animation-delay:150ms] motion-reduce:animate-none" />
                  <span className="h-3 w-1 rounded-full bg-rose-500 animate-pulse [animation-delay:300ms] motion-reduce:animate-none" />
                </span>
              )}
              <span className="truncate font-medium text-foreground">
                {voiceState === 'listening' && 'Listening (English & Taglish)… Tap stop when done'}
                {voiceState === 'recording' &&
                  `Recording voice • ${formatSeconds(recordingSeconds)} • Tap stop to transcribe`}
                {voiceState === 'transcribing' && 'Transcribing voice with Mealie AI…'}
              </span>
            </div>

            {isBusyVoice && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stopVoiceInput(false)}
                  className="rounded-lg bg-brand-sage px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-sage/90 cursor-pointer"
                >
                  {voiceState === 'recording' ? 'Transcribe' : 'Done'}
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceInput(true)}
                  aria-label="Cancel voice input"
                  title="Cancel"
                  className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Attached photo preview */}
        {attachment && (
          <div className="mb-2 flex items-center gap-2.5 rounded-2xl border border-brand-sage/30 bg-brand-sage/10 px-3 py-2">
            <img
              src={attachment.imagePreviewUrl}
              alt="Attached photo preview"
              className="size-10 rounded-xl border border-border object-cover"
            />
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate font-semibold text-foreground">Photo attached</p>
              <p className="truncate text-muted-foreground">
                Mealie will inspect this photo with your question
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="Remove attached photo"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {/* Main Input Row */}
        <div className="flex items-end gap-1.5 sm:gap-2">
          {/* Voice/Mic button */}
          <button
            type="button"
            onClick={handleToggleVoice}
            disabled={disabled || voiceState === 'transcribing'}
            aria-pressed={isBusyVoice}
            className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-all active:scale-95 cursor-pointer disabled:opacity-40 ${
              isBusyVoice
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 ring-2 ring-rose-500/50'
                : 'text-foreground/65 hover:bg-muted hover:text-foreground'
            }`}
            title={isBusyVoice ? 'Stop voice input' : 'Voice input (English or Taglish)'}
            aria-label={isBusyVoice ? 'Stop voice input' : 'Start voice input'}
          >
            {voiceState === 'transcribing' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : isBusyVoice ? (
              <Square className="size-3.5 fill-current" />
            ) : (
              <Mic className="size-4.5" />
            )}
          </button>

          {/* Camera / Image Upload button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/65 transition-colors hover:bg-muted hover:text-foreground active:scale-95 cursor-pointer disabled:opacity-40"
            title="Attach food or label photo"
            aria-label="Attach photo"
          >
            <Camera className="size-4.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImagePick}
            className="hidden"
          />

          {/* Textarea with single-line compact placeholder */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              voiceState === 'listening'
                ? 'Listening... speak now'
                : voiceState === 'recording'
                  ? 'Recording voice...'
                  : rotatingPlaceholders[placeholderIndex]
            }
            style={{ height: text ? undefined : '38px' }}
            className="max-h-33 min-h-[38px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 px-1 text-base sm:text-sm leading-5 text-foreground placeholder:truncate placeholder:text-ellipsis placeholder:whitespace-nowrap placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
          />

          {/* Send Button */}
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-all ${
              canSend
                ? 'bg-brand-sage text-white shadow-sm hover:bg-brand-sage/90 active:scale-95 cursor-pointer'
                : 'bg-muted text-muted-foreground cursor-not-allowed'
            }`}
            title="Send message"
            aria-label="Send message"
          >
            <ArrowUp className="size-4.5" />
          </button>
        </div>
      </div>

      <p className="mt-1.5 truncate px-2 text-center text-[11px] text-muted-foreground/80 sm:hidden">
        English &amp; Taglish • Pet nutrition, portions &amp; food safety
      </p>
      <p className="mt-1.5 hidden text-center text-[11px] text-muted-foreground/80 sm:block">
        Enter to send • Shift+Enter for new line • English &amp; Taglish 🇵🇭
      </p>
    </div>
  )
}
