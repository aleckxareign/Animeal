import {
  Search,
  X,
  SlidersHorizontal,
  Dog,
  Cat,
  ArrowUpDown,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import type { Species, FoodCategory, LifeStage } from '../../types'

export type SortOption =
  | 'featured'
  | 'name-asc'
  | 'name-desc'
  | 'cal-asc'
  | 'cal-desc'
  | 'protein-desc'
  | 'price-asc'
  | 'value-asc'

export type FilterState = {
  search: string
  species: 'all' | Species
  category: 'all' | FoodCategory
  lifeStage: 'all' | LifeStage
  sortBy: SortOption
}

interface FoodFilterBarProps {
  filters: FilterState
  onFilterChange: (newFilters: FilterState) => void
  onReset: () => void
  totalCount: number
  filteredCount: number
}

export default function FoodFilterBar({
  filters,
  onFilterChange,
  onReset,
  totalCount,
  filteredCount,
}: FoodFilterBarProps) {
  const isFiltered =
    filters.search !== '' ||
    filters.species !== 'all' ||
    filters.category !== 'all' ||
    filters.lifeStage !== 'all' ||
    filters.sortBy !== 'featured'

  const speciesOptions: Array<{ id: 'all' | Species; label: string; icon?: typeof Dog }> = [
    { id: 'all', label: 'All Pets' },
    { id: 'dog', label: 'Dogs', icon: Dog },
    { id: 'cat', label: 'Cats', icon: Cat },
  ]

  const categoryOptions: Array<{ id: 'all' | FoodCategory; label: string }> = [
    { id: 'all', label: 'All Types' },
    { id: 'dry', label: 'Dry Kibble' },
    { id: 'wet', label: 'Wet Food' },
    { id: 'treat', label: 'Treats' },
    { id: 'homemade', label: 'Homemade' },
  ]

  const lifeStageOptions: Array<{ id: 'all' | LifeStage; label: string }> = [
    { id: 'all', label: 'All Stages' },
    { id: 'puppy', label: 'Puppy' },
    { id: 'kitten', label: 'Kitten' },
    { id: 'adult', label: 'Adult' },
    { id: 'senior', label: 'Senior' },
  ]

  const quickChips: Array<{
    id: string
    label: string
    isActive: boolean
    onToggle: () => void
  }> = [
    {
      id: 'all-pets',
      label: '🐾 All Pets',
      isActive:
        filters.species === 'all' &&
        filters.category === 'all' &&
        filters.lifeStage === 'all' &&
        filters.sortBy === 'featured',
      onToggle: onReset,
    },
    {
      id: 'all-dogs',
      label: '🐶 All Dogs',
      isActive: filters.species === 'dog',
      onToggle: () =>
        onFilterChange({ ...filters, species: filters.species === 'dog' ? 'all' : 'dog' }),
    },
    {
      id: 'all-cats',
      label: '🐱 All Cats',
      isActive: filters.species === 'cat',
      onToggle: () =>
        onFilterChange({ ...filters, species: filters.species === 'cat' ? 'all' : 'cat' }),
    },
    {
      id: 'kibble',
      label: '🥣 Dry Kibble',
      isActive: filters.category === 'dry',
      onToggle: () =>
        onFilterChange({ ...filters, category: filters.category === 'dry' ? 'all' : 'dry' }),
    },
    {
      id: 'wet',
      label: '🥫 Wet Food',
      isActive: filters.category === 'wet',
      onToggle: () =>
        onFilterChange({ ...filters, category: filters.category === 'wet' ? 'all' : 'wet' }),
    },
    {
      id: 'treats',
      label: '🦴 Treats',
      isActive: filters.category === 'treat',
      onToggle: () =>
        onFilterChange({ ...filters, category: filters.category === 'treat' ? 'all' : 'treat' }),
    },
    {
      id: 'young',
      label: '🍼 Puppy / Kitten',
      isActive: filters.lifeStage === 'puppy' || filters.lifeStage === 'kitten',
      onToggle: () => {
        const nextStage: 'all' | LifeStage =
          filters.lifeStage === 'puppy' || filters.lifeStage === 'kitten'
            ? 'all'
            : filters.species === 'cat'
              ? 'kitten'
              : 'puppy'
        onFilterChange({ ...filters, lifeStage: nextStage })
      },
    },
    {
      id: 'best-value',
      label: '₱ Best Value',
      isActive: filters.sortBy === 'value-asc',
      onToggle: () =>
        onFilterChange({
          ...filters,
          sortBy: filters.sortBy === 'value-asc' ? 'featured' : 'value-asc',
        }),
    },
  ]

  return (
    <div className="bg-card rounded-2xl shadow-sm border border-border/70 p-4 sm:p-6 mb-8 transition-all">
      {/* Top row: Search and Sort */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between pb-4 border-b border-border">
        {/* Search input */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
            placeholder="Search by product name, brand, or ingredients..."
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-sage/40 focus:border-brand-sage text-foreground placeholder:text-muted-foreground transition-colors"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, search: '' })}
              aria-label="Clear search text"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full hover:bg-accent cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sort dropdown */}
        <div className="flex min-w-0 w-full sm:w-auto sm:min-w-[210px] max-w-full items-center gap-2 self-end sm:self-auto">
          <ArrowUpDown className="w-4 h-4 text-muted-foreground hidden sm:block shrink-0" />
          <div className="relative w-full">
            <select
              value={filters.sortBy}
              onChange={(e) =>
                onFilterChange({ ...filters, sortBy: e.target.value as SortOption })
              }
              aria-label="Sort pet foods"
              className="w-full pl-3.5 pr-8 py-2.5 text-xs sm:text-sm bg-background border border-border rounded-xl font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40 focus:border-brand-sage cursor-pointer"
            >
              <option value="featured">Featured (Default)</option>
              <option value="value-asc">Best Value (₱ / 100 kcal)</option>
              <option value="protein-desc">Highest Protein</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="cal-asc">Calories: Low to High</option>
              <option value="cal-desc">Calories: High to Low</option>
              <option value="name-asc">Name: A to Z</option>
              <option value="name-desc">Name: Z to A</option>
            </select>

          </div>
        </div>
      </div>

      {/* Quick Filter Chips Strip right below search bar */}
      <div className="pt-3.5 pb-1">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          <Sparkles className="size-3.5 text-brand-accent" />
          <span>Quick Filter Chips</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {quickChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onToggle}
              aria-pressed={chip.isActive}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                chip.isActive
                  ? 'border-brand-sage bg-brand-sage text-white shadow-xs'
                  : 'border-border bg-background text-foreground/80 hover:border-brand-sage/60 hover:bg-muted'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Rows */}
      <div className="pt-4 space-y-3.5">
        {/* Species filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider w-16 shrink-0">
            Species:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {speciesOptions.map((opt) => {
              const Icon = opt.icon
              const isSelected = filters.species === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterChange({ ...filters, species: opt.id })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-brand-sage text-white shadow-sm'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Category filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider w-16 shrink-0">
            Type:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {categoryOptions.map((opt) => {
              const isSelected = filters.category === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterChange({ ...filters, category: opt.id })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-brand-dark text-white shadow-sm'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Life Stage filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider w-16 shrink-0">
            Life Stage:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {lifeStageOptions.map((opt) => {
              const isSelected = filters.lifeStage === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterChange({ ...filters, lifeStage: opt.id })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-amber-700 text-white shadow-sm'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Status Bar: counts and clear button */}
      <div className="mt-4 pt-3 border-t border-border flex flex-wrap items-center justify-between text-xs text-muted-foreground gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
          <span>
            Showing <strong className="text-foreground font-semibold">{filteredCount}</strong> of{' '}
            {totalCount} products
          </span>
        </div>

        {isFiltered && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-destructive hover:text-destructive/80 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset all filters
          </button>
        )}
      </div>
    </div>
  )
}
