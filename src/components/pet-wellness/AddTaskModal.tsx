import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  X,
  Calendar,
  Clock,
  FileText,
  Tag,
  Users,
  Check,
  UserPlus,
} from 'lucide-react'
import type { TaskType, TaskFrequency } from '../../types'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { getAssignableNetworkMembers } from '../../utils/care-network'
import PetAvatar from '../meal-tracker/PetAvatar'
import { TASK_TYPE_CONFIGS } from './taskConfigs'
export { TASK_TYPE_CONFIGS }

interface AddTaskModalProps {
  isOpen: boolean
  onClose: () => void
  petId: string
  petName: string
}

const taskTypeEntries = Object.entries(TASK_TYPE_CONFIGS) as [
  TaskType,
  (typeof TASK_TYPE_CONFIGS)[TaskType],
][]

export default function AddTaskModal({
  isOpen,
  onClose,
  petId,
  petName,
}: AddTaskModalProps) {
  const {
    pets,
    addTask,
    careNetworks,
    activeNetwork,
    household,
    canManageSchedules,
  } = useApp()
  const { user } = useAuth()
  const { addToast } = useToast()

  const todayStr = new Date().toISOString().split('T')[0]
  const defaultTimeStr = '08:00'

  const [selectedPetIdOverride, setSelectedPetIdOverride] = useState<string | null>(null)
  const [type, setType] = useState<TaskType>('feeding')
  const [title, setTitle] = useState<string>(TASK_TYPE_CONFIGS.feeding.defaultTitle)
  const [dueDate, setDueDate] = useState<string>(todayStr)
  const [time, setTime] = useState<string>(defaultTimeStr)
  const [frequency, setFrequency] = useState<TaskFrequency>('daily')
  const [assignedTo, setAssignedTo] = useState<string>('')
  const [notes, setNotes] = useState<string>('')
  const [error, setError] = useState<string>('')

  const manageablePets = useMemo(
    () => pets.filter((p) => canManageSchedules(p)),
    [pets, canManageSchedules],
  )

  const targetPet =
    manageablePets.find((p) => p.id === (selectedPetIdOverride || petId)) ||
    manageablePets[0] ||
    pets.find((p) => p.id === petId) ||
    null

  const effectivePetId = targetPet?.id || petId
  const effectivePetName = targetPet?.name || petName

  const networkMembers = useMemo(
    () =>
      getAssignableNetworkMembers({
        petId: effectivePetId,
        careNetworks,
        activeNetwork,
        household,
        currentUser: user,
      }),
    [effectivePetId, careNetworks, activeNetwork, household, user],
  )

  if (!isOpen) return null

  const resetForm = () => {
    setSelectedPetIdOverride(null)
    setType('feeding')
    setTitle(TASK_TYPE_CONFIGS.feeding.defaultTitle)
    setDueDate(new Date().toISOString().split('T')[0])
    setTime('08:00')
    setFrequency('daily')
    setAssignedTo('')
    setNotes('')
    setError('')
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const handleTypeSelect = (selected: TaskType) => {
    setType(selected)
    const currentIsDefault = taskTypeEntries.some(([, cfg]) => cfg.defaultTitle === title)
    if (!title || currentIsDefault) {
      setTitle(TASK_TYPE_CONFIGS[selected].defaultTitle)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      setError('Please provide a title for the task.')
      return
    }
    if (!dueDate) {
      setError('Please select a due date.')
      return
    }

    const cleanAssignee = assignedTo.trim() || undefined

    addTask({
      petId: effectivePetId,
      type,
      title: title.trim(),
      notes: notes.trim() || undefined,
      frequency,
      time: time || '08:00',
      dueDate,
      assignedTo: cleanAssignee,
    })

    addToast(
      cleanAssignee
        ? `Task "${title.trim()}" scheduled for ${effectivePetName} (assigned to ${cleanAssignee})!`
        : `Task "${title.trim()}" scheduled for ${effectivePetName}!`,
      'success',
    )
    resetForm()
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-task-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
    >
      <div className="relative w-full max-w-lg my-0 bg-card rounded-2xl shadow-xl max-h-[calc(100dvh-2rem)] overflow-y-auto animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-background/60">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-brand-sage/15 text-brand-accent">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 id="add-task-title" className="font-semibold text-foreground">
                Schedule Care Task
              </h3>
              <p className="text-xs text-muted-foreground">
                For {effectivePetName} &amp; Care Network reminders
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 text-muted-foreground hover:text-muted-foreground hover:bg-muted rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar">
          {error && (
            <div className="p-3 text-xs font-medium text-destructive bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-400/30 rounded-lg">
              {error}
            </div>
          )}

          {/* Pet Selector (when user manages 2+ pets) */}
          {manageablePets.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                Select Pet
              </label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {manageablePets.map((p) => {
                  const isSelected = p.id === effectivePetId
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPetIdOverride(p.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold shrink-0 transition cursor-pointer ${
                        isSelected
                          ? 'bg-brand-sage/10 border-brand-sage text-foreground ring-2 ring-brand-sage/20'
                          : 'bg-background border-border text-muted-foreground hover:bg-muted'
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
                  )
                })}
              </div>
            </div>
          )}

          {/* Task Type Grid */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Task Category <span className="text-destructive">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {taskTypeEntries.map(([tKey, cfg]) => {
                const Icon = cfg.icon
                const isSelected = type === tKey
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => handleTypeSelect(tKey)}
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border text-center transition-all ${
                      isSelected
                        ? `bg-brand-sage/10 border-brand-sage ring-2 ring-brand-sage/20 font-semibold text-foreground shadow-xs`
                        : `bg-background border-border text-muted-foreground hover:bg-muted hover:border-border`
                    }`}
                  >
                    <div
                      className={`p-1.5 rounded-lg ${
                        isSelected ? cfg.badgeBg + ' ' + cfg.badgeText : 'bg-card text-muted-foreground shadow-2xs'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs leading-tight line-clamp-1">{cfg.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Title */}
          <div>
            <label htmlFor="task-title" className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-muted-foreground" />
              Task Title <span className="text-destructive">*</span>
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                setError('')
              }}
              placeholder="e.g., Morning kibble + fish oil"
              className="w-full px-3.5 py-2.5 text-sm font-medium text-foreground bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-sage focus:border-transparent transition-all placeholder:text-muted-foreground"
              required
            />
          </div>

          {/* Date & Time Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="due-date" className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                Due Date <span className="text-destructive">*</span>
              </label>
              <input
                id="due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm text-foreground bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-sage focus:border-transparent transition-all"
                required
              />
            </div>

            <div>
              <label htmlFor="due-time" className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                Time
              </label>
              <input
                id="due-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm text-foreground bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-sage focus:border-transparent transition-all"
              />
            </div>
          </div>

          {/* Frequency */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Recurrence / Frequency
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'once', label: 'One-time' },
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                ] as const
              ).map((freq) => (
                <button
                  key={freq.id}
                  type="button"
                  onClick={() => setFrequency(freq.id)}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all border ${
                    frequency === freq.id
                      ? 'bg-brand-sage text-white border-brand-sage shadow-xs'
                      : 'bg-background text-muted-foreground border-border hover:bg-muted'
                  }`}
                >
                  {freq.label}
                </button>
              ))}
            </div>
          </div>

          {/* Assign to Network Member */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-muted-foreground" />
                Assign to Network Member
              </label>
              <Link
                to="/care-network"
                onClick={handleClose}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-accent hover:underline"
              >
                <UserPlus className="w-3 h-3" />
                <span>Manage Members</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAssignedTo('')}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                  assignedTo === ''
                    ? 'bg-brand-sage/10 border-brand-sage ring-2 ring-brand-sage/20 text-foreground'
                    : 'bg-background border-border text-muted-foreground hover:bg-muted'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-sage/15 text-brand-accent">
                    <Users className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-foreground">
                      Anyone in Network
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      Open to all members
                    </p>
                  </div>
                </div>
                {assignedTo === '' && (
                  <Check className="size-3.5 shrink-0 text-brand-accent" />
                )}
              </button>

              {networkMembers.map((member) => {
                const isSelected =
                  assignedTo.trim().toLowerCase() === member.name.toLowerCase()
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setAssignedTo(member.name)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-brand-sage/10 border-brand-sage ring-2 ring-brand-sage/20 text-foreground'
                        : 'bg-background border-border text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="size-7 shrink-0 rounded-full object-cover border border-border"
                        />
                      ) : (
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                          style={{ backgroundColor: member.color }}
                        >
                          {member.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-foreground">
                          {member.name}
                          {member.isCurrentUser ? ' (You)' : ''}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {member.roleLabel}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="size-3.5 shrink-0 text-brand-accent" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="task-notes" className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
              Notes / Instructions <span className="font-normal text-muted-foreground lowercase">(optional)</span>
            </label>
            <textarea
              id="task-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Mix 1 dropper with wet food; don't give on an empty stomach."
              className="w-full px-3.5 py-2.5 text-sm text-foreground bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-sage focus:border-transparent transition-all placeholder:text-muted-foreground resize-none"
            />
          </div>

          {/* Modal Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-brand-dark hover:bg-brand-sage rounded-xl shadow-xs transition-colors"
            >
              Add Schedule Task
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
