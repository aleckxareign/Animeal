import { useState, useRef, useEffect } from 'react'
import { Camera, Upload, RefreshCw, X, Check, Loader2 } from 'lucide-react'
import { getSampleAvatars } from '../../data/pet-avatars'
import { supabaseStorage } from '../../services/supabase-storage'
import { useAuth } from '../../context/AuthContext'
import type { Species } from '../../types'

type PetAvatarPickerProps = {
  species: Species
  petName?: string
  avatarUrl?: string
  avatarEmoji: string
  onChange: (next: { avatarUrl?: string; avatarEmoji: string }) => void
}

async function compressSquareAvatar(file: File | Blob, size = 384): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Canvas context unavailable'))
        return
      }
      const minSide = Math.min(img.width, img.height)
      const sx = (img.width - minSide) / 2
      const sy = (img.height - minSide) / 2
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode image'))
            return
          }
          resolve({ blob, dataUrl })
        },
        'image/jpeg',
        0.82
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Failed to load image'))
    }
    img.src = objectUrl
  })
}

export default function PetAvatarPicker({
  species,
  petName = 'Pet',
  avatarUrl,
  avatarEmoji,
  onChange,
}: PetAvatarPickerProps) {
  const { user } = useAuth()
  const samples = getSampleAvatars(species)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [cameraError, setCameraError] = useState<string | null>(null)

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    stopCamera()
    setCameraError(null)

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      // Fallback to native mobile camera file picker
      setIsCameraOpen(false)
      cameraFallbackInputRef.current?.click()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
    } catch {
      setCameraError('Camera access was denied or unavailable. You can upload a photo instead.')
    }
  }

  const handleOpenCamera = () => {
    setUploadError(null)
    setIsCameraOpen(true)
    void startCamera(facingMode)
  }

  const handleCloseCamera = () => {
    stopCamera()
    setIsCameraOpen(false)
    setCameraError(null)
  }

  const processSelectedPhoto = async (file: File | Blob) => {
    setUploadError(null)
    setIsUploading(true)
    try {
      const { blob, dataUrl } = await compressSquareAvatar(file)
      const folder = user?.id || 'pets'
      const uploadedUrl = await supabaseStorage.uploadImage(blob, 'pet-avatars', folder)
      // Prefer cloud URL if valid HTTPS; otherwise persist compact compressed dataUrl
      const finalUrl = uploadedUrl && uploadedUrl.startsWith('http') ? uploadedUrl : dataUrl
      onChange({
        avatarUrl: finalUrl,
        avatarEmoji: species === 'cat' ? '🐱' : '🐶',
      })
    } catch {
      setUploadError('Could not process that image. Please try a JPG, PNG, or WebP photo.')
    } finally {
      setIsUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose a valid image file (JPG, PNG, or WebP).')
      return
    }
    void processSelectedPhoto(file)
  }

  const handleCapturePhoto = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    canvas.toBlob(
      (blob) => {
        handleCloseCamera()
        if (blob) {
          void processSelectedPhoto(blob)
        }
      },
      'image/jpeg',
      0.9
    )
  }

  const isCustomPhoto =
    Boolean(avatarUrl) && !samples.some((s) => s.url === avatarUrl)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-foreground/70">
          Pet Photo or Sample Avatar
        </label>
        {isCustomPhoto && (
          <button
            type="button"
            onClick={() => onChange({ avatarUrl: samples[0].url, avatarEmoji: samples[0].emoji })}
            className="text-[11px] font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            Reset to sample
          </button>
        )}
      </div>

      {/* Preview + Upload / Take Photo Controls */}
      <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-foreground/10 bg-background/40 p-3.5">
        <div className="relative size-18 shrink-0 overflow-hidden rounded-full border-2 border-brand-sage/60 bg-amber-100/70 dark:bg-amber-500/15 shadow-sm flex items-center justify-center">
          {isUploading ? (
            <Loader2 className="size-6 animate-spin text-brand-accent" />
          ) : avatarUrl ? (
            <img src={avatarUrl} alt={`${petName} preview`} className="h-full w-full object-cover" />
          ) : (
            <span className="text-3xl leading-none">{avatarEmoji}</span>
          )}
        </div>

        <div className="flex-1 w-full space-y-2 text-center sm:text-left">
          <p className="text-xs font-medium text-muted-foreground">
            Pick one of 4 sample avatars below, or add a real photo of {petName || 'your pet'}.
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/15 bg-card px-3 py-1.5 text-xs font-bold text-foreground hover:border-brand-sage/60 hover:bg-brand-sage/10 transition cursor-pointer disabled:opacity-50"
            >
              <Upload className="size-3.5 text-brand-accent" />
              <span>Upload Photo</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCamera}
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/15 bg-card px-3 py-1.5 text-xs font-bold text-foreground hover:border-brand-sage/60 hover:bg-brand-sage/10 transition cursor-pointer disabled:opacity-50"
            >
              <Camera className="size-3.5 text-brand-accent" />
              <span>Take Photo</span>
            </button>
          </div>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={cameraFallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Live Camera Viewfinder */}
      {isCameraOpen && (
        <div className="rounded-2xl border border-brand-sage/40 bg-black/90 p-3 space-y-2.5 animate-fade-in">
          <div className="flex items-center justify-between text-xs text-white/80">
            <span className="font-semibold">Take Pet Photo</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment'
                  setFacingMode(next)
                  void startCamera(next)
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <RefreshCw className="size-3" />
                Flip
              </button>
              <button
                type="button"
                onClick={handleCloseCamera}
                className="rounded-lg bg-white/10 p-1 text-white hover:bg-white/20 cursor-pointer"
                aria-label="Close camera"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {cameraError ? (
            <p className="py-4 text-center text-xs text-rose-300">{cameraError}</p>
          ) : (
            <div className="relative mx-auto aspect-square max-h-56 overflow-hidden rounded-xl bg-black">
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
            </div>
          )}

          {!cameraError && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="inline-flex items-center gap-2 rounded-full bg-brand-sage px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-brand-sage/90 cursor-pointer"
              >
                <Camera className="size-3.5" />
                Capture Photo
              </button>
            </div>
          )}
        </div>
      )}

      {uploadError && <p className="text-xs font-medium text-rose-500">{uploadError}</p>}

      {/* 4 Curated Sample Avatars */}
      <div className="grid grid-cols-4 gap-2.5">
        {samples.map((sample) => {
          const isSelected = avatarUrl === sample.url
          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => onChange({ avatarUrl: sample.url, avatarEmoji: sample.emoji })}
              className={`group relative flex flex-col items-center gap-1.5 rounded-xl border p-2 transition cursor-pointer ${
                isSelected
                  ? 'border-brand-sage bg-brand-sage/15 ring-2 ring-brand-sage/40 shadow-xs'
                  : 'border-foreground/15 bg-card hover:border-foreground/30 hover:bg-muted/40'
              }`}
            >
              <img
                src={sample.url}
                alt={sample.label}
                className="size-11 rounded-full object-cover shadow-2xs transition-transform group-hover:scale-105"
              />
              <span className="text-[11px] font-semibold text-foreground/80">{sample.label}</span>
              {isSelected && (
                <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-brand-sage text-white">
                  <Check className="size-2.5" />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
