import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  UserPlus,
  Utensils,
  Droplets,
  Scale,
  CheckCircle2,
  Copy,
  Check,
  Trash2,
  Calendar,
  Activity,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { timeAgo } from '../utils/formatters'
import PetAvatar from '../components/meal-tracker/PetAvatar'
import type { HouseholdInvitation } from '../types'

type InviteRole = 'admin' | 'caregiver' | 'sitter'

export default function HouseholdPage() {
  const { pets, household, addMember, removeMember, getRecentActivity } = useApp()
  const { user } = useAuth()
  const { addToast } = useToast()

  const householdName = user?.fullName
    ? `${user.fullName.split(' ')[0]}'s Household`
    : 'My Pet Household'

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<InviteRole>('caregiver')
  const [copiedLink, setCopiedLink] = useState(false)
  const [invitations, setInvitations] = useState<HouseholdInvitation[]>([])

  const handleSendInvite = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim()) return

    const newInv: HouseholdInvitation = {
      id: `inv-${Date.now()}`,
      email: inviteEmail.trim(),
      role: inviteRole,
      invitedAt: new Date().toISOString(),
      invitedBy: household[0]?.name || 'Me',
      status: 'pending',
    }

    setInvitations((prev) => [newInv, ...prev])
    addMember(inviteEmail.split('@')[0])
    addToast(`Invitation sent to ${inviteEmail}!`, 'success')
    setInviteEmail('')
    setIsInviteModalOpen(false)
  }

  const handleAcceptInvitation = (id: string) => {
    const inv = invitations.find((i) => i.id === id)
    if (inv) {
      addMember(inv.email.split('@')[0])
      setInvitations((prev) => prev.filter((i) => i.id !== id))
      addToast('Joined household from invitation!', 'success')
    }
  }

  const handleRejectInvitation = (id: string) => {
    setInvitations((prev) => prev.filter((i) => i.id !== id))
    addToast('Invitation declined.', 'info')
  }

  const handleCopyInviteLink = () => {
    const inviteLink = `${window.location.origin}/household?invite=animeal-family-${Date.now().toString(36)}`
    navigator.clipboard.writeText(inviteLink)
    setCopiedLink(true)
    addToast('Household invite link copied to clipboard! 📋', 'success')
    setTimeout(() => setCopiedLink(false), 2500)
  }

  // Unified Household Activity Log across all pets (feeding, water, weight, tasks)
  const recentActivities = getRecentActivity(undefined, 20)

  const renderActivityIcon = (kind: 'meal' | 'water' | 'weight' | 'task') => {
    switch (kind) {
      case 'water':
        return <Droplets className="size-4 text-cyan-600 dark:text-cyan-300" />
      case 'weight':
        return <Scale className="size-4 text-amber-600 dark:text-amber-300" />
      case 'task':
        return <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-300" />
      case 'meal':
      default:
        return <Utensils className="size-4 text-brand-accent" />
    }
  }

  return (
    <div className="min-h-screen bg-background/30 dark:bg-card py-10 px-4 sm:px-8 lg:px-12 transition-colors">
      <div className="mx-auto max-w-[1600px] space-y-8">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-sage/10 dark:bg-brand-sage/20 px-3.5 py-1 text-xs font-bold text-brand-accent mb-2">
              <Users className="size-3.5" />
              <span>Collaborative Pet Care Platform</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
              Shared Household Management
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-1">
              Coordinate caregivers, share pet profiles, and review every feeding, water, weight, and task update in one live log.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-bold text-foreground hover:bg-muted transition cursor-pointer"
            >
              {copiedLink ? <Check className="size-4 text-brand-accent" /> : <Copy className="size-4" />}
              <span>{copiedLink ? 'Link Copied!' : 'Copy Shareable Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsInviteModalOpen(true)}
              className="flex items-center gap-2 rounded-2xl bg-brand-sage px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-brand-sage/90 hover:shadow-lg transition transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              <UserPlus className="size-5" />
              <span>Invite Member</span>
            </button>
          </div>
        </div>

        {/* SECTION 1: Household Overview & Members */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Household Info Card */}
          <div className="lg:col-span-7 rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-accent">
                  Active Household
                </span>
                <h2 className="font-display text-2xl font-bold text-foreground mt-0.5">
                  {householdName}
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Online &amp; Synced</span>
              </span>
            </div>

            {/* Domain Quick Links */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                to="/meal-tracker"
                className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/60 p-4 hover:border-brand-sage/50 hover:bg-brand-sage/5 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-sage/15 text-brand-accent">
                    <Utensils className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">Log a Meal</p>
                    <p className="text-xs text-muted-foreground truncate">
                      Open Meal Tracker &amp; Portions
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>

              <Link
                to="/care-schedule"
                className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/60 p-4 hover:border-brand-sage/50 hover:bg-brand-sage/5 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <Calendar className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">Care Tasks</p>
                    <p className="text-xs text-muted-foreground truncate">
                      Manage schedule &amp; reminders
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </div>

            {/* Shared Pet Profiles in Household */}
            <div>
              <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">
                Shared Pets in this Household ({pets.length})
              </h3>
              {pets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground space-y-2">
                  <p>No pets registered in this household yet.</p>
                  <Link
                    to="/meal-tracker"
                    className="inline-flex items-center gap-1 font-bold text-brand-accent hover:underline"
                  >
                    <span>Add your first pet in Meal Tracker</span>
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pets.map((pet) => (
                    <div
                      key={pet.id}
                      className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between p-3.5 rounded-2xl border border-border bg-muted/50 dark:bg-card/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PetAvatar
                          avatarUrl={pet.avatarUrl}
                          avatarEmoji={pet.avatarEmoji}
                          species={pet.species}
                          name={pet.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground truncate">{pet.name}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {pet.species} • {pet.breed || 'Mixed'} ({pet.weight} kg)
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-brand-accent bg-brand-sage/10 px-2 py-0.5 rounded-md shrink-0">
                        Shared ✓
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Members & Roles Column */}
          <div className="lg:col-span-5 rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between">
              <div>
                <h3 className="font-bold text-lg text-foreground">Household Members</h3>
                <p className="text-xs text-muted-foreground">Roles and care permissions</p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                {household.length} active
              </span>
            </div>

            <div className="space-y-3">
              {household.map((member) => (
                <div
                  key={member.id}
                  className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between p-3.5 rounded-2xl border border-border/80 bg-muted/50 dark:bg-card/40"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="size-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-xs"
                      style={{ backgroundColor: member.color || '#44632f' }}
                    >
                      {member.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-foreground">{member.name}</p>
                        {member.isOwner && (
                          <span className="text-[10px] font-bold bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                            Owner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {member.role
                          ? member.role.toUpperCase()
                          : member.isOwner
                            ? 'Primary Caregiver'
                            : 'Caregiver'}
                      </p>
                    </div>
                  </div>

                  {!member.isOwner && (
                    <button
                      type="button"
                      onClick={() => removeMember(member.id)}
                      className="size-8 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition cursor-pointer"
                      title="Remove member"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Pending Invitations Section */}
            {invitations.length > 0 && (
              <div className="pt-4 border-t border-border space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Pending Invitations ({invitations.length})
                </h4>
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-2xl border border-amber-200 dark:border-amber-400/30 bg-amber-50/50 dark:bg-amber-950/20 flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-foreground">{inv.email}</p>
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        Role: {inv.role} • Invited {timeAgo(inv.invitedAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAcceptInvitation(inv.id)}
                        className="px-2.5 py-1 rounded-lg bg-brand-sage text-white text-xs font-bold shadow-xs hover:bg-brand-sage/90 cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectInvitation(inv.id)}
                        className="px-2.5 py-1 rounded-lg border border-border text-muted-foreground text-xs font-bold hover:bg-card cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* SECTION 2: Unified Household Activity Log */}
        <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="size-5 text-brand-accent" />
                <h3 className="font-bold text-xl text-foreground">Household Activity Log</h3>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Unified live timeline of meals, water logs, weigh-ins, and completed care tasks.
              </p>
            </div>
            <span className="text-xs font-bold text-brand-accent bg-brand-sage/10 px-3 py-1 rounded-full">
              Live Updates
            </span>
          </div>

          <div className="space-y-3">
            {recentActivities.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No household activity logged yet. Log meals in Meal Tracker, water/weight in Pet Wellness, or complete tasks in Care Schedule.
              </p>
            ) : (
              recentActivities.map((act) => (
                <div
                  key={act.id}
                  className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between p-3.5 rounded-2xl border border-border bg-muted/40 dark:bg-card/30 hover:bg-card transition shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-9 shrink-0 rounded-xl bg-brand-sage/15 flex items-center justify-center">
                      {renderActivityIcon(act.kind)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">
                        {act.summary} • <span className="text-brand-accent">{act.petName}</span>
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        Logged by <strong className="text-foreground">{act.actor}</strong>
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-medium text-muted-foreground shrink-0">
                    {timeAgo(act.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Security & RLS Compliance Notice */}
        <div className="rounded-2xl border border-brand-sage/20 bg-brand-sage/5 p-4 flex items-center gap-3">
          <ShieldCheck className="size-5 text-brand-accent shrink-0" />
          <p className="text-xs text-foreground/80">
            <strong>Row Level Security (RLS) Active:</strong> All household members share authorized access to feeding logs and health records through Supabase Cloud. Unauthorized third parties cannot view your pet profiles.
          </p>
        </div>
      </div>

      {/* Invite Member Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="relative w-full max-w-md rounded-3xl bg-card border border-border shadow-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 space-y-5">
            <div className="flex max-sm:flex-wrap max-sm:gap-3 items-center justify-between">
              <h3 className="font-bold text-lg text-foreground flex items-center gap-2">
                <UserPlus className="size-5 text-brand-accent" />
                <span>Invite Household Member</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsInviteModalOpen(false)}
                className="size-8 rounded-full text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendInvite} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">
                  Email Address or Name
                </label>
                <input
                  type="text"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="e.g. maria.santos@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-card text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand-sage/40"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">
                  Household Role &amp; Permissions
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as InviteRole)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-card text-sm font-bold text-foreground"
                >
                  <option value="caregiver">Caregiver (Can log feeding &amp; complete tasks)</option>
                  <option value="admin">Family Admin (Full pet &amp; schedule edit permissions)</option>
                  <option value="sitter">Guest / Pet Sitter (Temporary feeding logger)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-brand-sage text-white text-xs font-bold shadow-md hover:bg-brand-sage/90 cursor-pointer"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
