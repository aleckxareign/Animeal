import type {
  Pet,
  FeedingEntry,
  WaterLog,
  WeightLog,
  ScheduleTask,
  HouseholdMember,
  ChatAction,
} from '../types'

export type MealieDailyContext = {
  todayCalories: number
  dailyCalorieTarget: number
  remainingCalories: number
  todayWaterMl: number
  waterGoalMl: number
  todayMeals: {
    foodName: string
    portion: number
    unit: string
    calories: number
    timestamp: string
  }[]
}

const API_BASE = '/api'

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  })

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(errorBody.error || `HTTP ${res.status}`)
  }

  const contentType = res.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error('Unexpected non-JSON API response')
  }

  return res.json()
}

export const api = {
  // Health
  health: () => request<{ status: string; service: string }>('/health'),

  // Pets
  getPets: () => request<Pet[]>('/pets'),
  createPet: (pet: Omit<Pet, 'id' | 'dailyCalorieTarget' | 'waterGoal' | 'createdAt'>) =>
    request<Pet>('/pets', {
      method: 'POST',
      body: JSON.stringify(pet),
    }),
  updatePet: (id: string, data: Partial<Pet>) =>
    request<Pet>(`/pets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deletePet: (id: string) =>
    request<{ success: boolean }>(`/pets/${id}`, {
      method: 'DELETE',
    }),

  // Feedings
  getFeedings: (petId?: string, todayOnly?: boolean) => {
    const params = new URLSearchParams()
    if (petId) params.append('petId', petId)
    if (todayOnly) params.append('todayOnly', 'true')
    return request<FeedingEntry[]>(`/feedings?${params.toString()}`)
  },
  logFeeding: (entry: Partial<FeedingEntry>) =>
    request<FeedingEntry>('/feedings', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  undoFeeding: (id: string) =>
    request<FeedingEntry>(`/feedings/${id}/undo`, {
      method: 'POST',
    }),
  updateFeeding: (id: string, updates: Partial<FeedingEntry>) =>
    request<FeedingEntry>(`/feedings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
  deleteFeeding: (id: string) =>
    request<{ success: boolean }>(`/feedings/${id}`, {
      method: 'DELETE',
    }),

  // Wellness: Water
  getWaterLogs: (petId: string) =>
    request<{ logs: WaterLog[]; todayTotal: number }>(`/wellness/water/${petId}`),
  logWater: (petId: string, amount: number) =>
    request<WaterLog>('/wellness/water', {
      method: 'POST',
      body: JSON.stringify({ petId, amount }),
    }),

  // Wellness: Weight
  getWeightLogs: (petId: string) => request<WeightLog[]>(`/wellness/weight/${petId}`),
  logWeight: (petId: string, weight: number, notes?: string, date?: string) =>
    request<WeightLog>('/wellness/weight', {
      method: 'POST',
      body: JSON.stringify({ petId, weight, notes, date }),
    }),

  // Tasks & Care Schedule
  getTasks: (petId?: string) => {
    const params = petId ? `?petId=${petId}` : ''
    return request<ScheduleTask[]>(`/tasks${params}`)
  },
  createTask: (task: Partial<ScheduleTask>) =>
    request<ScheduleTask>('/tasks', {
      method: 'POST',
      body: JSON.stringify(task),
    }),
  completeTask: (id: string, completedBy?: string) =>
    request<ScheduleTask>(`/tasks/${id}/complete`, {
      method: 'PUT',
      body: JSON.stringify({ completedBy }),
    }),
  deleteTask: (id: string) =>
    request<{ success: boolean }>(`/tasks/${id}`, {
      method: 'DELETE',
    }),

  // Household
  getHousehold: () => request<HouseholdMember[]>('/household'),
  addHouseholdMember: (name: string) =>
    request<HouseholdMember>('/household', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  deleteHouseholdMember: (id: string) =>
    request<{ success: boolean }>(`/household/${id}`, {
      method: 'DELETE',
    }),

  // Foods
  getCustomFoods: () => request<Record<string, unknown>[]>('/foods'),
  addCustomFood: (food: Record<string, unknown>) =>
    request<Record<string, unknown>>('/foods', {
      method: 'POST',
      body: JSON.stringify(food),
    }),
  deleteCustomFood: (id: string) =>
    request<{ success: boolean }>(`/foods/${id}`, {
      method: 'DELETE',
    }),

  // Mealie AI Chat Engine
  chatMealie: (message: string, petContext?: Partial<Pet>) =>
    request<{
      role: 'mealie'
      severity: 'info' | 'caution' | 'emergency'
      content: string
      actions?: ChatAction[]
      timestamp: string
    }>('/mealie/chat', {
      method: 'POST',
      body: JSON.stringify({ message, petContext }),
    }),

  // Server-side Gemini AI Chat Proxy (protects API keys)
  chatGeminiProxy: (
    message: string,
    history?: { role: string; text?: string; content?: string }[],
    pet?: Partial<Pet>,
    signal?: AbortSignal,
    dailyContext?: MealieDailyContext
  ) =>
    request<{
      reply: string
      role: 'mealie'
      timestamp: string
    }>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        message,
        history,
        pet,
        ...(dailyContext ? { dailyContext } : {}),
      }),
      signal,
    }),

  // Streaming Server-side Gemini AI Chat Proxy (SSE, supports optional multimodal image attachment)
  chatGeminiProxyStream: async (
    message: string,
    history: { role: string; text?: string; content?: string }[] | undefined,
    pet: Partial<Pet> | undefined,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
    image?: { imageBase64: string; imageMimeType: string },
    dailyContext?: MealieDailyContext
  ): Promise<{ reply: string; timestamp: string }> => {
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        message,
        history,
        pet,
        stream: true,
        ...(dailyContext ? { dailyContext } : {}),
        ...(image ? { imageBase64: image.imageBase64, imageMimeType: image.imageMimeType } : {}),
      }),
      signal,
    })

    if (!res.ok) {
      const errorBody = await res.json().catch(() => ({ error: res.statusText }))
      throw new Error(errorBody.error || `HTTP ${res.status}`)
    }

    const contentType = res.headers.get('content-type') || ''

    // Graceful fallback if proxy/server returned standard JSON
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { reply?: string; timestamp?: string }
      if (!data.reply) {
        throw new Error('Empty JSON reply from Gemini proxy')
      }
      onChunk(data.reply)
      return { reply: data.reply, timestamp: data.timestamp || new Date().toISOString() }
    }

    if (!contentType.includes('text/event-stream') || !res.body) {
      throw new Error('Unexpected non-stream API response')
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''
    let timestamp = new Date().toISOString()

    while (true) {
      const { value, done } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const events = buffer.split('\n\n')
      buffer = events.pop() ?? ''

      for (const evt of events) {
        const line = evt
          .split('\n')
          .find((l) => l.startsWith('data:'))
        if (!line) continue

        const payloadStr = line.slice(5).trim()
        if (!payloadStr) continue

        let payload: { chunk?: string; done?: boolean; timestamp?: string; error?: string }
        try {
          payload = JSON.parse(payloadStr)
        } catch {
          continue
        }

        if (payload.error) {
          if (fullText) {
            return { reply: fullText, timestamp }
          }
          throw new Error(payload.error)
        }
        if (payload.chunk) {
          fullText += payload.chunk
          onChunk(payload.chunk)
        }
        if (payload.done && payload.timestamp) {
          timestamp = payload.timestamp
        }
      }
    }

    if (!fullText) {
      throw new Error('Empty stream from Gemini proxy')
    }

    return { reply: fullText, timestamp }
  },

  // Server-side Audio Transcription Fallback (Gemini)
  transcribeAudio: (
    audioBase64: string,
    mimeType: string,
    signal?: AbortSignal
  ) =>
    request<{ transcript: string }>('/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
      signal,
    }),

  // Server-side Gemini Multimodal Scanner Proxy
  scanLabelProxy: (
    imageBase64: string,
    mimeType = 'image/jpeg',
    pet?: Partial<Pet>,
    signal?: AbortSignal
  ) =>
    request<Record<string, unknown>>('/ai/scan', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mimeType, pet: pet || null }),
      signal,
    }),

  // Server-side Fast Text-Only Gemini Analysis of Local Tesseract.js OCR Output
  analyzeLabelTextProxy: (
    ocrText: string,
    ocrHints?: Record<string, unknown> | null,
    pet?: Partial<Pet>,
    signal?: AbortSignal
  ) =>
    request<Record<string, unknown>>('/ai/analyze-text', {
      method: 'POST',
      body: JSON.stringify({ ocrText, ocrHints: ocrHints || null, pet: pet || null }),
      signal,
    }),
}
