import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ScanLine,
  BookmarkPlus,
  Utensils,
  RotateCcw,
  CheckCircle,
  Sparkles,
  ArrowLeft,
  ChevronRight,
  Info,
  Layers,
  AlertTriangle,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useToast } from '../context/ToastContext'
import type { FoodItem } from '../types'
import ScannerUpload, {
  type ScannedFoodData,
} from '../components/food-scanner/ScannerUpload'
import ScanningAnimation from '../components/food-scanner/ScanningAnimation'
import ExtractedDataEditor from '../components/food-scanner/ExtractedDataEditor'
import VerdictCard from '../components/food-scanner/VerdictCard'
import AlternativeSuggestions from '../components/food-scanner/AlternativeSuggestions'
import { pricePerCalorie, estimateCaloriesPer100g, getDefaultMoisturePct } from '../utils/calories'

type ScannerMode = 'upload' | 'scanning' | 'results'

export default function FoodScannerPage() {
  const navigate = useNavigate()
  const { activePet, pets, setActivePet, addCustomFood } = useApp()
  const { addToast } = useToast()

  const [mode, setMode] = useState<ScannerMode>('upload')
  const [scannedData, setScannedData] = useState<ScannedFoodData | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(undefined)
  const [isSavedToLibrary, setIsSavedToLibrary] = useState<boolean>(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [editRequestCount, setEditRequestCount] = useState<number>(0)
  const abortControllerRef = useRef<AbortController | null>(null)
  const activeScanIdRef = useRef(0)
  const editorSectionRef = useRef<HTMLDivElement | null>(null)

  // Abort any in-flight scan request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  // Begin scanning immediately while Gemini Vision runs in the background
  const handleScanBegin = (url: string, controller: AbortController): number => {
    abortControllerRef.current?.abort()
    activeScanIdRef.current += 1
    abortControllerRef.current = controller
    setScanError(null)
    setPreviewUrl(url)
    setScannedData(null)
    setIsSavedToLibrary(false)
    setMode('scanning')
    return activeScanIdRef.current
  }

  // Gemini Vision returned parsed label data
  const handleScanSuccess = (data: ScannedFoodData, url?: string) => {
    abortControllerRef.current = null
    const hasExplicitTargetSpecies = data.targetSpecies === 'dog' || data.targetSpecies === 'cat'
    const adaptedData: ScannedFoodData = {
      ...data,
      species: hasExplicitTargetSpecies
        ? data.targetSpecies === 'dog'
          ? 'dog'
          : 'cat'
        : activePet
          ? activePet.species
          : data.species,
    }
    setScannedData(adaptedData)
    setEditRequestCount(0)
    if (url) setPreviewUrl(url)
    setMode('results')

    const isUnreadableLabel =
      adaptedData.hasReadableNutritionLabel === false ||
      adaptedData.detectedCategory === 'front_of_pack_no_label' ||
      (adaptedData.hasGuaranteedAnalysis === false &&
        adaptedData.detectedCategory !== 'whole_or_human_food')

    if (adaptedData.isFoodItem === false || adaptedData.labelRejectionReason === 'not_food') {
      addToast('Not a pet food nutrition label — please retake or upload a label photo.', 'info')
    } else if (isUnreadableLabel) {
      const reasonToast: Record<string, string> = {
        front_of_pack: 'Front packaging detected — flip the bag to scan the back nutrition label.',
        blurry_or_glare: 'Label text is too blurry or glared — please retake a clearer close-up.',
        cropped_label: 'Nutrition table is cut off — please capture the full Guaranteed Analysis table.',
      }
      addToast(
        reasonToast[adaptedData.labelRejectionReason || ''] ||
          'Readable nutrition label needed — please scan the back label or enter values manually.',
        'info'
      )
    } else {
      addToast('Food label analyzed successfully!', 'success')
    }
  }

  // Open ExtractedDataEditor and scroll to it for manual entry
  const handleEnterManually = () => {
    setEditRequestCount((c) => c + 1)
    window.setTimeout(() => {
      editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
  }

  // Gemini Vision failed or returned empty
  const handleScanError = (errorMessage: string) => {
    abortControllerRef.current = null
    setScanError(errorMessage)
    setMode('upload')
    addToast(errorMessage, 'error')
  }

  // Update preview/imageUrl when background Supabase upload completes
  const handleImageUploaded = (cloudUrl: string, scanId: number) => {
    if (scanId !== activeScanIdRef.current) return
    setPreviewUrl(cloudUrl)
    setScannedData((prev) => (prev ? { ...prev, imageUrl: cloudUrl } : prev))
  }

  // Cancel scanning
  const handleCancelScan = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    activeScanIdRef.current += 1
    setMode('upload')
    addToast('Scan cancelled', 'info')
  }

  // Reset to scan another label
  const handleReset = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    activeScanIdRef.current += 1
    setScannedData(null)
    setPreviewUrl(undefined)
    setScanError(null)
    setIsSavedToLibrary(false)
    setMode('upload')
  }

  // Update extracted values
  const handleUpdateData = (updated: ScannedFoodData) => {
    setScannedData(updated)
    setIsSavedToLibrary(false)
    addToast('Nutrition values updated.', 'info')
  }

  // Save to Food Library
  const handleSaveToLibrary = () => {
    if (!scannedData) return

    const price = scannedData.price ?? 0
    const packageWeight = scannedData.packageWeight ?? 1000
    const caloriesPer100g =
      scannedData.calories ??
      scannedData.caloriesPer100g ??
      estimateCaloriesPer100g({
        protein: scannedData.protein ?? scannedData.crudeProteinPct,
        fat: scannedData.fat ?? scannedData.crudeFatPct,
        fiber: scannedData.fiber ?? scannedData.crudeFiberPct,
        moisture: scannedData.moisture ?? scannedData.moisturePct,
        category: scannedData.category,
      }) ??
      (scannedData.category === 'wet' ? 85 : 350)

    const calcPricePerCal = pricePerCalorie(price, packageWeight, caloriesPer100g) ?? undefined

    const newFood: Omit<FoodItem, 'id' | 'verified' | 'isCustom'> = {
      name: scannedData.productName || scannedData.product || 'Scanned Pet Food',
      brand: scannedData.brand || 'Custom Brand',
      species: [scannedData.species],
      category: scannedData.category,
      lifeStageSuitability: ['adult'],
      caloriesPer100g,
      protein: scannedData.protein ?? scannedData.crudeProteinPct ?? 20,
      fat: scannedData.fat ?? scannedData.crudeFatPct ?? 10,
      fiber: scannedData.fiber ?? scannedData.crudeFiberPct ?? 4,
      moisture: scannedData.moisture ?? scannedData.moisturePct ?? getDefaultMoisturePct(scannedData.category),
      servingSize: 100,
      servingUnit: 'g',
      price,
      packageSize: packageWeight,
      pricePerCalorie: calcPricePerCal,
    }

    addCustomFood(newFood)
    setIsSavedToLibrary(true)
    addToast(`"${newFood.name}" saved to your Food Library!`, 'success')
  }

  // Log as Meal Now -> redirect to /meal-tracker with prefilled food state
  const handleLogMeal = () => {
    if (!scannedData) return

    // Auto-save to custom food first if not yet saved
    if (!isSavedToLibrary) {
      handleSaveToLibrary()
    }

    const caloriesPer100g =
      scannedData.calories ??
      scannedData.caloriesPer100g ??
      estimateCaloriesPer100g({
        protein: scannedData.protein ?? scannedData.crudeProteinPct,
        fat: scannedData.fat ?? scannedData.crudeFatPct,
        fiber: scannedData.fiber ?? scannedData.crudeFiberPct,
        moisture: scannedData.moisture ?? scannedData.moisturePct,
        category: scannedData.category,
      }) ??
      (scannedData.category === 'wet' ? 85 : 350)

    const prefillFood = {
      name: scannedData.productName || scannedData.product || 'Scanned Pet Food',
      brand: scannedData.brand,
      caloriesPer100g,
      protein: scannedData.protein ?? scannedData.crudeProteinPct ?? 20,
      fat: scannedData.fat ?? scannedData.crudeFatPct ?? 10,
      fiber: scannedData.fiber ?? scannedData.crudeFiberPct ?? 4,
      portion: 100,
      unit: 'g' as const,
      species: scannedData.species,
      category: scannedData.category,
    }

    navigate('/meal-tracker', {
      state: { prefillFood },
    })
    addToast(`Ready to log "${scannedData.productName || scannedData.product}" for your pet!`, 'info')
  }

  // Select an alternative food
  const handleSelectAlternative = (alt: FoodItem) => {
    if (!scannedData) return

    setScannedData({
      ...scannedData,
      productName: alt.name,
      product: alt.name,
      brand: alt.brand,
      species: alt.species[0] || 'dog',
      category: alt.category,
      calories: alt.caloriesPer100g,
      caloriesPer100g: alt.caloriesPer100g,
      protein: alt.protein,
      crudeProteinPct: alt.protein,
      fat: alt.fat,
      crudeFatPct: alt.fat,
      fiber: alt.fiber,
      crudeFiberPct: alt.fiber,
      moisture: alt.moisture,
      moisturePct: alt.moisture,
      packageWeight: alt.packageSize,
      price: alt.price,
      confidence: 'high',
      hasGuaranteedAnalysis: true,
      hasReadableNutritionLabel: true,
      labelRejectionReason: null,
      detectedCategory: 'pet_food_label',
    })
    setIsSavedToLibrary(true)
    addToast(`Switched comparison to ${alt.name}`, 'info')
  }

  return (
    <div className="min-h-screen bg-background/30 pb-20 pt-8 sm:pt-12 px-4 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-[1600px]">
        {/* Top Navigation & Pet Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-foreground/10 pb-4">
          <div className="flex items-center gap-2">
            {mode === 'results' ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/15 bg-card px-3 py-2 text-xs font-semibold text-foreground shadow-xs hover:bg-background/50 transition"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Scan Another Label</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 text-sm text-foreground/60">
                <ScanLine className="h-4 w-4 text-brand-accent" />
                <span className="font-semibold text-foreground">Nutrition Scanner</span>
                <ChevronRight className="h-3.5 w-3.5" />
                <span>{mode === 'upload' ? 'Upload Label' : 'Analyzing'}</span>
              </div>
            )}
          </div>

          {/* Active Pet Selector */}
          {pets.length > 0 && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-foreground/10 bg-card px-3.5 py-1.5 shadow-xs">
              <span className="text-xs font-medium text-foreground/60">Scanning for:</span>
              <div className="flex items-center gap-1.5">
                <span className="text-base">{activePet?.avatarEmoji || '🐾'}</span>
                <select
                  value={activePet?.id || ''}
                  onChange={(e) => setActivePet(e.target.value)}
                  className="rounded-lg bg-transparent text-xs font-bold text-foreground focus:outline-none cursor-pointer"
                >
                  {pets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.species === 'dog' ? 'Dog' : 'Cat'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* MODE 1: Upload View */}
        {mode === 'upload' && (
          <div className="animate-fade-in">
            <ScannerUpload
              onScanBegin={handleScanBegin}
              onScanSuccess={handleScanSuccess}
              onScanError={handleScanError}
              onImageUploaded={handleImageUploaded}
              activePet={activePet}
              externalError={scanError}
            />
          </div>
        )}

        {/* MODE 2: Scanning View (active while Gemini Vision processes the image) */}
        {mode === 'scanning' && (
          <div className="animate-fade-in py-8">
            <ScanningAnimation
              previewUrl={previewUrl}
              onCancel={handleCancelScan}
            />
          </div>
        )}

        {/* MODE 3: Results View */}
        {mode === 'results' && scannedData && (() => {
          const isNotFood =
            scannedData.isFoodItem === false || scannedData.labelRejectionReason === 'not_food'
          const isLabelUnreadable =
            scannedData.hasReadableNutritionLabel === false ||
            scannedData.detectedCategory === 'front_of_pack_no_label' ||
            (scannedData.hasGuaranteedAnalysis === false &&
              scannedData.detectedCategory !== 'whole_or_human_food')

          return (
          <div className="animate-slide-up space-y-8">
            {isNotFood ? (
              <div className="rounded-2xl border-2 border-amber-300 dark:border-amber-400/30 bg-amber-50/90 dark:bg-amber-500/15 p-8 text-center shadow-sm space-y-4 max-w-xl mx-auto my-8">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-8 w-8" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl font-bold text-amber-950 dark:text-amber-300">
                    Not a Food Item Detected
                  </h2>
                  <p className="text-sm text-amber-900/80 dark:text-amber-300 leading-relaxed">
                    {scannedData.suitabilityNote ||
                      'The captured or uploaded image does not appear to be pet food packaging or a nutrition label. Please retake or upload a clear photo of the Guaranteed Analysis table.'}
                  </p>
                </div>
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-amber-700 transition cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Retake / Upload Back Label</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Action Bar Header */}
                <div className="rounded-2xl border border-foreground/10 bg-card p-4 sm:p-5 shadow-sm">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        {isLabelUnreadable ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Nutrition Label Required
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-sage/10 px-2.5 py-0.5 text-xs font-bold text-brand-accent">
                            <Sparkles className="h-3.5 w-3.5" />
                            Analysis Completed
                          </span>
                        )}
                        <span className="text-xs text-foreground/50">
                          ID: #{Math.abs(scannedData.productName.length * 4829).toString().slice(0, 5)}
                        </span>
                      </div>
                      <h1 className="font-display mt-1 text-xl font-bold text-foreground sm:text-2xl">
                        {scannedData.productName}
                      </h1>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {!isLabelUnreadable && (
                        <>
                          <button
                            type="button"
                            onClick={handleSaveToLibrary}
                            disabled={isSavedToLibrary}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition shadow-xs ${
                              isSavedToLibrary
                                ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-400/30 cursor-default'
                                : 'border border-foreground/20 bg-card text-foreground hover:border-brand-sage hover:bg-background/50'
                            }`}
                          >
                            {isSavedToLibrary ? (
                              <>
                                <CheckCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                                <span>Saved in Library</span>
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="h-4 w-4 text-brand-accent" />
                                <span>Save to Food Library</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={handleLogMeal}
                            className="inline-flex items-center gap-2 rounded-xl bg-brand-dark px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand-sage transition active:scale-[0.98]"
                          >
                            <Utensils className="h-4 w-4 text-amber-300" />
                            <span>Log as Meal Now</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/15 bg-card p-2.5 text-xs font-medium text-foreground hover:bg-background/60 transition"
                        title="Scan another label"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Two-Column Layout */}
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                  {/* Left Column (5 Cols): Extracted Data Editor & Thumbnail Preview */}
                  <div className="space-y-6 lg:col-span-5">
                    {/* Photo Thumbnail / Label Snapshot Card */}
                    {previewUrl ? (
                      <div className="overflow-hidden rounded-2xl border border-foreground/10 bg-card shadow-sm">
                        <div className="border-b border-foreground/10 px-4 py-2.5 text-xs font-bold text-foreground flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Layers className="h-3.5 w-3.5 text-brand-accent" />
                            Scanned Packaging Snapshot
                          </span>
                          <span className="text-[11px] text-foreground/50 font-normal">
                            Original Photo
                          </span>
                        </div>
                        <div className="max-h-80 w-full overflow-hidden bg-brand-dark/5 flex items-center justify-center">
                          <img
                            src={previewUrl}
                            alt="Scanned Food Label"
                            className="max-h-80 w-full object-contain"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-foreground/10 bg-gradient-to-r from-brand-sage/15 to-brand-dark/5 p-4 text-xs text-foreground flex items-center gap-3">
                        <div className="rounded-xl bg-brand-sage/20 p-2 text-brand-accent">
                          <Sparkles className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-bold">Sample Preset Loaded</p>
                          <p className="text-foreground/70">
                            {scannedData.sampleLabel || 'Pre-verified nutritional package profile'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Extracted Data Editor Panel */}
                    <div ref={editorSectionRef}>
                      <ExtractedDataEditor
                        data={scannedData}
                        onUpdate={handleUpdateData}
                        openEditTrigger={editRequestCount}
                      />
                    </div>

                    {/* Helpful Philippine Tip */}
                    <div className="rounded-2xl border border-foreground/10 bg-card p-4 text-xs text-foreground/70 flex items-start gap-2.5 shadow-xs">
                      <Info className="h-4 w-4 text-brand-accent shrink-0 mt-0.5" />
                      <p>
                        <strong>Tip sa pagpapakain:</strong> You can edit any value in the form above if your package has different numbers. Your verdict and price per calorie recalculate in real-time.
                      </p>
                    </div>
                  </div>

                  {/* Right Column (7 Cols): Verdict Card & Alternative Suggestions */}
                  <div className="space-y-6 lg:col-span-7">
                    {/* Suitability Verdict Card (or Tailored Unreadable-Label Retry Card) */}
                    <VerdictCard
                      data={scannedData}
                      activePet={activePet}
                      onScanBackLabel={handleReset}
                      onEnterManually={handleEnterManually}
                    />

                    {/* Value & Budget Comparison + Smart Alternatives (only once nutrition label is readable) */}
                    {!isLabelUnreadable && (
                      <AlternativeSuggestions
                        data={scannedData}
                        onSelectAlternative={handleSelectAlternative}
                      />
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          )
        })()}
      </div>
    </div>
  )
}
