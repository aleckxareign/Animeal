import type {
  Pet,
  FeedingEntry,
  WaterLog,
  WeightLog,
  ScheduleTask,
  HouseholdMember,
  ChatAction,
} from '../types'

const API_BASE = '/api'
const PROXY_CHAT_FIRST_CHUNK_TIMEOUT_MS = 4500
const PROXY_SCAN_TIMEOUT_MS = 8000

export type ProxyStatus = 'unknown' | 'available' | 'unavailable'
let proxyStatus: ProxyStatus = 'unknown'

/** Current session reachability of the `/api/ai/*` backend proxy. */
export function getProxyStatus(): ProxyStatus {
  return proxyStatus
}

function isUnavailableStatus(status: number): boolean {
  return status === 404 || status === 500 || status === 502 || status === 503
}

function isUnreachableNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true
  const msg = err instanceof Error ? err.message : String(err)
  return /Failed to fetch|NetworkError|ECONNREFUSED|Load failed/i.test(msg)
}

function mergeAbortSignals(signals: Array<AbortSignal | undefined>): {
  signal: AbortSignal | undefined
  cleanup: () => void
} {
  const active = signals.filter((s): s is AbortSignal => Boolean(s))
  if (active.length === 0) return { signal: undefined, cleanup: () => {} }
  if (active.length === 1) return { signal: active[0], cleanup: () => {} }

  if (typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any(active), cleanup: () => {} }
  }

  const controller = new AbortController()
  const onAbort = (event: Event) => {
    const src = event.target as AbortSignal | null
    controller.abort(src?.reason)
  }

  for (const s of active) {
    if (s.aborted) {
      controller.abort(s.reason)
      return { signal: controller.signal, cleanup: () => {} }
    }
    s.addEventListener('abort', onAbort, { once: true })
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      for (const s of active) s.removeEventListener('abort', onAbort)
    },
  }
}

function createTimeoutAbort(timeoutMs: number, callerSignal?: AbortSignal): {
  signal: AbortSignal | undefined
  cleanup: () => void
} {
  if (typeof AbortSignal.timeout === 'function') {
    return mergeAbortSignals([AbortSignal.timeout(timeoutMs), callerSignal])
  }
  const controller = new AbortController()
  const timer = window.setTimeout(
    () => controller.abort(new DOMException(`Timed out after ${timeoutMs}ms`, 'TimeoutError')),
    timeoutMs
  )
  const merged = mergeAbortSignals([controller.signal, callerSignal])
  return {
    signal: merged.signal,
    cleanup: () => {
      window.clearTimeout(timer)
      merged.cleanup()
    },
  }
}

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

  // Streaming Server-side Gemini AI Chat Proxy (SSE)
  chatGeminiProxyStream: async (
    message: string,
    history: { role: string; text?: string; content?: string }[] | undefined,
    pet: Partial<Pet> | undefined,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<{ reply: string; timestamp: string }> => {
    if (proxyStatus === 'unavailable') {
      throw new Error('AI proxy unavailable')
    }

    const firstChunkController = new AbortController()
    let firstChunkTimer: number | undefined = window.setTimeout(
      () => firstChunkController.abort(new DOMException('Proxy chat first-chunk timed out', 'TimeoutError')),
      PROXY_CHAT_FIRST_CHUNK_TIMEOUT_MS
    )
    const clearFirstChunkTimer = () => {
      if (firstChunkTimer !== undefined) {
        window.clearTimeout(firstChunkTimer)
        firstChunkTimer = undefined
      }
    }

    const { signal: mergedSignal, cleanup } = mergeAbortSignals([
      firstChunkController.signal,
      signal,
    ])

    try {
      const res = await fetch(`${API_BASE}/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ message, history, pet, stream: true }),
        signal: mergedSignal,
      })

      if (!res.ok) {
        if (isUnavailableStatus(res.status)) {
          proxyStatus = 'unavailable'
        }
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
        clearFirstChunkTimer()
        proxyStatus = 'available'
        onChunk(data.reply)
        return { reply: data.reply, timestamp: data.timestamp || new Date().toISOString() }
      }

      if (!contentType.includes('text/event-stream') || !res.body) {
        proxyStatus = 'unavailable'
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
            clearFirstChunkTimer()
            proxyStatus = 'available'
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
    } catch (err) {
      if (!signal?.aborted && isUnreachableNetworkError(err)) {
        proxyStatus = 'unavailable'
      }
      throw err
    } finally {
      clearFirstChunkTimer()
      cleanup()
    }
  },

  // Server-side Gemini Multimodal Scanner Proxy
  scanLabelProxy: async (
    imageBase64: string,
    mimeType = 'image/jpeg',
    pet?: Partial<Pet>,
    signal?: AbortSignal
  ): Promise<Record<string, unknown>> => {
    if (proxyStatus === 'unavailable') {
      throw new Error('AI proxy unavailable')
    }

    const { signal: mergedSignal, cleanup } = createTimeoutAbort(PROXY_SCAN_TIMEOUT_MS, signal)
    try {
      const res = await fetch(`${API_BASE}/ai/scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ imageBase64, mimeType, pet: pet || null }),
        signal: mergedSignal,
      })

      if (!res.ok) {
        if (isUnavailableStatus(res.status)) {
          proxyStatus = 'unavailable'
        }
        const errorBody = await res.json().catch(() => ({ error: res.statusText }))
        throw new Error(errorBody.error || `HTTP ${res.status}`)
      }

      const contentType = res.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        proxyStatus = 'unavailable'
        throw new Error('Unexpected non-JSON API response')
      }

      proxyStatus = 'available'
      return (await res.json()) as Record<string, unknown>
    } catch (err) {
      if (!signal?.aborted && isUnreachableNetworkError(err)) {
        proxyStatus = 'unavailable'
      }
      throw err
    } finally {
      cleanup()
    }
  },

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
