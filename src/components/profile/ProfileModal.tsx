import { useState, useRef, useEffect } from 'react'
import {
  X,
  Camera,
  Upload,
  RefreshCw,
  Loader2,
  User as UserIcon,
  Mail,
  Shield,
  Save,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useApp } from '../../context/AppContext'
import { useToast } from '../../context/ToastContext'
import { supabaseStorage } from '../../services/supabase-storage'

interface ProfileModalProps {
  isOpen: boolean
  onClose: () => void
}

const PRESET_AVATARS = [
  { label: 'Fur Parent', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=AnimealOwner' },
  { label: 'Cat Lover', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=CatMom' },
  { label: 'Dog Lover', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=DogDad' },
  { label: 'Vet Hero', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=PinoyVet' },
  { label: 'Family Member', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=MariaSantos' },
  { label: 'Mealie Mascot', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=MealieAssistant' },
]

async function compressProfileAvatar(
  file: File | Blob,
): Promise<{ uploadBlob: Blob; compactDataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const minSide = Math.min(img.width, img.height)
      const sx = (img.width - minSide) / 2
      const sy = (img.height - minSide) / 2

      // 384x384 high-clarity square blob for Supabase Storage
      const uploadCanvas = document.createElement('canvas')
      uploadCanvas.width = 384
      uploadCanvas.height = 384
      const uploadCtx = uploadCanvas.getContext('2d')
      if (!uploadCtx) {
        reject(new Error('Canvas context unavailable'))
        return
      }
      uploadCtx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 384, 384)

      // Compact 160x160 fallback dataUrl (~6-9 KB) so JWT metadata stays small if offline/no bucket
      const fallbackCanvas = document.createElement('canvas')
      fallbackCanvas.width = 160
      fallbackCanvas.height = 160
      const fallbackCtx = fallbackCanvas.getContext('2d')
      if (fallbackCtx) {
        fallbackCtx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 160, 160)
      }
      const compactDataUrl = (fallbackCtx ? fallbackCanvas : uploadCanvas).toDataURL(
        'image/jpeg',
        0.78,
      )

      uploadCanvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode profile photo'))
            return
          }
          resolve({ uploadBlob: blob, compactDataUrl })
        },
        'image/jpeg',
        0.85,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Failed to load selected image'))
    }
    img.src = objectUrl
  })
}

export default function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
  const { user, updateProfile } = useAuth()
  const { refreshCareNetwork } = useApp()
  const { addToast } = useToast()

  const [fullName, setFullName] = useState(user?.fullName || '')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || PRESET_AVATARS[0].url)
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)

  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [streamTick, setStreamTick] = useState(0)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  useEffect(() => {
    if (!isOpen) {
      stopCamera()
    }
  }, [isOpen])

  useEffect(() => {
    if (isCameraOpen && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current
      }
      void videoRef.current.play().catch(() => {})
    }
  }, [isCameraOpen, streamTick])

  if (!isOpen) return null

  const handleModalClose = () => {
    stopCamera()
    setIsCameraOpen(false)
    setCameraError(null)
    setPhotoError(null)
    onClose()
  }

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    stopCamera()
    setCameraError(null)

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setIsCameraOpen(false)
      cameraFallbackInputRef.current?.click()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      streamRef.current = stream
      setStreamTick((t) => t + 1)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
    } catch {
      setCameraError(
        'Camera permission was denied or unavailable. You can upload a photo from your device instead.',
      )
    }
  }

  const handleOpenCamera = () => {
    setPhotoError(null)
    setIsCameraOpen(true)
    void startCamera(facingMode)
  }

  const handleCloseCamera = () => {
    stopCamera()
    setIsCameraOpen(false)
    setCameraError(null)
  }

  const processSelectedPhoto = async (file: File | Blob) => {
    setPhotoError(null)
    setIsUploadingPhoto(true)
    try {
      const { uploadBlob, compactDataUrl } = await compressProfileAvatar(file)
      const folder = user?.id && user.id !== 'demo-user-id' ? user.id : 'profiles'
      const uploadedUrl = await supabaseStorage.uploadImage(uploadBlob, 'pet-avatars', folder)
      const finalUrl =
        uploadedUrl && uploadedUrl.startsWith('http') ? uploadedUrl : compactDataUrl
      setAvatarUrl(finalUrl)
      addToast('Profile photo ready! Click Save Changes to apply.', 'info')
    } catch {
      setPhotoError('Could not process that photo. Please try a JPG, PNG, or WebP image.')
    } finally {
      setIsUploadingPhoto(false)
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a valid image file (JPG, PNG, or WebP).')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      addToast('Image size exceeds 10MB. Please choose a smaller photo.', 'warning')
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

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, 0, 0)

    canvas.toBlob(
      (blob) => {
        handleCloseCamera()
        if (blob) {
          void processSelectedPhoto(blob)
        }
      },
      'image/jpeg',
      0.9,
    )
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isUploadingPhoto) return
    setIsSaving(true)

    try {
      const { error } = await updateProfile({
        fullName: fullName.trim(),
        avatarUrl,
      })

      if (error) {
        addToast(`Failed to update profile: ${error.message}`, 'error')
      } else {
        void refreshCareNetwork().catch(() => {})
        addToast('Profile updated successfully! 🐾', 'success')
        handleModalClose()
      }
    } catch {
      addToast('Profile saved locally.', 'success')
      handleModalClose()
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleModalClose()
      }}
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-card dark:bg-card border border-border dark:border-border shadow-2xl overflow-hidden flex flex-col max-h-[min(90vh,calc(100dvh-2rem))]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/80 dark:border-border bg-muted/50 dark:bg-card/40">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-full bg-brand-sage/10 text-brand-accent flex items-center justify-center">
              <UserIcon className="size-4" />
            </div>
            <div>
              <h2
                id="profile-modal-title"
                className="font-bold text-base text-foreground dark:text-white"
              >
                My Profile
              </h2>
              <p className="text-xs text-muted-foreground dark:text-muted-foreground">
                Customize your pet parent account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleModalClose}
            aria-label="Close profile modal"
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSave} className="p-6 space-y-6 overflow-y-auto custom-scrollbar flex-1">
          {/* Avatar Section */}
          <div className="flex flex-col items-center text-center space-y-3.5">
            <div className="relative group">
              <div className="size-24 rounded-full overflow-hidden ring-4 ring-brand-sage/20 shadow-md bg-muted dark:bg-card flex items-center justify-center">
                {isUploadingPhoto ? (
                  <Loader2 className="size-7 animate-spin text-brand-accent" />
                ) : avatarUrl ? (
                  <img src={avatarUrl} alt="Profile avatar" className="w-full h-full object-cover" />
                ) : (
                  <UserIcon className="size-10 text-muted-foreground" />
                )}
              </div>
              <button
                type="button"
                onClick={handleOpenCamera}
                disabled={isUploadingPhoto}
                className="absolute bottom-0 right-0 size-8 rounded-full bg-brand-sage text-white flex items-center justify-center shadow-lg hover:bg-brand-sage/90 cursor-pointer transition transform hover:scale-110 disabled:opacity-50"
                title="Take Photo"
                aria-label="Take profile photo"
              >
                <Camera className="size-4" />
              </button>
            </div>

            {/* Upload Photo & Take Photo Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingPhoto}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:border-brand-sage/60 hover:bg-brand-sage/10 px-3.5 py-2 text-xs font-bold text-foreground transition cursor-pointer disabled:opacity-50"
              >
                <Upload className="size-3.5 text-brand-accent" />
                <span>Upload Photo</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCamera}
                disabled={isUploadingPhoto}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:border-brand-sage/60 hover:bg-brand-sage/10 px-3.5 py-2 text-xs font-bold text-foreground transition cursor-pointer disabled:opacity-50"
              >
                <Camera className="size-3.5 text-brand-accent" />
                <span>Take Photo</span>
              </button>
            </div>

            {/* Hidden File & Mobile Camera Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileUpload}
            />
            <input
              ref={cameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={handleFileUpload}
            />

            {/* Live Camera Viewfinder */}
            {isCameraOpen && (
              <div className="w-full rounded-2xl border border-brand-sage/40 bg-black/90 p-3 space-y-2.5 animate-fade-in text-left">
                <div className="flex items-center justify-between text-xs text-white/85">
                  <span className="font-semibold">Take Profile Photo</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = facingMode === 'user' ? 'environment' : 'user'
                        setFacingMode(next)
                        void startCamera(next)
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
                    >
                      <RefreshCw className="size-3" />
                      <span>Flip</span>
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
                  <div className="py-4 text-center space-y-2">
                    <p className="text-xs text-rose-300 px-2">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseCamera()
                        cameraFallbackInputRef.current?.click()
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
                    >
                      <Upload className="size-3.5" />
                      <span>Choose from Device Instead</span>
                    </button>
                  </div>
                ) : (
                  <div className="relative mx-auto aspect-square max-h-56 overflow-hidden rounded-2xl bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`h-full w-full object-cover ${
                        facingMode === 'user' ? '-scale-x-100' : ''
                      }`}
                    />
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
                      <span>Capture Photo</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {photoError && (
              <p className="text-xs font-medium text-destructive">{photoError}</p>
            )}

            {/* Preset Avatars */}
            <div className="pt-1 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground dark:text-muted-foreground">
                Or choose a preset avatar below:
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {PRESET_AVATARS.map((preset) => {
                  const isSelected = avatarUrl === preset.url
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setAvatarUrl(preset.url)}
                      className={`size-11 rounded-full p-0.5 border-2 transition transform hover:scale-105 cursor-pointer ${
                        isSelected
                          ? 'border-brand-sage ring-2 ring-brand-sage/40 scale-105'
                          : 'border-transparent hover:border-border'
                      }`}
                      title={preset.label}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-full h-full rounded-full object-cover bg-muted dark:bg-card"
                      />
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Form Fields */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-muted-foreground dark:text-muted-foreground uppercase tracking-wider mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Maria Santos"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border dark:border-border bg-card dark:bg-card text-sm font-medium text-foreground dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-sage/40 focus:border-brand-sage transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-muted-foreground dark:text-muted-foreground uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input
                  type="email"
                  value={user?.email || 'user@animeal.ph'}
                  disabled
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border/60 dark:border-border bg-background dark:bg-card/50 text-sm font-medium text-muted-foreground cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Account Role / Tier badge */}
          <div className="rounded-2xl bg-background/60 dark:bg-card/60 border border-border/80 dark:border-border p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield className="size-4 text-brand-accent" />
              <div>
                <p className="text-xs font-bold text-foreground dark:text-white">
                  Care Network Account
                </p>
                <p className="text-[11px] text-muted-foreground dark:text-muted-foreground">
                  Shared Pet Care Member
                </p>
              </div>
            </div>
            <span className="text-xs font-bold bg-brand-sage/15 text-brand-accent px-2.5 py-1 rounded-full">
              Active Member
            </span>
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleModalClose}
              className="px-4 py-2.5 rounded-xl border border-border dark:border-border text-xs font-bold text-muted-foreground dark:text-muted-foreground hover:bg-muted dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingPhoto}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-sage text-white text-xs font-bold shadow-md hover:bg-brand-sage/90 transition transform active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Save className="size-4" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
