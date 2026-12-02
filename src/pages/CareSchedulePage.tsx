import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar,
  Clock,
  Plus,
  CheckCircle2,
  Trash2,
  User,
  Users,
  UserPlus,
  Bell,
  Repeat,
  CalendarDays,
  CalendarRange,
  BellOff,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import type { ScheduleTask, TaskType } from '../types'
import { formatDate, formatTime, isToday } from '../utils/formatters'
import { getAssignableNetworkMembers } from '../utils/care-network'
import AddTaskModal, { TASK_TYPE_CONFIGS } from '../components/pet-wellness/AddTaskModal'
import PetAvatar from '../components/meal-tracker/PetAvatar'

type ViewMode = 'daily' | 'weekly' | 'all'
type FilterStatus = 'all' | 'pending' | 'completed'

export default function CareSchedulePage() {
  const {
    pets,
    activePet,
    tasks,
    updateTask,
    completeTask,
    snoozeTask,
    removeTask,
    household,
    careNetworks,
    activeNetwork,
    canManageSchedules,
    canLogCareForPet,
  } = useApp()
  const { user } = useAuth()
  const { addToast } = useToast()

  const [selectedPetId, setSelectedPetId] = useState<string>(activePet?.id || pets[0]?.id || 'all')
  const [selectedCategory, setSelectedCategory] = useState<TaskType | 'all'>('all')
  const [selectedAssignee, setSelectedAssignee] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all')
  const [viewMode, setViewMode] = useState<ViewMode>('daily')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [selectedCompleterOverride, setSelectedCompleterOverride] = useState<string | null>(null)
  const [perTaskCompleters, setPerTaskCompleters] = useState<Record<string, string>>({})

  const networkMembers = useMemo(
    () =>
      getAssignableNetworkMembers({
        petId: selectedPetId,
        careNetworks,
        activeNetwork,
        household,
        currentUser: user,
      }),
    [selectedPetId, careNetworks, activeNetwork, household, user],
  )

  const defaultCompleterName =
    networkMembers.find((m) => m.isCurrentUser)?.name ||
    user?.fullName ||
    networkMembers[0]?.name ||
    'Me'

  const activeCompleter =
    selectedCompleterOverride &&
    networkMembers.some((m) => m.name === selectedCompleterOverride)
      ? selectedCompleterOverride
      : defaultCompleterName

  const [hasNotificationPermission, setHasNotificationPermission] = useState(() => {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    )
  })

  const requestNotifications = async () => {
    if (!('Notification' in window)) {
      addToast('Push notifications are not supported on this browser.', 'warning')
      return
    }
    const perm = await Notification.requestPermission()
    if (perm === 'granted') {
      setHasNotificationPermission(true)
      addToast('Browser reminders enabled! You will be notified when care tasks are due.', 'success')
      new Notification('Animeal Care Schedule Active', {
        body: 'You will receive reminders for scheduled pet tasks and feeding.',
        icon: '/favicon.svg',
      })
    } else {
      addToast('Notification permission was denied.', 'warning')
    }
  }

  const filteredTasks = tasks.filter((t) => {
    if (selectedPetId !== 'all' && t.petId !== selectedPetId) return false
    if (selectedCategory !== 'all' && t.type !== selectedCategory) return false
    if (selectedAssignee !== 'all') {
      if (selectedAssignee === '__unassigned__') {
        if (t.assignedTo) return false
      } else if ((t.assignedTo || '').toLowerCase() !== selectedAssignee.toLowerCase()) {
        return false
      }
    }

    if (statusFilter === 'pending' && t.completed) return false
    if (statusFilter === 'completed' && !t.completed) return false

    const todayStr = new Date().toISOString().split('T')[0]
    if (viewMode === 'daily') {
      return t.dueDate === todayStr || (!t.completed && t.dueDate < todayStr)
    }
    if (viewMode === 'weekly') {
      const nextWeek = new Date()
      nextWeek.setDate(nextWeek.getDate() + 7)
      const nextWeekStr = nextWeek.toISOString().split('T')[0]
      return t.dueDate <= nextWeekStr
    }
    return true
  })

  const currentPet = pets.find((p) => p.id === selectedPetId) || activePet || pets[0]

  const handleToggleComplete = (task: ScheduleTask, completerOverride?: string) => {
    if (task.completed) {
      updateTask(task.id, { completed: false, completedBy: undefined, completedAt: undefined })
      addToast(`"${task.title}" marked as pending.`, 'info')
    } else {
      const chosenCompleter =
        completerOverride || perTaskCompleters[task.id] || activeCompleter
      completeTask(task.id, chosenCompleter)
      addToast(`"${task.title}" completed by ${chosenCompleter}! 🐾`, 'success')
    }
  }

  const handleAssignTask = (task: ScheduleTask, nextAssignee: string) => {
    const clean = nextAssignee.trim() || undefined
    updateTask(task.id, { assignedTo: clean })
    addToast(
      clean
        ? `"${task.title}" assigned to ${clean}.`
        : `"${task.title}" opened to all Network Members.`,
      'info',
    )
  }

  const handleSnoozeHours = (taskId: string, hoursAhead: number) => {
    const futureDate = new Date(Date.now() + hoursAhead * 60 * 60 * 1000).toISOString()
    snoozeTask(taskId, futureDate)
    addToast(`Reminder snoozed (+${hoursAhead}h).`, 'info')
  }

  const handleSnoozeTomorrow = (taskId: string) => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(9, 0, 0, 0)
    snoozeTask(taskId, tomorrow.toISOString())
    addToast('Reminder snoozed until tomorrow 9:00 AM.', 'info')
  }

  const handleDelete = (id: string, title: string) => {
    if (window.confirm(`Delete task "${title}"?`)) {
      removeTask(id)
      addToast(`Task "${title}" removed.`, 'info')
    }
  }

  const pendingCount = tasks.filter((t) => !t.completed).length
  const completedTodayCount = tasks.filter(
    (t) => t.completed && t.completedAt && isToday(t.completedAt)
  ).length

  return (
    <div className="min-h-screen bg-background/30 dark:bg-card py-10 px-4 sm:px-8 lg:px-12 transition-colors">
      <div className="mx-auto max-w-[1600px] space-y-8">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-sage/10 dark:bg-brand-sage/20 px-3.5 py-1 text-xs font-bold text-brand-accent mb-2">
              <Calendar className="size-3.5" />
              <span>Scheduling &amp; Smart Reminders System</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-foreground dark:text-white tracking-tight">
              Care Schedule &amp; Reminders
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-1">
              Plan, assign, snooze, and track feeding, medication, grooming, and veterinary care across your Care Network.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!hasNotificationPermission && (
              <button
                type="button"
                onClick={requestNotifications}
                className="flex items-center gap-2 rounded-xl border border-brand-sage/40 bg-card px-4 py-2.5 text-xs font-bold text-brand-accent hover:bg-brand-sage/10 transition cursor-pointer"
              >
                <Bell className="size-4 animate-bounce" />
                <span>Enable Push Notifications</span>
              </button>
            )}

            {pets.some((p) => canManageSchedules(p)) && (
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="flex items-center gap-2 rounded-2xl bg-brand-sage px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-brand-sage/90 hover:shadow-lg transition transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                <Plus className="size-5" />
                <span>Add Care Task</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Stats Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Pending Tasks
            </p>
            <p className="font-display text-3xl font-extrabold text-amber-600 dark:text-amber-300 mt-1">
              {pendingCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Awaiting completion</p>
          </div>

          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Completed Today
            </p>
            <p className="font-display text-3xl font-extrabold text-brand-accent dark:text-emerald-400 mt-1">
              {completedTodayCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Tasks accomplished</p>
          </div>

          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Completing As (Default)
              </p>
              <Link
                to="/care-network"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-accent hover:underline"
              >
                <UserPlus className="size-3" />
                <span>Members ({networkMembers.length})</span>
              </Link>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <Users className="size-4 shrink-0 text-brand-accent" />
              <select
                aria-label="Default Network Member completing tasks"
                value={activeCompleter}
                onChange={(e) => setSelectedCompleterOverride(e.target.value)}
                className="min-w-0 flex-1 bg-background border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground"
              >
                {networkMembers.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                    {m.isCurrentUser ? ' (You)' : ` · ${m.roleLabel}`}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {activeNetwork
                ? `Active Network: ${activeNetwork.name}`
                : 'Default member recorded when marking tasks done'}
            </p>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex rounded-xl bg-muted p-1 text-xs font-bold text-muted-foreground">
              <button
                type="button"
                onClick={() => setViewMode('daily')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer ${
                  viewMode === 'daily'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'hover:text-foreground'
                }`}
              >
                <CalendarDays className="size-3.5" />
                <span>Today&apos;s Agenda</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('weekly')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer ${
                  viewMode === 'weekly'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'hover:text-foreground'
                }`}
              >
                <CalendarRange className="size-3.5" />
                <span>7-Day Agenda</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer ${
                  viewMode === 'all'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'hover:text-foreground'
                }`}
              >
                <Calendar className="size-3.5" />
                <span>All Scheduled</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Status:</span>
              <div className="flex rounded-lg border border-border p-0.5 text-xs font-bold">
                {(['all', 'pending', 'completed'] as FilterStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-md capitalize transition cursor-pointer ${
                      statusFilter === st
                        ? 'bg-brand-sage text-white shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pet Switcher & Category Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="text-xs font-semibold text-muted-foreground shrink-0">Pet:</span>
              <button
                type="button"
                onClick={() => setSelectedPetId('all')}
                className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 transition cursor-pointer ${
                  selectedPetId === 'all'
                    ? 'bg-brand-dark text-white dark:bg-card dark:text-foreground'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                All Pets
              </button>
              {pets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPetId(p.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shrink-0 transition cursor-pointer ${
                    selectedPetId === p.id
                      ? 'bg-brand-sage text-white shadow-xs'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <PetAvatar
                    avatarUrl={p.avatarUrl}
                    avatarEmoji={p.avatarEmoji}
                    species={p.species}
                    name={p.name}
                    size="xs"
                  />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {networkMembers.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">Assigned:</span>
                  <select
                    aria-label="Filter tasks by assigned Network Member"
                    value={selectedAssignee}
                    onChange={(e) => setSelectedAssignee(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-border bg-background text-xs font-bold text-foreground"
                  >
                    <option value="all">All Members</option>
                    {networkMembers.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                        {m.isCurrentUser ? ' (You)' : ''}
                      </option>
                    ))}
                    <option value="__unassigned__">Anyone in Network</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Category:</span>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as TaskType | 'all')}
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-bold text-foreground"
                >
                  <option value="all">All Categories</option>
                  <option value="feeding">Feeding</option>
                  <option value="water">Water Refresh</option>
                  <option value="medication">Medication</option>
                  <option value="grooming">Grooming</option>
                  <option value="exercise">Exercise &amp; Walk</option>
                  <option value="weight-check">Weight Check</option>
                  <option value="vaccination">Vaccination</option>
                  <option value="vet-appointment">Veterinary Visit</option>
                  <option value="deworming">Deworming</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Task Cards List */}
        {filteredTasks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card p-12 text-center space-y-4 shadow-sm">
            <div className="size-16 rounded-full bg-brand-sage/10 text-brand-accent flex items-center justify-center mx-auto">
              <Calendar className="size-8" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-foreground">
                Walang naka-schedule na task!
              </h3>
              <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">
                Lahat ng reminders ay natapos na o wala pang naka-schedule sa napiling filter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-sage px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand-sage/90 transition cursor-pointer"
            >
              <Plus className="size-4" />
              <span>Mag-schedule ng Task</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTasks.map((task) => {
              const cfg = TASK_TYPE_CONFIGS[task.type] || TASK_TYPE_CONFIGS.feeding
              const Icon = cfg.icon
              const associatedPet = pets.find((p) => p.id === task.petId)
              const petMembers = getAssignableNetworkMembers({
                petId: task.petId,
                careNetworks,
                activeNetwork,
                household,
                currentUser: user,
              })
              const cardCompleter =
                perTaskCompleters[task.id] &&
                petMembers.some((m) => m.name === perTaskCompleters[task.id])
                  ? perTaskCompleters[task.id]
                  : petMembers.some((m) => m.name === activeCompleter)
                    ? activeCompleter
                    : petMembers[0]?.name || activeCompleter
              const selectedCompleterMeta = petMembers.find(
                (m) => m.name.toLowerCase() === cardCompleter.toLowerCase(),
              )
              const assignedMemberMeta = task.assignedTo
                ? petMembers.find(
                    (m) => m.name.toLowerCase() === task.assignedTo!.toLowerCase(),
                  )
                : undefined
              const canManageCard = canManageSchedules(associatedPet)

              return (
                <div
                  key={task.id}
                  className={`relative rounded-2xl border p-5 transition flex flex-col justify-between shadow-2xs ${
                    task.completed
                      ? 'border-border bg-muted/60 dark:bg-card/40 opacity-75'
                      : 'border-border bg-card hover:border-brand-sage/60 hover:shadow-md'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row: Category badge & Delete */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${cfg.badgeBg} ${cfg.badgeText}`}
                        >
                          <Icon className="size-3.5" />
                          <span>{cfg.label}</span>
                        </span>

                        {task.frequency !== 'once' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">
                            <Repeat className="size-2.5" />
                            <span className="capitalize">{task.frequency}</span>
                          </span>
                        )}
                      </div>

                      {canManageSchedules(associatedPet) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(task.id, task.title)}
                          className="size-7 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition cursor-pointer"
                          title="Delete task"
                          aria-label={`Delete ${task.title}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Title & Notes */}
                    <div>
                      <h3
                        className={`text-base font-bold leading-snug ${
                          task.completed
                            ? 'line-through text-muted-foreground'
                            : 'text-foreground'
                        }`}
                      >
                        {task.title}
                      </h3>
                      {task.notes && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {task.notes}
                        </p>
                      )}
                    </div>

                    {/* Pet & Due Metadata */}
                    <div className="pt-2 border-t border-border space-y-1.5 text-xs text-muted-foreground">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Clock className="size-3.5 text-brand-accent" />
                          <span>
                            {formatDate(task.dueDate)} • {formatTime(task.time)}
                          </span>
                        </span>

                        {associatedPet && (
                          <span className="font-bold text-foreground flex items-center gap-1.5">
                            <PetAvatar
                              avatarUrl={associatedPet.avatarUrl}
                              avatarEmoji={associatedPet.avatarEmoji}
                              species={associatedPet.species}
                              name={associatedPet.name}
                              size="xs"
                            />
                            <span>{associatedPet.name}</span>
                          </span>
                        )}
                      </div>

                      {!task.completed && task.snoozedUntil && (
                        <div className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          <BellOff className="size-3" />
                          <span>
                            Snoozed until {formatDate(task.snoozedUntil)} •{' '}
                            {formatTime(task.snoozedUntil)}
                          </span>
                        </div>
                      )}

                      {/* Assigned Network Member (editable by Owners/Admins, readable by all) */}
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <span className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                          <User className="size-3 text-brand-accent" />
                          <span>Assigned to:</span>
                        </span>

                        {canManageCard && !task.completed ? (
                          <select
                            aria-label={`Assign ${task.title} to a Network Member`}
                            value={task.assignedTo || ''}
                            onChange={(e) => handleAssignTask(task, e.target.value)}
                            className="min-w-0 max-w-[11.5rem] truncate rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-bold text-foreground cursor-pointer focus:border-brand-sage focus:outline-none"
                          >
                            <option value="">Anyone in Network</option>
                            {petMembers.map((m) => (
                              <option key={m.id} value={m.name}>
                                {m.name}
                                {m.isCurrentUser ? ' (You)' : ''}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-foreground truncate">
                            {assignedMemberMeta && (
                              assignedMemberMeta.avatarUrl ? (
                                <img
                                  src={assignedMemberMeta.avatarUrl}
                                  alt={assignedMemberMeta.name}
                                  className="size-4 shrink-0 rounded-full object-cover"
                                />
                              ) : (
                                <span
                                  className="flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                                  style={{ backgroundColor: assignedMemberMeta.color }}
                                >
                                  {assignedMemberMeta.name.charAt(0).toUpperCase()}
                                </span>
                              )
                            )}
                            <span className="truncate">
                              {task.assignedTo || 'Anyone in Network'}
                            </span>
                          </span>
                        )}
                      </div>

                      {task.completed && task.completedBy && (
                        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-2 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium flex items-center gap-1.5">
                          <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
                          <span>
                            Completed by <strong>{task.completedBy}</strong>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Completion & Snooze Action Buttons */}
                  {canLogCareForPet(associatedPet) ? (
                    <div className="mt-4 pt-3 border-t border-border space-y-2.5">
                      {!task.completed && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-background/70 border border-border/70 px-2.5 py-1.5 text-[11px]">
                          <span className="text-muted-foreground font-semibold shrink-0">
                            Completing as:
                          </span>
                          <div className="flex min-w-0 items-center gap-1.5">
                            {selectedCompleterMeta?.avatarUrl ? (
                              <img
                                src={selectedCompleterMeta.avatarUrl}
                                alt={selectedCompleterMeta.name}
                                className="size-4 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span
                                className="flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                                style={{
                                  backgroundColor:
                                    selectedCompleterMeta?.color || '#44632f',
                                }}
                              >
                                {cardCompleter.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <select
                              aria-label={`Choose Network Member marking ${task.title} completed`}
                              value={cardCompleter}
                              onChange={(e) =>
                                setPerTaskCompleters((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              className="min-w-0 max-w-[10.5rem] truncate bg-transparent font-bold text-foreground focus:outline-none cursor-pointer"
                            >
                              {petMembers.map((m) => (
                                <option key={m.id} value={m.name}>
                                  {m.name}
                                  {m.isCurrentUser ? ' (You)' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleComplete(task, cardCompleter)}
                        className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
                          task.completed
                            ? 'border border-border bg-card text-muted-foreground hover:bg-muted'
                            : 'bg-brand-sage text-white hover:bg-brand-sage/90 active:scale-[0.99]'
                        }`}
                      >
                        <CheckCircle2 className="size-4" />
                        <span>{task.completed ? 'Mark as Incomplete' : 'Mark as Completed'}</span>
                      </button>

                      {!task.completed && (
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-muted-foreground font-medium">Snooze:</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSnoozeHours(task.id, 1)}
                              className="rounded-lg border border-border bg-background px-2.5 py-1 font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                            >
                              +1 hour
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSnoozeTomorrow(task.id)}
                              className="rounded-lg border border-border bg-background px-2.5 py-1 font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                            >
                              Tomorrow 9 AM
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 pt-3 border-t border-border text-[11px] font-medium text-muted-foreground">
                      Viewer Role · Read-only schedule item
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Add Task Modal */}
      {currentPet && (
        <AddTaskModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          petId={currentPet.id}
          petName={currentPet.name}
        />
      )}
    </div>
  )
}
