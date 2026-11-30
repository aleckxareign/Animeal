/**
 * ocr.ts – Browser-side local OCR powered by Tesseract.js (Google Tesseract OCR).
 * Runs 100% free in a WebWorker with grayscale/contrast preprocessing so label text
 * is extracted locally before fast text-only Gemini semantic analysis.
 */

import { createWorker, PSM, type Worker } from 'tesseract.js'

const OCR_TIMEOUT_MS = 10000
let workerPromise: Promise<Worker> | null = null

function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng')
      .then(async (worker) => {
        // Multi-column/multi-box pet food packaging requires sparse text segmentation
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
        return worker
      })
      .catch((err) => {
        workerPromise = null
        throw err
      })
  }
  return workerPromise
}

/**
 * Lazily warm up the Tesseract.js WebWorker in the background while on the upload screen.
 */
export function warmOcrWorker(): void {
  if (typeof window === 'undefined') return
  void getOcrWorker().catch(() => {
    // Non-fatal: scanner falls back cleanly to Gemini Vision if local OCR fails to load
  })
}

function loadImageElement(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read image for OCR.'))
    reader.onload = (e) => {
      const img = new Image()
      img.onerror = () => reject(new Error('Failed to decode image for OCR.'))
      img.onload = () => resolve(img)
      img.src = e.target?.result as string
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Scale image toward Tesseract's optimal glyph height (~1400-1800px max side)
 * on a clean white RGB canvas so colored pet food labels stay crisp.
 */
export function preprocessImageForOcr(img: HTMLImageElement): HTMLCanvasElement {
  let width = img.width
  let height = img.height
  const maxSide = Math.max(width, height)

  if (maxSide > 0 && maxSide < 1400) {
    const scale = Math.min(3, 1400 / maxSide)
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  } else if (maxSide > 1800) {
    const scale = 1800 / maxSide
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for OCR.')
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, width, height)

  return canvas
}

function withOcrTimeout<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('OCR aborted', 'AbortError'))
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Local OCR timed out after ${ms}ms`)), ms)
    if (signal) {
      onAbort = () => reject(new DOMException('OCR aborted', 'AbortError'))
      signal.addEventListener('abort', onAbort, { once: true })
    }
  })
  return Promise.race([promise, guard]).finally(() => {
    if (timer) clearTimeout(timer)
    if (signal && onAbort) signal.removeEventListener('abort', onAbort)
  })
}

export async function runLocalOcr(
  file: File | Blob,
  signal?: AbortSignal,
): Promise<{ text: string; confidence: number; elapsedMs: number }> {
  const t0 = performance.now()
  const img = await loadImageElement(file)
  if (signal?.aborted) {
    throw new DOMException('OCR aborted', 'AbortError')
  }

  const canvas = preprocessImageForOcr(img)
  try {
    const worker = await withOcrTimeout(getOcrWorker(), OCR_TIMEOUT_MS, signal)
    const result = await withOcrTimeout(worker.recognize(canvas), OCR_TIMEOUT_MS, signal)
    return {
      text: result.data.text || '',
      confidence: result.data.confidence || 0,
      elapsedMs: Math.round(performance.now() - t0),
    }
  } catch (err) {
    if (!signal?.aborted) {
      workerPromise = null
    }
    throw err
  }
}
