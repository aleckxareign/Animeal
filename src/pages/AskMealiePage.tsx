import { useState, useRef, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { isSupabaseConfigured } from '../lib/supabase'
import { supabaseDb } from '../services/supabase-db'
import ChatHeader from '../components/ask-mealie/ChatHeader'
import MessageBubble from '../components/ask-mealie/MessageBubble'
import type { ExtendedChatMessage } from '../components/ask-mealie/MessageBubble'
import TypingIndicator from '../components/ask-mealie/TypingIndicator'
import ChatInput from '../components/ask-mealie/ChatInput'
import type { ChatImageAttachment } from '../components/ask-mealie/ChatInput'
import { generateMealieAnswer } from '../components/ask-mealie/mealie-assistant'
import { api } from '../services/api'
import type { MealieDailyContext } from '../services/api'
import type { ChatAction, FeedingEntry, Pet } from '../types'
import { generateId, loadFromStorage, saveToStorage } from '../utils/storage'

const STORAGE_KEY_PREFIX = 'animeal_ask_mealie_chat_v2_'

function getChatStorageKey(petId: string | null | undefined): string {
  return `${STORAGE_KEY_PREFIX}${petId || 'no-pet'}`
}

function getInitialGreeting(pet: Pet | null): ExtendedChatMessage {
  if (pet) {
    return {
      id: 'welcome-message',
      role: 'mealie',
      content: `Kumusta! I'm **Mealie**, ready to help with personalized nutrition & care advice for **${pet.name}** (${pet.breed || pet.species}, ${pet.weight} kg, ${pet.lifeStage}).\n\nAsk me in **English or Taglish**, speak using the microphone, or attach a food label photo to check safety and portions.`,
      timestamp: new Date().toISOString(),
      severity: 'info',
      actions: [],
    }
  }

  return {
    id: 'welcome-message',
    role: 'mealie',
    content: `Kumusta! I'm **Mealie**, your AI Pet Nutrition & Care Assistant.\n\nAsk me anything in **English or Taglish** about pet diets, toxic vs. safe human foods, portion sizing, or label photos.`,
    timestamp: new Date().toISOString(),
    severity: 'info',
    actions: [],
  }
}

function stripMarkdownForSpeech(content: string): string {
  return content
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/[`~]/g, '')
    .replace(/^[\s]*[-•*]\s+/gm, '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export default function AskMealiePage() {
  const { pets, activePet, setActivePet, getTodayCalories, getTodayWater, getTodayFeedings } =
    useApp()
  const threadKey = activePet?.id ?? (pets.length === 0 ? 'no-pet' : 'default')

  return (
    <AskMealieInner
      key={threadKey}
      pets={pets}
      activePet={activePet}
      setActivePet={setActivePet}
      getTodayCalories={getTodayCalories}
      getTodayWater={getTodayWater}
      getTodayFeedings={getTodayFeedings}
    />
  )
}

function AskMealieInner({
  pets,
  activePet,
  setActivePet,
  getTodayCalories,
  getTodayWater,
  getTodayFeedings,
}: {
  pets: Pet[]
  activePet: Pet | null
  setActivePet: (id: string) => void
  getTodayCalories: (petId: string) => number
  getTodayWater: (petId: string) => number
  getTodayFeedings: (petId: string) => FeedingEntry[]
}) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const activePetId = activePet?.id ?? null
  const { addToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [messages, setMessages] = useState<ExtendedChatMessage[]>(() => {
    const key = getChatStorageKey(activePetId)
    const saved = loadFromStorage<ExtendedChatMessage[] | null>(key, null)
    if (saved && Array.isArray(saved) && saved.length > 0) {
      return saved
    }
    return [getInitialGreeting(activePet)]
  })

  const [isThinking, setIsThinking] = useState(false)
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const isStreaming = streamingMessageId !== null

  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const latestMessageIdRef = useRef<string | null>(null)
  const isInitialLoadRef = useRef(true)
  const activeStreamAbortRef = useRef<AbortController | null>(null)

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  const todayCalories = activePetId ? getTodayCalories(activePetId) : 0
  const todayWaterMl = activePetId ? getTodayWater(activePetId) : 0

  const dailySummary =
    activePet && activePet.dailyCalorieTarget > 0
      ? { todayCalories, targetCalories: activePet.dailyCalorieTarget }
      : null

  // Abort any in-flight chat stream & stop speech on unmount
  useEffect(() => {
    return () => {
      activeStreamAbortRef.current?.abort()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  // Initial load from Supabase if available
  useEffect(() => {
    if (isSupabaseConfigured && userId && userId !== 'demo-user-id') {
      supabaseDb
        .getChatConversation(userId, activePetId || undefined)
        .then((cloudMessages) => {
          if (cloudMessages && cloudMessages.length > 0) {
            setMessages(cloudMessages as ExtendedChatMessage[])
          }
        })
        .catch(() => {})
    }
  }, [userId, activePetId])

  // Persist messages to LocalStorage & Supabase Cloud per active pet (skip mid-stream writes)
  useEffect(() => {
    if (isThinking) return
    const storageKey = getChatStorageKey(activePetId)
    saveToStorage(storageKey, messages)
    if (isSupabaseConfigured && userId && userId !== 'demo-user-id' && messages.length > 1) {
      supabaseDb.saveChatConversation(userId, messages, activePetId || undefined).catch(() => {})
    }
  }, [messages, isThinking, userId, activePetId])

  // Smart container-only scroll management
  useEffect(() => {
    const container = messagesContainerRef.current
    if (!container) return

    if (isInitialLoadRef.current) {
      container.scrollTop = container.scrollHeight
      isInitialLoadRef.current = false
      return
    }

    if (isThinking) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: isStreaming ? 'auto' : 'smooth',
      })
      return
    }

    if (latestMessageIdRef.current) {
      const el = document.getElementById(`msg-${latestMessageIdRef.current}`)
      if (el) {
        const targetTop = el.offsetTop - container.offsetTop - 16
        container.scrollTo({
          top: Math.max(0, targetTop),
          behavior: 'smooth',
        })
      } else {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        })
      }
      latestMessageIdRef.current = null
    }
  }, [messages, isThinking, isStreaming])

  const handleSelectPet = (petId: string) => {
    setActivePet(petId)
    const pet = pets.find((p) => p.id === petId)
    if (pet) {
      addToast(`Switched active advising context to ${pet.name} 🐾`, 'info')
    }
  }

  const handleClearChat = () => {
    if (canSpeak) {
      window.speechSynthesis.cancel()
      setSpeakingMessageId(null)
    }
    const freshGreeting = getInitialGreeting(activePet)
    setMessages([freshGreeting])
    const storageKey = getChatStorageKey(activePetId)
    saveToStorage(storageKey, [freshGreeting])
    addToast('Started a fresh Mealie chat', 'info')
  }

  const handleToggleSpeak = useCallback(
    (msg: ExtendedChatMessage) => {
      if (!canSpeak) return
      const synth = window.speechSynthesis
      synth.cancel()

      if (speakingMessageId === msg.id) {
        setSpeakingMessageId(null)
        return
      }

      const spokenText = stripMarkdownForSpeech(msg.content)
      if (!spokenText) {
        setSpeakingMessageId(null)
        return
      }

      const utterance = new SpeechSynthesisUtterance(spokenText)
      const voices = synth.getVoices()
      const preferredVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('en-ph')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('fil')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'))
      if (preferredVoice) {
        utterance.voice = preferredVoice
        utterance.lang = preferredVoice.lang
      } else {
        utterance.lang = 'en-PH'
      }
      utterance.rate = 1.0
      utterance.onend = () => {
        setSpeakingMessageId((prev) => (prev === msg.id ? null : prev))
      }
      utterance.onerror = () => {
        setSpeakingMessageId((prev) => (prev === msg.id ? null : prev))
      }

      setSpeakingMessageId(msg.id)
      synth.speak(utterance)
    },
    [canSpeak, speakingMessageId]
  )

  const handleTranscribeAudio = useCallback(async (audioBase64: string, mimeType: string) => {
    const res = await api.transcribeAudio(audioBase64, mimeType)
    return res.transcript
  }, [])

  const handleSendMessage = useCallback(
    async (text: string, attachment?: ChatImageAttachment) => {
      const trimmed = text.trim()
      if ((!trimmed && !attachment) || isThinking) return

      const userMsg: ExtendedChatMessage = {
        id: generateId(),
        role: 'user',
        content: trimmed || 'Please inspect this photo.',
        imageUrl: attachment?.imagePreviewUrl,
        timestamp: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, userMsg])
      setIsThinking(true)
      setStreamingMessageId(null)

      const chatHistory = messages
        .filter((m) => m.id !== 'welcome-message')
        .slice(-12)
        .map((m) => ({
          role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
          text: m.content,
          timestamp: Date.now(),
        }))

      const currentMeals = activePet ? getTodayFeedings(activePet.id) : []
      const dailyContext: MealieDailyContext | undefined = activePet
        ? {
            todayCalories,
            dailyCalorieTarget: activePet.dailyCalorieTarget,
            remainingCalories: Math.max(0, activePet.dailyCalorieTarget - todayCalories),
            todayWaterMl,
            waterGoalMl: activePet.waterGoal,
            todayMeals: currentMeals.slice(0, 8).map((m) => ({
              foodName: m.foodName,
              portion: m.portion,
              unit: m.unit,
              calories: m.calories,
              timestamp: m.timestamp,
            })),
          }
        : undefined

      const appendMealieMessage = (msg: ExtendedChatMessage) => {
        latestMessageIdRef.current = msg.id
        setMessages((prev) => [...prev, msg])
      }

      const buildMealieMeta = (fullText: string) => {
        const hasNegatedEmergency =
          /not\s+an\s+emergency|hindi\s+(ito\s+)?emergency|no\s+emergency/i.test(fullText)
        const hasAffirmativeEmergency =
          /(02)\s*8475-1688|seek\s+(immediate\s+)?veterinary|visit\s+a\s+vet\s+immediately|dalhin\s+agad\s+sa\s+vet|emergency\s+vet|toxic\s+ingestion|life-threatening/i.test(
            fullText
          )
        const isEmergency = hasAffirmativeEmergency && !hasNegatedEmergency

        if (isEmergency) {
          return {
            severity: 'emergency' as const,
            actions: [
              { label: '🚨 Find 24/7 Vet Clinic', type: 'link', value: '/#nearby-vets' },
              { label: '📞 Call PAWS Hotline: (02) 8475-1688', type: 'link', value: 'tel:0284751688' },
            ] as ChatAction[],
          }
        }

        const contextualActions: ChatAction[] = []
        if (/\b(kcal|calori|portion|grams?|rer|der|target|remaining)\b/i.test(fullText)) {
          contextualActions.push({ label: '🍲 Meal Tracker', type: 'link', value: '/meal-tracker' })
        }
        if (/\b(food\s+library|kibble|wet\s+food|dry\s+food|ingredients?|brand)\b/i.test(fullText)) {
          contextualActions.push({ label: '📖 Food Library', type: 'link', value: '/food-library' })
        }

        return {
          severity: 'info' as const,
          actions: contextualActions,
        }
      }

      let localStreamId: string | null = null
      const pushStreamChunk = (chunk: string) => {
        if (!localStreamId) {
          const newId = generateId()
          localStreamId = newId
          latestMessageIdRef.current = newId
          setStreamingMessageId(newId)
          setMessages((prev) => [
            ...prev,
            {
              id: newId,
              role: 'mealie',
              content: chunk,
              timestamp: new Date().toISOString(),
              severity: 'info',
            },
          ])
        } else {
          const targetId = localStreamId
          setMessages((prev) =>
            prev.map((m) => (m.id === targetId ? { ...m, content: m.content + chunk } : m))
          )
        }
      }

      const finalizeStreamMessage = (fullText: string, timestamp?: string) => {
        const meta = buildMealieMeta(fullText)
        if (!localStreamId) {
          appendMealieMessage({
            id: generateId(),
            role: 'mealie',
            content: fullText,
            timestamp: timestamp || new Date().toISOString(),
            ...meta,
          })
          return
        }
        const targetId = localStreamId
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetId
              ? {
                  ...m,
                  content: fullText,
                  timestamp: timestamp || m.timestamp,
                  ...meta,
                }
              : m
          )
        )
      }

      // 1. Try streaming server-side Gemini AI proxy first
      const proxyController = new AbortController()
      activeStreamAbortRef.current = proxyController
      let proxyFirstChunkTimer: number | undefined = window.setTimeout(
        () => proxyController.abort(),
        attachment ? 20000 : 15000
      )
      try {
        const proxyRes = await api.chatGeminiProxyStream(
          userMsg.content,
          chatHistory,
          activePet || undefined,
          (chunk) => {
            if (proxyFirstChunkTimer !== undefined) {
              window.clearTimeout(proxyFirstChunkTimer)
              proxyFirstChunkTimer = undefined
            }
            pushStreamChunk(chunk)
          },
          proxyController.signal,
          attachment
            ? { imageBase64: attachment.imageBase64, imageMimeType: attachment.imageMimeType }
            : undefined,
          dailyContext
        )

        if (proxyRes?.reply) {
          finalizeStreamMessage(proxyRes.reply, proxyRes.timestamp)
          setStreamingMessageId(null)
          setIsThinking(false)
          activeStreamAbortRef.current = null
          return
        }
      } catch {
        if (localStreamId) {
          setStreamingMessageId(null)
          setIsThinking(false)
          activeStreamAbortRef.current = null
          return
        }
      } finally {
        if (proxyFirstChunkTimer !== undefined) {
          window.clearTimeout(proxyFirstChunkTimer)
        }
      }

      // 2. Try calling backend rule-based API
      try {
        const res = await api.chatMealie(userMsg.content, activePet || undefined)
        const mealieMsg: ExtendedChatMessage = {
          id: generateId(),
          role: 'mealie',
          content: res.content,
          timestamp: res.timestamp || new Date().toISOString(),
          severity: res.severity,
          actions: res.actions,
        }
        appendMealieMessage(mealieMsg)
      } catch {
        // 3. Fallback to local rule engine
        const response = generateMealieAnswer(userMsg.content, activePet)
        const mealieMsg: ExtendedChatMessage = {
          id: generateId(),
          role: 'mealie',
          content: response.content,
          timestamp: new Date().toISOString(),
          severity: response.severity,
          actions: response.actions,
        }
        appendMealieMessage(mealieMsg)
      } finally {
        setStreamingMessageId(null)
        setIsThinking(false)
        activeStreamAbortRef.current = null
      }
    },
    [isThinking, activePet, messages, todayCalories, todayWaterMl, getTodayFeedings]
  )

  // Auto-send query parameter if navigated with /ask-mealie?q=...
  const queryHandledRef = useRef(false)
  useEffect(() => {
    const qParam = searchParams.get('q')
    if (qParam && !queryHandledRef.current) {
      queryHandledRef.current = true
      handleSendMessage(qParam)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, handleSendMessage, setSearchParams])

  const handleActionClick = (action: ChatAction) => {
    if (action.type === 'chip' && action.value) {
      handleSendMessage(action.value)
    }
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 w-full flex-col bg-background overflow-hidden">
      {/* Compact Top Workspace Header */}
      <ChatHeader
        pets={pets}
        activePet={activePet}
        onSelectPet={handleSelectPet}
        onClearChat={handleClearChat}
        dailySummary={dailySummary}
      />

      {/* Spacious Borderless Conversation Canvas */}
      <div
        ref={messagesContainerRef}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 py-6 space-y-6">
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              onActionClick={handleActionClick}
              canSpeak={canSpeak}
              isSpeaking={speakingMessageId === msg.id}
              onToggleSpeak={handleToggleSpeak}
              isStreaming={streamingMessageId === msg.id}
            />
          ))}

          {isThinking && !isStreaming && <TypingIndicator />}
        </div>
      </div>

      {/* Floating Bottom Composer */}
      <div className="shrink-0 bg-gradient-to-t from-background via-background/95 to-transparent pt-2 pb-3 sm:pb-4">
        <div className="mx-auto w-full max-w-3xl px-3 sm:px-6">
          <ChatInput
            onSendMessage={handleSendMessage}
            disabled={isThinking}
            petName={activePet?.name}
            petSpecies={activePet?.species}
            onVoiceUnsupported={() =>
              addToast('Voice input is not supported in this browser.', 'warning')
            }
            onVoiceError={(msg) => addToast(msg, 'warning')}
            onTranscribeAudio={handleTranscribeAudio}
            onImageError={(msg) => addToast(msg, 'error')}
          />
        </div>
      </div>
    </div>
  )
}
