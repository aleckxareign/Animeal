import { Link } from 'react-router-dom'
import {
  Bell,
  Circle,
  Plus,
  Clock,
  ExternalLink,
  Sparkles,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useToast } from '../../context/ToastContext'
import type { Pet } from '../../types'

type QuickRemindersProps = {
  pet: Pet
}

export default function QuickReminders({ pet }: QuickRemindersProps) {
  const { getPendingTasks, completeTask } = useApp()
  const { addToast } = useToast()

  const pendingTasks = getPendingTasks(pet.id)

  const handleComplete = (id: string, title: string) => {
    completeTask(id, 'Me')
    addToast(`Completed: ${title}! Good job! 🐾`, 'success')
  }

  return (
    <div className="rounded-3xl bg-card border border-foreground/10 shadow-sm p-6 sm:p-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-foreground/10 pb-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-brand-accent" />
          <h3 className="font-display text-xl font-bold text-foreground">
            Today&apos;s Care Tasks
          </h3>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/care-schedule"
            className="inline-flex items-center gap-1 rounded-xl bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-brand-dark/10 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </Link>
          <Link
            to="/care-schedule"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-accent hover:underline"
          >
            <span>Full Schedule</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Task List Preview (Check-off enabled; creation lives in /care-schedule) */}
      {pendingTasks.length === 0 ? (
        <div className="py-6 flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 rounded-full bg-brand-sage/10 flex items-center justify-center text-brand-accent mb-2">
            <Sparkles className="h-5 w-5" />
          </div>
          <h4 className="font-semibold text-sm text-foreground">
            All caught up for today!
          </h4>
          <p className="text-xs text-foreground/60 mt-0.5 max-w-xs">
            No pending tasks for {pet.name}. Schedule feeding or medication reminders in{' '}
            <Link to="/care-schedule" className="font-semibold text-brand-accent hover:underline">
              Care Schedule
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {pendingTasks.slice(0, 5).map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-foreground/10 bg-background/20 p-3.5 transition hover:bg-background/40"
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleComplete(task.id, task.title)}
                  className="text-foreground/30 hover:text-brand-accent transition transform hover:scale-110 cursor-pointer"
                  aria-label={`Mark ${task.title} as completed`}
                >
                  <Circle className="h-5 w-5" />
                </button>

                <div>
                  <h4 className="text-sm font-semibold text-foreground">{task.title}</h4>
                  <div className="flex items-center gap-2 text-[11px] text-foreground/60 mt-0.5">
                    <span className="capitalize text-brand-accent font-medium">{task.type}</span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {task.time}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleComplete(task.id, task.title)}
                className="shrink-0 rounded-xl bg-card border border-foreground/10 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-brand-sage hover:text-white transition shadow-2xs cursor-pointer"
              >
                Done
              </button>
            </div>
          ))}

          {pendingTasks.length > 5 && (
            <div className="text-center pt-2">
              <Link
                to="/care-schedule"
                className="text-xs font-bold text-brand-accent hover:underline"
              >
                + {pendingTasks.length - 5} more tasks in Care Schedule →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
