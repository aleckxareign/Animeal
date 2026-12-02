import { useState, useRef, useEffect } from 'react'
import { Link, NavLink } from 'react-router-dom'
import {
  ChevronDown,
  Menu,
  X,
  LogOut,
  Calendar,
  Users,
  User as UserIcon,
  Settings as SettingsIcon,
  Moon,
  Sun,
  HelpCircle,
  Compass,
  Utensils,
  BookOpen,
  ScanLine,
  Droplets,
  MapPin,
  ArrowUpRight,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useApp } from '../../context/AppContext'
import { useTheme } from '../../context/ThemeContext'
import PetAvatar from '../meal-tracker/PetAvatar'
import Button from '../ui/button'
import { Badge } from '../ui/badge'
import ProfileModal from '../profile/ProfileModal'
import SettingsModal from '../profile/SettingsModal'
import HelpCenterModal from '../profile/HelpCenterModal'

const exploreLinks = [
  {
    to: '/meal-tracker',
    label: 'Meal Tracker & RER',
    desc: 'Daily calorie targets & portion logs',
    Icon: Utensils,
    iconTone: 'bg-amber-100/80 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  {
    to: '/food-library',
    label: 'Food Library',
    desc: 'Compare PH brands by cost per 100 kcal',
    Icon: BookOpen,
    iconTone: 'bg-brand-sage/15 text-brand-accent',
  },
  {
    to: '/food-scanner',
    label: 'AI Food Scanner',
    desc: 'Decode guaranteed analysis & ingredients',
    Icon: ScanLine,
    iconTone: 'bg-emerald-100/80 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  },
  {
    to: '/pet-wellness',
    label: 'Pet Wellness & Hydration',
    desc: 'Water intake & weight milestone trends',
    Icon: Droplets,
    iconTone: 'bg-sky-100/80 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300',
  },
]

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)

  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const exploreDropdownRef = useRef<HTMLLIElement | null>(null)

  const clearCloseTimeout = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current)
      closeTimeoutRef.current = null
    }
  }

  const handleExploreMouseEnter = () => {
    clearCloseTimeout()
    setOpen(true)
  }

  const handleExploreMouseLeave = () => {
    clearCloseTimeout()
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false)
    }, 220)
  }

  const handleExploreToggle = () => {
    clearCloseTimeout()
    setOpen((prev) => !prev)
  }

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false)
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false)
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false)

  const { isLoggedIn, user, logout } = useAuth()
  const { activePet, incomingInvites } = useApp()
  const { theme, toggleTheme } = useTheme()
  const pendingInviteCount = incomingInvites.length

  const closeAll = () => {
    clearCloseTimeout()
    setOpen(false)
    setMobileOpen(false)
    setProfileMenuOpen(false)
  }

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (exploreDropdownRef.current && !exploreDropdownRef.current.contains(e.target as Node)) {
        clearCloseTimeout()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      clearCloseTimeout()
    }
  }, [])

  const desktopLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
      isActive
        ? 'bg-brand-sage/12 dark:bg-brand-sage/25 text-brand-accent font-bold shadow-2xs ring-1 ring-brand-sage/20'
        : 'text-foreground/80 dark:text-slate-200 hover:bg-foreground/[0.05] dark:hover:bg-white/[0.06] hover:text-foreground dark:hover:text-white'
    }`

  return (
    <>
      <header
        className="sticky top-0 z-40 shrink-0 border-b border-border/60 bg-background/90 dark:bg-card/92 backdrop-blur-md transition-colors"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            closeAll()
          }
        }}
      >
        <nav className="mx-auto flex h-16 sm:h-[4.25rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Brand Logo */}
          <Link to="/" onClick={closeAll} className="shrink-0 flex items-center group py-0.5">
            <img
              src={theme === 'dark' ? '/images/logo-white.svg' : '/images/logo.svg'}
              alt="Animeal"
              className="h-9 sm:h-10 w-auto transition-transform duration-200 group-hover:scale-[1.02]"
            />
          </Link>

          {/* Desktop Navigation Links */}
          <ul className="hidden shrink-0 whitespace-nowrap items-center gap-1.5 xl:gap-2 lg:flex">
            <li>
              <NavLink to="/" end className={desktopLinkClass}>
                Home
              </NavLink>
            </li>

            <li id="tour-care-schedule">
              <NavLink to="/care-schedule" className={desktopLinkClass}>
                <Calendar className="size-3.5 text-brand-accent" strokeWidth={2} />
                <span>Care Schedule</span>
              </NavLink>
            </li>

            <li id="tour-household">
              <NavLink
                to="/care-network"
                className={desktopLinkClass}
                title="A shared space where everyone involved in a pet's well-being can coordinate care, manage responsibilities, and stay updated."
              >
                <Users className="size-3.5 text-brand-accent" strokeWidth={2} />
                <span>Care Network</span>
                {pendingInviteCount > 0 && (
                  <span className="ml-0.5 inline-flex min-w-4.5 h-4.5 items-center justify-center rounded-full bg-brand-alert px-1 text-[10px] font-extrabold text-white shadow-2xs">
                    {pendingInviteCount}
                  </span>
                )}
              </NavLink>
            </li>

            {/* Explore Tools Dropdown */}
            <li
              id="tour-explore-tools"
              ref={exploreDropdownRef}
              className="relative"
              onMouseEnter={handleExploreMouseEnter}
              onMouseLeave={handleExploreMouseLeave}
            >
              <button
                id="explore-trigger"
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sage/40 cursor-pointer ${
                  open
                    ? 'bg-brand-sage/12 dark:bg-brand-sage/25 text-brand-accent'
                    : 'text-foreground/80 dark:text-slate-200 hover:bg-foreground/[0.05] dark:hover:bg-white/[0.06] hover:text-foreground dark:hover:text-white'
                }`}
                onClick={handleExploreToggle}
                aria-expanded={open}
                aria-haspopup="true"
              >
                <span>Explore Tools</span>
                <ChevronDown
                  className={`size-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                  strokeWidth={2}
                />
              </button>

              {open && (
                <div
                  id="explore-panel"
                  className="absolute left-1/2 top-full z-50 mt-2.5 w-[22rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-border/80 bg-card p-2.5 shadow-xl shadow-brand-dark/10 dark:shadow-black/40 ring-1 ring-black/5 animate-scale-in before:absolute before:-top-3 before:inset-x-0 before:h-3 before:content-['']"
                  onMouseEnter={handleExploreMouseEnter}
                  onMouseLeave={handleExploreMouseLeave}
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Nutrition &amp; Wellness Suite
                  </div>
                  <div className="space-y-0.5">
                    {exploreLinks.map((link) => {
                      const Icon = link.Icon
                      return (
                        <Link
                          key={link.to}
                          to={link.to}
                          onClick={closeAll}
                          className="group/item flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-background/80 dark:hover:bg-white/[0.05]"
                        >
                          <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${link.iconTone}`}
                          >
                            <Icon className="size-4" strokeWidth={2} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center justify-between text-sm font-bold text-foreground dark:text-white">
                              <span>{link.label}</span>
                              <ArrowUpRight className="size-3.5 opacity-0 -translate-x-1 transition-all group-hover/item:opacity-60 group-hover/item:translate-x-0" />
                            </p>
                            <p className="text-xs text-muted-foreground truncate">{link.desc}</p>
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )}
            </li>

            <li id="tour-find-vets">
              <Link
                to="/#nearby-vets"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-foreground/80 dark:text-slate-200 transition-all hover:bg-foreground/[0.05] dark:hover:bg-white/[0.06] hover:text-foreground dark:hover:text-white"
              >
                <MapPin className="size-3.5 text-brand-accent" strokeWidth={2} />
                <span>Find Vets</span>
              </Link>
            </li>
          </ul>

          {/* Right Action Area */}
          <div className="hidden items-center gap-2.5 shrink-0 lg:flex">
            {/* Active Pet Pill */}
            {activePet && (
              <Link
                to="/meal-tracker"
                className="flex items-center gap-2 rounded-full border border-border/80 bg-card/80 px-3 py-1 text-xs font-medium text-foreground dark:text-white shadow-2xs transition hover:bg-card hover:border-brand-sage/45"
                title={`Active Pet: ${activePet.name}`}
              >
                <PetAvatar
                  avatarUrl={activePet.avatarUrl}
                  avatarEmoji={activePet.avatarEmoji}
                  species={activePet.species}
                  name={activePet.name}
                  size="xs"
                />
                <span className="max-w-[100px] truncate font-bold">{activePet.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                  {activePet.weight} kg
                </span>
              </Link>
            )}

            {isLoggedIn ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="group relative flex size-9 items-center justify-center rounded-full ring-2 ring-brand-sage/35 hover:ring-brand-sage transition transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sage cursor-pointer"
                  title="Profile Menu & Settings"
                  aria-expanded={profileMenuOpen}
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName || 'User'}
                      className="size-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="size-full rounded-full bg-brand-sage text-white font-bold text-xs flex items-center justify-center">
                      {user?.fullName ? user.fullName[0].toUpperCase() : 'U'}
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-background dark:ring-card" />
                </button>

                {profileMenuOpen && (
                  <div
                    className="absolute right-0 top-full z-50 mt-2.5 w-64 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl border border-border/90 bg-card p-2 shadow-2xl ring-1 ring-black/5 animate-scale-in"
                    onMouseLeave={() => setProfileMenuOpen(false)}
                  >
                    <div className="px-3.5 py-2.5 border-b border-border">
                      <p className="text-xs font-bold text-foreground dark:text-white truncate">
                        {user?.fullName || 'Pinoy Pet Parent'}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {user?.email || 'user@animeal.ph'}
                      </p>
                    </div>

                    <div className="py-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          setIsProfileModalOpen(true)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-muted-foreground dark:text-slate-200 hover:bg-background/60 dark:hover:bg-white/[0.06] transition text-left cursor-pointer"
                      >
                        <UserIcon className="size-4 text-brand-accent" />
                        <span>My Profile</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          setIsSettingsModalOpen(true)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-muted-foreground dark:text-slate-200 hover:bg-background/60 dark:hover:bg-white/[0.06] transition text-left cursor-pointer"
                      >
                        <SettingsIcon className="size-4 text-brand-accent" />
                        <span>Settings</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-muted-foreground dark:text-slate-200 hover:bg-background/60 dark:hover:bg-white/[0.06] transition text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {theme === 'dark' ? (
                            <Sun className="size-4 text-amber-400" />
                          ) : (
                            <Moon className="size-4 text-brand-dark" />
                          )}
                          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                        </div>
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                          {theme === 'dark' ? 'Dark' : 'Light'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          setIsHelpModalOpen(true)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-muted-foreground dark:text-slate-200 hover:bg-background/60 dark:hover:bg-white/[0.06] transition text-left cursor-pointer"
                      >
                        <HelpCircle className="size-4 text-brand-accent" />
                        <span>Help Center</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          window.dispatchEvent(new CustomEvent('open-animeal-tour'))
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-muted-foreground dark:text-slate-200 hover:bg-background/60 dark:hover:bg-white/[0.06] transition text-left cursor-pointer"
                      >
                        <Compass className="size-4 text-brand-accent" />
                        <span>App Tour &amp; Guide</span>
                      </button>
                    </div>

                    <div className="pt-1 border-t border-border">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          logout()
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition text-left cursor-pointer"
                      >
                        <LogOut className="size-4" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button to="/login" variant="ghost" size="sm" className="font-semibold text-foreground text-sm px-3.5">
                  Sign In
                </Button>
                <Button to="/login" size="sm" className="font-semibold shadow-2xs text-sm px-4 rounded-full">
                  <span>Get Started Free</span>
                </Button>
              </div>
            )}
          </div>

          {/* Mobile menu trigger button */}
          <button
            id="mobile-menu-trigger"
            type="button"
            className="flex size-10 items-center justify-center rounded-xl border border-border/80 text-foreground dark:text-white lg:hidden hover:bg-background/60 cursor-pointer"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </nav>

        {/* Mobile menu dropdown drawer */}
        {mobileOpen && (
          <div className="border-t border-border/60 bg-card/98 max-h-[calc(100dvh-4.25rem)] overflow-y-auto overscroll-contain px-5 pb-7 pt-4 backdrop-blur-md lg:hidden animate-slide-up">
            {activePet && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/70 p-3.5 text-sm">
                <div className="flex items-center gap-2.5 font-bold text-foreground dark:text-white">
                  <PetAvatar
                    avatarUrl={activePet.avatarUrl}
                    avatarEmoji={activePet.avatarEmoji}
                    species={activePet.species}
                    name={activePet.name}
                    size="sm"
                  />
                  <div>
                    <p className="leading-tight">{activePet.name}</p>
                    <p className="text-xs font-normal text-muted-foreground">
                      {activePet.breed || activePet.species} · {activePet.weight} kg
                    </p>
                  </div>
                </div>
                <Link
                  to="/meal-tracker"
                  onClick={closeAll}
                  className="text-xs font-bold text-brand-accent hover:underline"
                >
                  Open Tracker →
                </Link>
              </div>
            )}

            <ul className="space-y-1 font-semibold text-foreground dark:text-white text-sm">
              <li>
                <NavLink
                  to="/"
                  end
                  onClick={closeAll}
                  className={({ isActive }) =>
                    `block rounded-xl px-3.5 py-2.5 transition ${
                      isActive ? 'bg-brand-sage/12 text-brand-accent font-bold' : 'hover:bg-background/70'
                    }`
                  }
                >
                  Home
                </NavLink>
              </li>

              <li>
                <NavLink
                  to="/care-schedule"
                  onClick={closeAll}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition ${
                      isActive ? 'bg-brand-sage/12 text-brand-accent font-bold' : 'hover:bg-background/70'
                    }`
                  }
                >
                  <Calendar className="size-4 text-brand-accent" />
                  <span>Care Schedule &amp; Reminders</span>
                </NavLink>
              </li>

              <li>
                <NavLink
                  to="/care-network"
                  onClick={closeAll}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 transition ${
                      isActive ? 'bg-brand-sage/12 text-brand-accent font-bold' : 'hover:bg-background/70'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="size-4 text-brand-accent" />
                    <span>Care Network</span>
                  </span>
                  {pendingInviteCount > 0 && (
                    <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-brand-alert px-1.5 text-[11px] font-extrabold text-white">
                      {pendingInviteCount}
                    </span>
                  )}
                </NavLink>
              </li>

              <li className="pt-2">
                <p className="px-3.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Explore Tools
                </p>
                <div className="space-y-0.5">
                  {exploreLinks.map((link) => {
                    const Icon = link.Icon
                    return (
                      <NavLink
                        key={link.to}
                        to={link.to}
                        onClick={closeAll}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3.5 py-2.5 transition ${
                            isActive ? 'bg-brand-sage/12 text-brand-accent font-bold' : 'hover:bg-background/70'
                          }`
                        }
                      >
                        <span className={`flex size-8 items-center justify-center rounded-lg ${link.iconTone}`}>
                          <Icon className="size-4" />
                        </span>
                        <span className="font-medium text-foreground dark:text-white">{link.label}</span>
                      </NavLink>
                    )
                  })}
                </div>
              </li>

              <li className="pt-2">
                <Link
                  to="/ask-mealie"
                  onClick={closeAll}
                  className="flex items-center justify-between rounded-xl bg-brand-sage/12 px-3.5 py-2.5 hover:bg-brand-sage/20 text-brand-accent font-bold"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <img
                      src="/images/logo-only.svg"
                      alt=""
                      className="size-6 shrink-0 rounded-full bg-brand-cream p-0.5 object-contain"
                    />
                    <span>Ask Mealie Assistant</span>
                  </span>
                  <Badge variant="secondary" className="text-[10px] bg-brand-sage text-white font-bold">
                    AI
                  </Badge>
                </Link>
              </li>

              <li>
                <Link
                  to="/#nearby-vets"
                  onClick={closeAll}
                  className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 hover:bg-background/70"
                >
                  <MapPin className="size-4 text-brand-accent" />
                  <span>Find Vets</span>
                </Link>
              </li>
            </ul>

            {isLoggedIn ? (
              <div className="mt-5 pt-4 border-t border-border space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    closeAll()
                    setIsProfileModalOpen(true)
                  }}
                  className="w-full flex items-center gap-2.5 py-2.5 px-3 rounded-xl text-sm font-semibold text-foreground dark:text-white hover:bg-muted"
                >
                  <UserIcon className="size-4 text-brand-accent" />
                  <span>My Profile</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeAll()
                    setIsSettingsModalOpen(true)
                  }}
                  className="w-full flex items-center gap-2.5 py-2.5 px-3 rounded-xl text-sm font-semibold text-foreground dark:text-white hover:bg-muted"
                >
                  <SettingsIcon className="size-4 text-brand-accent" />
                  <span>Settings</span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full flex items-center justify-between py-2.5 px-3 rounded-xl text-sm font-semibold text-foreground dark:text-white hover:bg-muted"
                >
                  <div className="flex items-center gap-2.5">
                    {theme === 'dark' ? (
                      <Sun className="size-4 text-amber-400" />
                    ) : (
                      <Moon className="size-4 text-brand-dark" />
                    )}
                    <span>Theme: {theme === 'dark' ? 'Dark' : 'Light'}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeAll()
                    setIsHelpModalOpen(true)
                  }}
                  className="w-full flex items-center gap-2.5 py-2.5 px-3 rounded-xl text-sm font-semibold text-foreground dark:text-white hover:bg-muted"
                >
                  <HelpCircle className="size-4 text-brand-accent" />
                  <span>Help Center</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeAll()
                    window.dispatchEvent(new CustomEvent('open-animeal-tour'))
                  }}
                  className="w-full flex items-center gap-2.5 py-2.5 px-3 rounded-xl text-sm font-semibold text-foreground dark:text-white hover:bg-muted"
                >
                  <Compass className="size-4 text-brand-accent" />
                  <span>App Tour &amp; Guide</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    logout()
                    closeAll()
                  }}
                  className="w-full mt-2 rounded-xl border border-red-200 dark:border-red-900/60 py-2.5 text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  Log Out
                </button>
              </div>
            ) : (
              <div className="mt-5 pt-4 border-t border-border flex gap-2.5">
                <Link
                  to="/login"
                  onClick={closeAll}
                  className="flex-1 rounded-xl border border-border/80 bg-card py-2.5 text-center text-sm font-bold text-foreground"
                >
                  Sign In
                </Link>
                <Link
                  to="/login"
                  onClick={closeAll}
                  className="flex-1 rounded-xl bg-brand-sage py-2.5 text-center text-sm font-bold text-white shadow-2xs"
                >
                  Get Started Free
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      <ProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
      <SettingsModal isOpen={isSettingsModalOpen} onClose={() => setIsSettingsModalOpen(false)} />
      <HelpCenterModal isOpen={isHelpModalOpen} onClose={() => setIsHelpModalOpen(false)} />
    </>
  )
}
