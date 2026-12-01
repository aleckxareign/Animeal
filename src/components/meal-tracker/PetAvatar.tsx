import type { Species } from '../../types'

type PetAvatarProps = {
  avatarUrl?: string
  avatarEmoji?: string
  species?: Species
  name?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<PetAvatarProps['size']>, string> = {
  xs: 'size-6 text-sm',
  sm: 'size-8 text-base',
  md: 'size-10 text-xl',
  lg: 'size-14 text-2xl',
  xl: 'size-20 text-4xl',
}

export default function PetAvatar({
  avatarUrl,
  avatarEmoji,
  species = 'dog',
  name = 'Pet',
  size = 'md',
  className = '',
}: PetAvatarProps) {
  const fallbackEmoji = avatarEmoji || (species === 'cat' ? '🐱' : '🐶')

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-amber-100/70 dark:bg-amber-500/15 ${SIZE_CLASSES[size]} ${className}`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={`${name} avatar`}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="leading-none">{fallbackEmoji}</span>
      )}
    </span>
  )
}
