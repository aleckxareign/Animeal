import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react'
import {
  MapPin,
  Phone,
  AlertCircle,
  Search,
  Navigation,
  List,
  Map as MapIcon,
  Loader2,
  Sparkles,
  Clock,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  X,
  Building2,
} from 'lucide-react'
import { vets as fallbackVets } from '../../data/vets'
import type { Vet } from '../../types'
import { isSupabaseConfigured } from '../../lib/supabase'
import { supabaseDb } from '../../services/supabase-db'
import {
  calculateDistanceKm,
  formatDistanceString,
  getGoogleMapsRoutingUrl,
  reverseGeocodeCoords,
  geocodeLocationName,
  fetchLiveNearbyVetsFromApi,
  autocompleteLocation,
  type UserCoords,
  type LocationSuggestion,
} from '../../services/vet-proximity'
import type { VetMapVet } from './VetMap'

const VetMap = lazy(() => import('./VetMap'))

const INITIAL_COUNT = 3
const LOCATION_STORAGE_KEY = 'animeal_user_location'

const FALLBACK_COORDS_BY_NAME = new Map<string, { latitude: number; longitude: number }>(
  fallbackVets
    .filter((v) => typeof v.latitude === 'number' && typeof v.longitude === 'number')
    .map((v) => [
      v.name.trim().toLowerCase(),
      { latitude: v.latitude as number, longitude: v.longitude as number },
    ])
)

/**
 * Hydrates missing GPS coordinates from known fallback clinics and deduplicates by name + city.
 */
function normalizeAndDeduplicateVets(list: Vet[]): Vet[] {
  const byKey = new Map<string, Vet>()

  for (const item of list) {
    const cleanName = (item.name || '').trim()
    const cleanCity = (item.city || '').trim()
    const key = `${cleanName.toLowerCase()}|${cleanCity.toLowerCase()}`

    const hasValidCoords =
      typeof item.latitude === 'number' &&
      Number.isFinite(item.latitude) &&
      typeof item.longitude === 'number' &&
      Number.isFinite(item.longitude)

    const fallbackCoords = FALLBACK_COORDS_BY_NAME.get(cleanName.toLowerCase())
    const hydrated: Vet = hasValidCoords
      ? item
      : fallbackCoords
        ? { ...item, latitude: fallbackCoords.latitude, longitude: fallbackCoords.longitude }
        : item

    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, hydrated)
    } else {
      const existingHasCoords =
        typeof existing.latitude === 'number' && typeof existing.longitude === 'number'
      const hydratedHasCoords =
        typeof hydrated.latitude === 'number' && typeof hydrated.longitude === 'number'
      if (!existingHasCoords && hydratedHasCoords) {
        byKey.set(key, hydrated)
      }
    }
  }

  return Array.from(byKey.values())
}

function saveLocationToStorage(coords: UserCoords) {
  try {
    localStorage.setItem(
      LOCATION_STORAGE_KEY,
      JSON.stringify({
        latitude: coords.latitude,
        longitude: coords.longitude,
        city: coords.city,
        displayName: coords.displayName,
        source: coords.source,
        savedAt: Date.now(),
      })
    )
  } catch {
    /* storage full or private mode */
  }
}

function loadLocationFromStorage(): UserCoords | null {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (Date.now() - (data.savedAt || 0) > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(LOCATION_STORAGE_KEY)
      return null
    }
    return data as UserCoords
  } catch {
    return null
  }
}

export default function NearbyVets() {
  const [initialSavedLocation] = useState<UserCoords | null>(() => loadLocationFromStorage())

  const [allVets, setAllVets] = useState<Vet[]>(() => normalizeAndDeduplicateVets(fallbackVets))
  const [searchQuery, setSearchQuery] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([])
  const [isFetchingSuggestions, setIsFetchingSuggestions] = useState(false)
  const [isSearchingLocation, setIsSearchingLocation] = useState(false)
  const [filterEmergency, setFilterEmergency] = useState(false)
  const [filterOpenNow, setFilterOpenNow] = useState(false)
  const [selectedVet, setSelectedVet] = useState<Vet | null>(() => fallbackVets[0] ?? null)
  const [userLocation, setUserLocation] = useState<UserCoords | undefined>(
    () => initialSavedLocation ?? undefined
  )
  const [isLocating, setIsLocating] = useState(false)
  const [locationStatus, setLocationStatus] = useState<
    'idle' | 'success' | 'denied' | 'unsupported'
  >(() => (initialSavedLocation ? 'success' : 'idle'))
  const [locationSubtitle, setLocationSubtitle] = useState(() =>
    initialSavedLocation
      ? initialSavedLocation.source === 'gps'
        ? `Clinics near ${initialSavedLocation.displayName || initialSavedLocation.city || 'Your Location'}`
        : `Clinics in ${initialSavedLocation.city || 'your area'}`
      : 'Tap to sort clinics by your location'
  )
  const [currentRegionName, setCurrentRegionName] = useState(() =>
    initialSavedLocation
      ? `Clinics near ${initialSavedLocation.displayName || initialSavedLocation.city || 'Your Location'}`
      : 'Metro Manila & Rizal area directory'
  )
  const [mobileTab, setMobileTab] = useState<'list' | 'map'>('list')
  const [expanded, setExpanded] = useState(false)
  const [expandedClinicId, setExpandedClinicId] = useState<number | string | null>(null)

  const searchContainerRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasAutoRequestedLocation = useRef(false)

  // Close search suggestions on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // 1. Initial Load: Fetch cloud vets from Supabase (if configured) and normalize/deduplicate
  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    supabaseDb
      .getVets()
      .then((cloudVets) => {
        if (!active || !cloudVets || cloudVets.length === 0) return
        const cleaned = normalizeAndDeduplicateVets(cloudVets)
        setAllVets(cleaned)
        setSelectedVet((prev) => prev ?? cleaned[0] ?? null)
      })
      .catch(() => {
        // Keep normalized fallback clinics visible
      })
    return () => {
      active = false
    }
  }, [])

  // Helper: After getting coordinates, fetch live OSM vets and merge with fallback
  const fetchAndMergeVets = useCallback(async (lat: number, lon: number) => {
    try {
      let liveVets = await fetchLiveNearbyVetsFromApi(lat, lon, 50)
      if (liveVets.length < 5) {
        const widerVets = await fetchLiveNearbyVetsFromApi(lat, lon, 100)
        if (widerVets.length > liveVets.length) {
          liveVets = widerVets
        }
      }
      const merged = normalizeAndDeduplicateVets([...liveVets, ...fallbackVets])
      setAllVets(merged)
      setSelectedVet(merged[0] ?? null)
    } catch (apiErr) {
      console.warn('Could not fetch live OSM clinics:', apiErr)
    }
  }, [])

  // 2. One-Tap Live GPS Location Detection
  const handleRequestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationStatus('unsupported')
      return
    }

    setIsLocating(true)
    setLocationStatus('idle')

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const userCoords: UserCoords = {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          source: 'gps',
        }
        setUserLocation(userCoords)
        setIsLocating(false)
        setLocationStatus('success')

        const geoInfo = await reverseGeocodeCoords(coords.latitude, coords.longitude)
        const areaLabel = geoInfo?.district
          ? `${geoInfo.district}, ${geoInfo.city}`
          : geoInfo?.city || 'Your Location'

        const enrichedCoords: UserCoords = {
          ...userCoords,
          city: geoInfo?.city,
          displayName: areaLabel,
        }
        setUserLocation(enrichedCoords)
        saveLocationToStorage(enrichedCoords)

        setLocationSubtitle(`Clinics near ${areaLabel}`)
        setCurrentRegionName(`Clinics near ${areaLabel}`)

        await fetchAndMergeVets(coords.latitude, coords.longitude)
      },
      (err) => {
        console.warn('Browser geolocation permission denied or failed:', err.message)
        setIsLocating(false)
        setLocationStatus('denied')
        setLocationSubtitle('Location access blocked. You can search your city below.')
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    )
  }, [fetchAndMergeVets])

  // 2b. Fetch live clinics for cached location and softly prompt GPS once on mount
  useEffect(() => {
    if (hasAutoRequestedLocation.current) return
    hasAutoRequestedLocation.current = true

    const savedTimer = initialSavedLocation
      ? setTimeout(() => {
          void fetchAndMergeVets(initialSavedLocation.latitude, initialSavedLocation.longitude)
        }, 0)
      : undefined

    const gpsTimer = navigator.geolocation
      ? setTimeout(() => {
          handleRequestLocation()
        }, 1500)
      : undefined

    return () => {
      if (savedTimer) clearTimeout(savedTimer)
      if (gpsTimer) clearTimeout(gpsTimer)
    }
  }, [initialSavedLocation, handleRequestLocation, fetchAndMergeVets])

  // 3. Debounced location search autocomplete
  const handleSearchInputChange = (value: string) => {
    setSearchQuery(value)
    setShowSuggestions(true)

    if (debounceRef.current) clearTimeout(debounceRef.current)

    const trimmed = value.trim()
    if (trimmed.length < 2) {
      setLocationSuggestions([])
      setIsFetchingSuggestions(false)
      return
    }

    setIsFetchingSuggestions(true)
    debounceRef.current = setTimeout(async () => {
      const suggestions = await autocompleteLocation(trimmed, 6)
      setLocationSuggestions(suggestions)
      setIsFetchingSuggestions(false)
    }, 300)
  }

  const handleLocationSearch = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault()
    const query = (customQuery ?? searchQuery).trim()
    if (!query) return

    setShowSuggestions(false)
    setIsSearchingLocation(true)
    try {
      const geo = await geocodeLocationName(query)
      if (geo) {
        const refLocation: UserCoords = {
          latitude: geo.lat,
          longitude: geo.lon,
          city: geo.city,
          displayName: geo.displayName,
          source: 'search',
        }

        if (!userLocation || userLocation.source === 'search') {
          setUserLocation(refLocation)
          setLocationSubtitle(`Clinics in ${geo.city}`)
          setLocationStatus('success')
          saveLocationToStorage(refLocation)
        }

        setCurrentRegionName(`Clinics in ${geo.city}`)
        await fetchAndMergeVets(geo.lat, geo.lon)
      }
    } catch (err) {
      console.warn('Location search error:', err)
    } finally {
      setIsSearchingLocation(false)
    }
  }

  const handleSelectLocation = (suggestion: LocationSuggestion) => {
    setSearchQuery(suggestion.shortName)
    setShowSuggestions(false)
    setLocationSuggestions([])

    const refLocation: UserCoords = {
      latitude: suggestion.lat,
      longitude: suggestion.lon,
      city: suggestion.shortName,
      displayName: suggestion.displayName,
      source: 'search',
    }

    if (!userLocation || userLocation.source === 'search') {
      setUserLocation(refLocation)
      setLocationSubtitle(`Clinics in ${suggestion.shortName}`)
      setLocationStatus('success')
      saveLocationToStorage(refLocation)
    }

    setCurrentRegionName(`Clinics in ${suggestion.shortName}`)
    setIsSearchingLocation(true)
    fetchAndMergeVets(suggestion.lat, suggestion.lon).finally(() => {
      setIsSearchingLocation(false)
    })
  }

  const handleSelectClinic = (clinic: Vet) => {
    setSearchQuery(clinic.name)
    setShowSuggestions(false)
    setLocationSuggestions([])
    setSelectedVet(clinic)
    setExpandedClinicId(clinic.id)
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setShowSuggestions(false)
    setLocationSuggestions([])
    setFilterEmergency(false)
    setFilterOpenNow(false)
    setExpanded(false)
    setCurrentRegionName(
      userLocation ? 'Sorted by your live GPS coordinates' : 'Metro Manila & Rizal area directory'
    )
  }

  const trimmedQuery = searchQuery.trim().toLowerCase()

  const matchingClinics = useMemo(() => {
    if (!trimmedQuery || trimmedQuery.length < 2) return []
    return allVets
      .filter(
        (vet) =>
          vet.name.toLowerCase().includes(trimmedQuery) ||
          vet.address.toLowerCase().includes(trimmedQuery) ||
          vet.city.toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 4)
  }, [trimmedQuery, allVets])

  // Dynamic distance calculation via Haversine formula
  const vetsWithLiveDistance = useMemo<VetMapVet[]>(() => {
    return allVets.map((vet) => {
      let computedKm = 999
      let formattedDistance = vet.distance

      if (userLocation && typeof vet.latitude === 'number' && typeof vet.longitude === 'number') {
        computedKm = calculateDistanceKm(
          userLocation.latitude,
          userLocation.longitude,
          vet.latitude,
          vet.longitude
        )
        formattedDistance = formatDistanceString(computedKm)
      }

      return {
        ...vet,
        computedKm,
        formattedDistance,
      }
    })
  }, [allVets, userLocation])

  // Filter by 24/7 emergency and open status
  const filteredVets = useMemo(() => {
    return vetsWithLiveDistance.filter((vet) => {
      if (filterEmergency && !vet.emergency) return false
      if (filterOpenNow && !vet.openNow) return false
      return true
    })
  }, [vetsWithLiveDistance, filterEmergency, filterOpenNow])

  const sortedVets = useMemo(() => {
    return [...filteredVets].sort((a, b) => (a.computedKm ?? 999) - (b.computedKm ?? 999))
  }, [filteredVets])

  const visibleVets = expanded ? sortedVets : sortedVets.slice(0, INITIAL_COUNT)
  const activeVet = sortedVets.find((vet) => vet.id === selectedVet?.id) ?? sortedVets[0] ?? null
  const nearestVet = sortedVets[0] ?? null

  const selectVet = useCallback((vet: VetMapVet) => {
    setSelectedVet(vet)
    setExpandedClinicId((prev) => (prev === vet.id ? null : vet.id))
    if (window.innerWidth < 1024) setMobileTab('map')
  }, [])

  const handleSelectVetFromMap = useCallback((vet: VetMapVet) => {
    setSelectedVet(vet)
    setExpandedClinicId(vet.id)
  }, [])

  return (
    <section
      id="nearby-vets"
      className="reveal-on-scroll bg-background/60 dark:bg-[#0d1717] py-16 sm:py-20 lg:py-24 border-b border-border/60 transition-colors duration-300"
    >
      <div className="@container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-start gap-8 @3xl:grid-cols-12 @3xl:gap-10">
          {/* ── Left Column: Search & Location Controls ── */}
          <div className="@3xl:col-span-4 space-y-4">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground dark:text-white sm:text-4xl lg:text-[2.5rem] lg:leading-[1.12]">
              Help Is Always Within Reach.
            </h2>

            <p className="text-sm leading-relaxed text-foreground/80 dark:text-slate-300 sm:text-base">
              Find nearby veterinary clinics and animal hospitals, check available contact
              information, and get directions when your pet needs professional care.
            </p>

            {/* User Location & Proximity Status Card */}
            <div className="rounded-2xl border border-brand-sage/20 dark:border-border bg-card dark:bg-[#132525] p-4 shadow-xs transition-all space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      userLocation
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                        : 'bg-brand-sage/10 dark:bg-card text-brand-accent dark:text-emerald-400'
                    }`}
                  >
                    {isLocating ? (
                      <Loader2 className="size-5 animate-spin" />
                    ) : (
                      <MapPin className="size-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-foreground/50 dark:text-muted-foreground">
                        {userLocation?.source === 'gps'
                          ? 'Live GPS Location'
                          : userLocation?.source === 'search'
                            ? 'Searched Location'
                            : 'Proximity'}
                      </span>
                      {userLocation?.source === 'gps' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-extrabold text-foreground dark:text-white truncate mt-0.5">
                      {userLocation
                        ? userLocation.displayName || userLocation.city || 'Coordinates Acquired'
                        : 'Location Not Set'}
                    </p>
                    <p className="text-xs text-foreground/60 dark:text-muted-foreground truncate mt-0.5">
                      {locationSubtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRequestLocation}
                  disabled={isLocating}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all transform active:scale-95 cursor-pointer shadow-xs ${
                    userLocation?.source === 'gps'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-brand-dark hover:bg-brand-sage text-white'
                  }`}
                  title={
                    userLocation?.source === 'gps'
                      ? 'Refresh live GPS location'
                      : 'Use your current location'
                  }
                >
                  {isLocating ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>Locating...</span>
                    </>
                  ) : userLocation?.source === 'gps' ? (
                    <>
                      <RotateCcw className="size-3.5" />
                      <span>Refresh</span>
                    </>
                  ) : (
                    <>
                      <Navigation className="size-3.5" />
                      <span>Use My Location</span>
                    </>
                  )}
                </button>
              </div>

              {locationStatus === 'denied' && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                  <p className="font-bold flex items-center gap-1">
                    <AlertCircle className="size-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                    Location access blocked
                  </p>
                  <p className="mt-0.5 text-amber-800/90 dark:text-amber-300">
                    Enable location access in your browser or type any Philippine city or neighborhood below.
                  </p>
                </div>
              )}

              {userLocation && nearestVet && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  <Sparkles className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">
                    Closest: <strong>{nearestVet.name}</strong> ({nearestVet.formattedDistance})
                  </span>
                </div>
              )}
            </div>

            {/* Search Input with Live Autocomplete */}
            <div className="relative" ref={searchContainerRef}>
              <form onSubmit={handleLocationSearch} className="relative">
                <span className="sr-only">Search city, neighborhood, or clinic</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-foreground/40 dark:text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search city, neighborhood, or clinic name..."
                  value={searchQuery}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-foreground/15 dark:border-border bg-card dark:bg-[#132525] py-2.5 pl-10 pr-24 text-sm text-foreground dark:text-white placeholder:text-foreground/40 dark:placeholder:text-muted-foreground focus:border-brand-sage focus:outline-none focus:ring-2 focus:ring-brand-sage/20 transition-all shadow-xs"
                />

                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('')
                        setShowSuggestions(false)
                        setLocationSuggestions([])
                      }}
                      className="p-1 rounded-md text-foreground/40 hover:text-foreground dark:text-muted-foreground dark:hover:text-white hover:bg-black/5 transition-colors cursor-pointer"
                      title="Clear search"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSearchingLocation}
                    className="rounded-lg bg-brand-sage dark:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-bold hover:bg-brand-sage/90 transition-colors cursor-pointer disabled:opacity-50"
                    title="Search location via geocoding"
                  >
                    {isSearchingLocation ? <Loader2 className="size-3.5 animate-spin" /> : 'Search'}
                  </button>
                </div>
              </form>

              {showSuggestions && searchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-brand-sage/20 dark:border-border bg-card dark:bg-[#132525] shadow-xl overflow-hidden py-1.5 max-h-80 overflow-y-auto">
                  {isFetchingSuggestions && (
                    <div className="flex items-center gap-2 px-4 py-2.5 text-xs text-foreground/50 dark:text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>Searching places...</span>
                    </div>
                  )}

                  {locationSuggestions.length > 0 && (
                    <div className="p-1">
                      <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-foreground/45 dark:text-muted-foreground">
                        Locations &amp; Areas
                      </p>
                      {locationSuggestions.map((suggestion, idx) => (
                        <button
                          key={`${suggestion.lat}-${suggestion.lon}-${idx}`}
                          type="button"
                          onClick={() => handleSelectLocation(suggestion)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-left rounded-xl hover:bg-brand-sage/10 dark:hover:bg-slate-800/80 transition-colors cursor-pointer group"
                        >
                          <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0 group-hover:bg-emerald-200 dark:group-hover:bg-emerald-900/80 transition-colors">
                            <MapPin className="size-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-foreground dark:text-white truncate">
                              {suggestion.shortName}
                            </p>
                            <p className="text-[10px] text-foreground/45 dark:text-muted-foreground truncate leading-tight">
                              {suggestion.displayName}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] text-foreground/35 dark:text-muted-foreground capitalize">
                            {suggestion.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchingClinics.length > 0 && (
                    <div
                      className={`p-1 ${
                        locationSuggestions.length > 0
                          ? 'border-t border-foreground/5 dark:border-border'
                          : ''
                      }`}
                    >
                      <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-foreground/45 dark:text-muted-foreground">
                        Veterinary Clinics
                      </p>
                      {matchingClinics.map((clinic) => (
                        <button
                          key={clinic.id}
                          type="button"
                          onClick={() => handleSelectClinic(clinic)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left rounded-xl hover:bg-brand-sage/10 dark:hover:bg-slate-800/80 transition-colors text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex size-7 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 shrink-0">
                              <Building2 className="size-3.5" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-foreground dark:text-white truncate">
                                {clinic.name}
                              </p>
                              <p className="text-[10px] text-foreground/50 dark:text-muted-foreground truncate">
                                {clinic.city || clinic.address}
                              </p>
                            </div>
                          </div>
                          {clinic.distance && (
                            <span className="shrink-0 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                              {clinic.distance}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  {!isFetchingSuggestions &&
                    locationSuggestions.length === 0 &&
                    matchingClinics.length === 0 && (
                      <div className="px-4 py-3 text-center text-xs text-foreground/60 dark:text-muted-foreground">
                        Press{' '}
                        <kbd className="font-bold text-foreground dark:text-white bg-muted dark:bg-card px-1.5 py-0.5 rounded">
                          Enter
                        </kbd>{' '}
                        or tap Search to look up &ldquo;{searchQuery}&rdquo;
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* Filter Controls Row */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterEmergency(false)
                    setFilterOpenNow(false)
                  }}
                  className={`min-h-9 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                    !filterEmergency && !filterOpenNow
                      ? 'bg-brand-sage text-white shadow-xs'
                      : 'border border-foreground/15 dark:border-border bg-card dark:bg-[#132525] text-foreground/75 dark:text-muted-foreground hover:bg-background dark:hover:bg-[#1a3333]'
                  }`}
                >
                  All ({vetsWithLiveDistance.length})
                </button>

                <button
                  type="button"
                  aria-pressed={filterEmergency}
                  onClick={() => setFilterEmergency((value) => !value)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                    filterEmergency
                      ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-500/30'
                      : 'border border-foreground/15 dark:border-border bg-card dark:bg-[#132525] text-foreground/75 dark:text-muted-foreground hover:bg-background dark:hover:bg-[#1a3333]'
                  }`}
                >
                  <AlertCircle className="size-3.5" />
                  <span>24/7 Emergency</span>
                </button>

                <button
                  type="button"
                  aria-pressed={filterOpenNow}
                  onClick={() => setFilterOpenNow((value) => !value)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                    filterOpenNow
                      ? 'bg-emerald-700 text-white shadow-xs ring-2 ring-emerald-500/30'
                      : 'border border-foreground/15 dark:border-border bg-card dark:bg-[#132525] text-foreground/75 dark:text-muted-foreground hover:bg-background dark:hover:bg-[#1a3333]'
                  }`}
                >
                  <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span>Open Now</span>
                </button>

                {(filterEmergency || filterOpenNow || searchQuery) && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex min-h-9 items-center gap-1 rounded-full border border-foreground/15 dark:border-border bg-card dark:bg-[#132525] px-3 text-xs font-bold text-foreground/70 dark:text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition-colors cursor-pointer ml-auto"
                    title="Reset filters and search"
                  >
                    <RotateCcw className="size-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-xs font-medium text-foreground/60 dark:text-muted-foreground pt-0.5">
                <p>
                  Showing{' '}
                  <span className="font-bold text-foreground dark:text-white">
                    {visibleVets.length}
                  </span>
                  {visibleVets.length < filteredVets.length && ` of ${filteredVets.length}`}{' '}
                  {filteredVets.length === 1 ? 'clinic' : 'clinics'}
                  {userLocation && (
                    <span className="ml-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                      (nearest first)
                    </span>
                  )}
                </p>
                {searchQuery && (
                  <span className="text-[11px] text-foreground/50 dark:text-muted-foreground truncate max-w-[140px]">
                    for &ldquo;{searchQuery}&rdquo;
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ── Right Column: Real Interactive Map + Docked Spotlight + Ranked List ── */}
          <div className="min-w-0 @3xl:col-span-8">
            {/* Mobile Tab Toggle */}
            <div className="mb-3 flex rounded-xl border border-border/60 dark:border-border bg-card dark:bg-[#132525] p-1 @3xl:hidden">
              <button
                type="button"
                onClick={() => setMobileTab('list')}
                aria-pressed={mobileTab === 'list'}
                className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-bold cursor-pointer ${
                  mobileTab === 'list'
                    ? 'bg-brand-sage text-white'
                    : 'text-foreground/65 dark:text-muted-foreground'
                }`}
              >
                <List className="size-4" /> Clinics ({filteredVets.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('map')}
                aria-pressed={mobileTab === 'map'}
                className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-bold cursor-pointer ${
                  mobileTab === 'map'
                    ? 'bg-brand-sage text-white'
                    : 'text-foreground/65 dark:text-muted-foreground'
                }`}
              >
                <MapIcon className="size-4" /> Map View
              </button>
            </div>

            <div className="overflow-hidden rounded-3xl border border-border/75 dark:border-border bg-card dark:bg-[#132525] shadow-sm transition-all">
              {/* Interactive Zoomable Leaflet Map */}
              <div className={mobileTab === 'map' ? 'block' : 'hidden @3xl:block'}>
                <Suspense
                  fallback={
                    <div
                      aria-label="Loading interactive veterinary clinic map"
                      className="h-[360px] sm:h-[420px] w-full animate-pulse bg-[#e4ede1]/70 dark:bg-[#0c1a1a]"
                    />
                  }
                >
                  <VetMap
                    vets={sortedVets}
                    selectedVet={activeVet}
                    userLocation={userLocation}
                    onSelectVet={handleSelectVetFromMap}
                    regionLabel={currentRegionName}
                    isLiveLocation={Boolean(userLocation)}
                  />
                </Suspense>
              </div>

              {/* Docked Selected Clinic Spotlight Bar (Below Map, Never Blocks Pins) */}
              {activeVet && (
                <div className="border-y border-border/70 bg-background/55 dark:bg-[#0f1f1f] px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-brand-accent">
                          Selected Clinic
                        </span>
                        {activeVet.emergency && (
                          <span className="rounded-full bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            24/7 Emergency
                          </span>
                        )}
                        {userLocation && sortedVets[0]?.id === activeVet.id && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                            <Sparkles className="size-2.5" /> Nearest to you
                          </span>
                        )}
                      </div>

                      <h3 className="mt-0.5 truncate text-base sm:text-lg font-extrabold text-foreground dark:text-white">
                        {activeVet.name}
                      </h3>
                      <p className="truncate text-xs text-muted-foreground">
                        {activeVet.city} ·{' '}
                        <strong className="font-mono font-bold text-foreground dark:text-white tabular-nums">
                          {activeVet.formattedDistance}
                        </strong>
                        {activeVet.hours && ` · ${activeVet.hours}`}
                      </p>

                      {activeVet.services && activeVet.services.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {activeVet.services.slice(0, 4).map((service) => (
                            <span
                              key={service}
                              className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-[10px] font-semibold text-foreground/80 dark:text-slate-200"
                            >
                              {service}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <a
                        href={`tel:${activeVet.phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-brand-dark px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-brand-sage transition-colors cursor-pointer"
                      >
                        <Phone className="size-3.5" />
                        <span>Call Clinic</span>
                      </a>
                      <a
                        href={getGoogleMapsRoutingUrl(activeVet, userLocation)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-foreground dark:text-emerald-300 hover:border-brand-sage hover:bg-brand-sage/10 transition-colors cursor-pointer"
                      >
                        <Navigation className="size-3.5" />
                        <span>Get Directions</span>
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* Distance-Ranked Clinic List */}
              <div
                className={`divide-y divide-border/60 dark:divide-slate-800 ${
                  mobileTab === 'list' ? 'block' : 'hidden @3xl:block'
                }`}
              >
                {visibleVets.length === 0 ? (
                  <div className="p-8 text-center">
                    <AlertCircle className="mx-auto size-8 text-foreground/30 dark:text-muted-foreground" />
                    <h3 className="mt-3 font-bold text-foreground dark:text-white">
                      No clinics found
                    </h3>
                    <p className="mt-1 text-sm text-foreground/65 dark:text-muted-foreground">
                      Try searching another city or reset filters.
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-3 min-h-11 rounded-xl px-4 text-sm font-bold text-brand-accent dark:text-emerald-400 hover:bg-background dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  visibleVets.map((vet, idx) => {
                    const isTopNearest = idx === 0 && Boolean(userLocation)
                    const isSelected = activeVet?.id === vet.id
                    const isAccordionExpanded = expandedClinicId === vet.id

                    return (
                      <div
                        key={`${vet.id}-${vet.name}`}
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-brand-sage/6 dark:bg-emerald-950/25'
                            : isTopNearest
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/30'
                              : 'hover:bg-background/30 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 p-3.5 sm:gap-4 sm:px-5">
                          <button
                            type="button"
                            onClick={() => selectVet(vet)}
                            aria-pressed={isSelected}
                            className="min-h-11 min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sage cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="font-bold text-sm sm:text-base text-foreground dark:text-white">
                                {vet.name}
                              </span>

                              {isTopNearest && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                                  <Sparkles className="size-2.5" /> Nearest
                                </span>
                              )}

                              {vet.emergency && (
                                <span className="rounded-full bg-rose-100 dark:bg-rose-950/50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                  24/7 emergency
                                </span>
                              )}

                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                  vet.openNow
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-foreground/50 dark:text-muted-foreground'
                                }`}
                              >
                                <span
                                  className={`size-1.5 rounded-full ${
                                    vet.openNow
                                      ? 'bg-emerald-500'
                                      : 'bg-brand-dark/30 dark:bg-slate-600'
                                  }`}
                                />
                                {vet.openNow ? 'Open now' : 'Closed'}
                              </span>
                            </div>

                            <div className="mt-1 flex items-center gap-1 text-xs text-foreground/65 dark:text-muted-foreground truncate">
                              <span>{vet.city}</span>
                              <span>·</span>
                              <span className="truncate">{vet.address}</span>
                            </div>
                          </button>

                          <div className="shrink-0 text-right pr-1">
                            <span
                              className={`block font-mono text-xs sm:text-sm font-bold tabular-nums ${
                                isTopNearest
                                  ? 'text-emerald-700 dark:text-emerald-400 font-extrabold'
                                  : 'text-foreground dark:text-white'
                              }`}
                            >
                              {vet.formattedDistance}
                            </span>
                            <span className="text-[10px] text-foreground/50 dark:text-muted-foreground">
                              {userLocation ? 'from you' : 'approx.'}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <a
                              href={`tel:${vet.phone.replace(/[^0-9+]/g, '')}`}
                              aria-label={`Call ${vet.name}`}
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-brand-accent dark:text-emerald-400 hover:bg-brand-sage/10 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title={`Call ${vet.phone}`}
                            >
                              <Phone className="size-4" />
                            </a>

                            <a
                              href={getGoogleMapsRoutingUrl(vet, userLocation)}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Turn-by-turn directions to ${vet.name}`}
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-background/60 dark:bg-card text-foreground dark:text-white hover:bg-brand-sage hover:text-white transition-colors cursor-pointer"
                              title="Open Google Maps Turn-by-Turn GPS Directions"
                            >
                              <Navigation className="size-4" />
                            </a>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedClinicId((prev) => (prev === vet.id ? null : vet.id))
                              }
                              aria-label={isAccordionExpanded ? 'Hide clinic details' : 'View clinic details'}
                              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground/40 hover:text-foreground dark:text-muted-foreground dark:hover:text-white transition-colors cursor-pointer"
                              title={isAccordionExpanded ? 'Hide details' : 'View clinic details'}
                            >
                              {isAccordionExpanded ? (
                                <ChevronUp className="size-4" />
                              ) : (
                                <ChevronDown className="size-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {isAccordionExpanded && (
                          <div className="px-5 pb-4 pt-1 border-t border-border/30 dark:border-border/60 bg-background/20 dark:bg-card/40 text-xs space-y-2.5 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-foreground/80 dark:text-muted-foreground">
                              {vet.hours && (
                                <div className="flex items-center gap-1.5">
                                  <Clock className="size-3.5 text-brand-accent dark:text-emerald-400" />
                                  <span>
                                    Hours: <strong>{vet.hours}</strong>
                                  </span>
                                </div>
                              )}
                              {typeof vet.latitude === 'number' &&
                                typeof vet.longitude === 'number' && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-foreground/60 dark:text-muted-foreground">
                                    <MapPin className="size-3.5 text-brand-accent dark:text-emerald-400" />
                                    <span>
                                      GPS: {vet.latitude.toFixed(4)}, {vet.longitude.toFixed(4)}
                                    </span>
                                  </div>
                                )}
                            </div>

                            {vet.services && vet.services.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="font-semibold text-foreground/60 dark:text-muted-foreground">
                                  Services:
                                </span>
                                {vet.services.map((svc) => (
                                  <span
                                    key={svc}
                                    className="rounded-full bg-card border border-foreground/10 dark:border-border px-2 py-0.5 text-[10px] font-semibold text-foreground dark:text-slate-200"
                                  >
                                    {svc}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-3 pt-1">
                              <a
                                href={`tel:${vet.phone.replace(/[^0-9+]/g, '')}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-dark px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-sage transition-colors cursor-pointer"
                              >
                                <Phone className="size-3" />
                                <span>Call {vet.phone}</span>
                              </a>
                              <a
                                href={getGoogleMapsRoutingUrl(vet, userLocation)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-sage px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-sage/90 transition-colors cursor-pointer"
                              >
                                <Navigation className="size-3" />
                                <span>Get Directions (Google Maps)</span>
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}

                {filteredVets.length > INITIAL_COUNT && (
                  <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="min-h-12 w-full px-4 text-sm font-bold text-brand-accent dark:text-emerald-400 hover:bg-background/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer text-center"
                  >
                    {expanded
                      ? 'Show fewer clinics'
                      : `Show ${filteredVets.length - INITIAL_COUNT} more clinics`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
