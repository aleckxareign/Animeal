import { useEffect, useRef, useCallback } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Plus, Minus, Maximize2, Crosshair } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import type { Vet } from '../../types'
import type { UserCoords } from '../../services/vet-proximity'

export type VetMapVet = Vet & {
  formattedDistance?: string
  computedKm?: number
}

type VetMapProps = {
  vets: VetMapVet[]
  selectedVet: VetMapVet | null
  userLocation?: UserCoords
  onSelectVet: (vet: VetMapVet) => void
  regionLabel: string
  isLiveLocation: boolean
}

const DEFAULT_CENTER: [number, number] = [14.5995, 121.0244]
const DEFAULT_WIDE_ZOOM = 11

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function createPinIcon(variant: 'selected' | 'emergency' | 'standard'): L.DivIcon {
  const palette =
    variant === 'selected'
      ? { bg: '#c2410c', size: 32, ring: 'rgba(251, 191, 36, 0.5)', border: '#ffffff' }
      : variant === 'emergency'
        ? { bg: '#be123c', size: 26, ring: 'rgba(225, 29, 72, 0.22)', border: '#ffffff' }
        : { bg: '#164040', size: 26, ring: 'rgba(68, 99, 47, 0.2)', border: '#ffffff' }

  const innerDotSize = variant === 'selected' ? 8 : 6
  const html = `
    <div style="
      position: relative;
      width: ${palette.size}px;
      height: ${palette.size}px;
      border-radius: 9999px;
      background: ${palette.bg};
      border: 2.5px solid ${palette.border};
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28), 0 0 0 4px ${palette.ring};
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    ">
      <span style="
        width: ${innerDotSize}px;
        height: ${innerDotSize}px;
        border-radius: 9999px;
        background: #ffffff;
      "></span>
    </div>
  `

  return L.divIcon({
    html,
    className: '',
    iconSize: [palette.size, palette.size],
    iconAnchor: [palette.size / 2, palette.size / 2],
    tooltipAnchor: [0, -(palette.size / 2 + 4)],
  })
}

function createUserLocationIcon(): L.DivIcon {
  return L.divIcon({
    html: `
      <div style="
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: #2563eb;
        border: 3px solid #ffffff;
        box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.25), 0 3px 10px rgba(0,0,0,0.28);
      "></div>
    `,
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
}

export default function VetMap({
  vets,
  selectedVet,
  userLocation,
  onSelectVet,
  regionLabel,
  isLiveLocation,
}: VetMapProps) {
  const { theme } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const markersLayerRef = useRef<L.LayerGroup | null>(null)
  const onSelectVetRef = useRef(onSelectVet)
  const lastBoundsKeyRef = useRef<string>('')

  useEffect(() => {
    onSelectVetRef.current = onSelectVet
  }, [onSelectVet])

  const fitAllPins = useCallback(() => {
    const map = mapRef.current
    if (!map) return

    const points: [number, number][] = []
    vets.slice(0, 30).forEach((v) => {
      if (typeof v.latitude === 'number' && typeof v.longitude === 'number') {
        points.push([v.latitude, v.longitude])
      }
    })
    if (userLocation) {
      points.push([userLocation.latitude, userLocation.longitude])
    }

    if (points.length >= 2) {
      const bounds = L.latLngBounds(points)
      map.fitBounds(bounds, {
        padding: [48, 48],
        maxZoom: 11,
        animate: true,
      })
    } else if (points.length === 1) {
      map.setView(points[0], DEFAULT_WIDE_ZOOM, { animate: true })
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_WIDE_ZOOM, { animate: true })
    }
  }, [vets, userLocation])

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_WIDE_ZOOM,
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
      minZoom: 5,
      maxZoom: 18,
    })

    const markersLayer = L.layerGroup().addTo(map)
    mapRef.current = map
    markersLayerRef.current = markersLayer

    let prevWidth = el.clientWidth
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const w = entries[0]?.contentRect.width ?? 0
            if (w > 0) {
              map.invalidateSize()
              if (prevWidth === 0) {
                lastBoundsKeyRef.current = ''
              }
              prevWidth = w
            }
          })
        : null
    ro?.observe(el)

    return () => {
      ro?.disconnect()
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      markersLayerRef.current = null
      lastBoundsKeyRef.current = ''
    }
  }, [])

  // Keep tile layer synchronized with light / dark theme
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
    }

    const cartoApiKey = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim()

    const layer = cartoApiKey
      ? L.tileLayer(
          theme === 'dark'
            ? `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoApiKey)}`
            : `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoApiKey)}`,
          {
            subdomains: 'abcd',
            maxZoom: 20,
            attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
          },
        )
      : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        })

    layer.addTo(map)
    tileLayerRef.current = layer
  }, [theme])

  // Update markers & fit wide default zoom when clinics / location change
  useEffect(() => {
    const map = mapRef.current
    const layer = markersLayerRef.current
    if (!map || !layer) return

    layer.clearLayers()

    const visibleForMap = vets.slice(0, 30)
    const coordKeys: string[] = []

    if (userLocation) {
      L.marker([userLocation.latitude, userLocation.longitude], {
        icon: createUserLocationIcon(),
        interactive: false,
        zIndexOffset: 900,
      }).addTo(layer)
      coordKeys.push(`u:${userLocation.latitude.toFixed(3)},${userLocation.longitude.toFixed(3)}`)
    }

    visibleForMap.forEach((vet) => {
      if (typeof vet.latitude !== 'number' || typeof vet.longitude !== 'number') return

      const isSelected = selectedVet?.id === vet.id
      const variant = isSelected ? 'selected' : vet.emergency ? 'emergency' : 'standard'
      const marker = L.marker([vet.latitude, vet.longitude], {
        icon: createPinIcon(variant),
        zIndexOffset: isSelected ? 1000 : vet.emergency ? 400 : 100,
      })

      const distText = vet.formattedDistance || vet.distance
      marker.bindTooltip(
        `<div style="font-size:12px;font-weight:700;line-height:1.25;">${escapeHtml(vet.name)}</div><div style="font-size:11px;opacity:0.8;">${escapeHtml(vet.city)} · ${escapeHtml(distText)}</div>`,
        { direction: 'top', offset: [0, -4] }
      )

      marker.on('click', () => {
        onSelectVetRef.current(vet)
      })

      marker.addTo(layer)
      coordKeys.push(`${vet.id}:${vet.latitude.toFixed(3)},${vet.longitude.toFixed(3)}`)
    })

    const nextKey = coordKeys.join('|')
    if (nextKey !== lastBoundsKeyRef.current) {
      lastBoundsKeyRef.current = nextKey
      fitAllPins()
    }
  }, [vets, selectedVet, userLocation, fitAllPins])

  // Gently pan to newly selected clinic without changing zoom level
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedVet) return
    if (typeof selectedVet.latitude !== 'number' || typeof selectedVet.longitude !== 'number') {
      return
    }
    map.panTo([selectedVet.latitude, selectedVet.longitude], { animate: true })
  }, [selectedVet])

  const handleZoomIn = () => {
    mapRef.current?.zoomIn()
  }

  const handleZoomOut = () => {
    mapRef.current?.zoomOut()
  }

  const handleCenterOnMe = () => {
    if (!mapRef.current || !userLocation) return
    mapRef.current.setView([userLocation.latitude, userLocation.longitude], 13, { animate: true })
  }

  const hasCartoKey = Boolean((import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim())

  return (
    <div
      className={`isolate relative h-[360px] sm:h-[420px] w-full overflow-hidden bg-[#e4ede1] dark:bg-[#0c1a1a] [&_.leaflet-control-attribution]:text-[10px] [&_.leaflet-control-attribution]:bg-card/85 [&_.leaflet-control-attribution]:text-muted-foreground [&_.leaflet-control-attribution]:px-2 ${
        !hasCartoKey && theme === 'dark'
          ? '[&_.leaflet-tile-pane]:brightness-[0.72] [&_.leaflet-tile-pane]:invert [&_.leaflet-tile-pane]:contrast-[1.08] [&_.leaflet-tile-pane]:hue-rotate-180 [&_.leaflet-tile-pane]:saturate-[0.45]'
          : ''
      }`}
    >
      {/* Live Interactive Leaflet Canvas */}
      <div ref={containerRef} className="relative z-0 h-full w-full" aria-label="Interactive Veterinary Clinic Map" />

      {/* Top-Left Region / Directory Pill */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-[1100] flex items-center gap-2 rounded-full border border-border/80 bg-card/95 px-3.5 py-1.5 text-[11px] font-semibold text-foreground dark:text-slate-100 shadow-sm backdrop-blur-md">
        <span
          className={`size-2 rounded-full ${isLiveLocation ? 'bg-emerald-500 animate-pulse' : 'bg-brand-sage'}`}
          aria-hidden="true"
        />
        <span className="max-w-[210px] sm:max-w-[320px] truncate">
          {isLiveLocation ? regionLabel : `Sample Directory: ${regionLabel}`}
        </span>
      </div>

      {/* Top-Right Map Zoom & Framing Controls */}
      <div
        className="absolute right-3.5 top-3.5 z-[1100] flex flex-col gap-1.5"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col overflow-hidden rounded-xl border border-border/85 bg-white/95 dark:bg-slate-900/95 shadow-lg backdrop-blur-md divide-y divide-border/70">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleZoomIn()
            }}
            aria-label="Zoom in map"
            title="Zoom in"
            className="flex size-10 items-center justify-center text-foreground dark:text-white hover:bg-brand-sage/12 hover:text-brand-accent transition-colors cursor-pointer"
          >
            <Plus className="size-4.5" strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleZoomOut()
            }}
            aria-label="Zoom out map"
            title="Zoom out"
            className="flex size-10 items-center justify-center text-foreground dark:text-white hover:bg-brand-sage/12 hover:text-brand-accent transition-colors cursor-pointer"
          >
            <Minus className="size-4.5" strokeWidth={2.5} />
          </button>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            fitAllPins()
          }}
          aria-label="Fit all clinic pins in view"
          title="Zoom out to show all clinics"
          className="flex size-10 items-center justify-center rounded-xl border border-border/85 bg-white/95 dark:bg-slate-900/95 text-foreground dark:text-white shadow-lg backdrop-blur-md hover:bg-brand-sage/12 hover:text-brand-accent transition-colors cursor-pointer"
        >
          <Maximize2 className="size-4" strokeWidth={2.2} />
        </button>

        {userLocation && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleCenterOnMe()
            }}
            aria-label="Center map on your location"
            title="Center on my location"
            className="flex size-10 items-center justify-center rounded-xl border border-border/85 bg-white/95 dark:bg-slate-900/95 text-blue-600 dark:text-blue-400 shadow-lg backdrop-blur-md hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
          >
            <Crosshair className="size-4" strokeWidth={2.2} />
          </button>
        )}
      </div>

      {/* Bottom-Left Compact Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3.5 z-[1100] flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-border/80 bg-card/92 px-3 py-1 text-[10px] font-semibold text-foreground/85 dark:text-slate-200 shadow-xs backdrop-blur-md">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#164040] ring-1 ring-white" />
          Clinic
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#be123c] ring-1 ring-white" />
          24/7 Emergency
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#c2410c] ring-1 ring-amber-300" />
          Selected
        </span>
      </div>
    </div>
  )
}
