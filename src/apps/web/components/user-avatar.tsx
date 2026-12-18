import Image from 'next/image'
import { getAvatarInitial } from '@workspace/lib'
import { cn } from '@workspace/ui/lib/utils'

interface UserAvatarProps {
    name: string
    avatarUrl?: string | null
    /** Размер стороны в пикселях. */
    size?: number
    className?: string
}

/**
 * Круглый аватар пользователя: загруженное фото либо плейсхолдер
 * в фирменном зелёном цвете (`--primary`) с первой буквой имени.
 */
export function UserAvatar({ name, avatarUrl, size = 32, className }: UserAvatarProps) {
    if (avatarUrl) {
        return (
            <Image
                src={avatarUrl}
                alt={`Аватар ${name}`}
                width={size}
                height={size}
                className={cn('rounded-full object-cover', className)}
                style={{ width: size, height: size }}
            />
        )
    }

    return (
        <span
            aria-hidden="true"
            className={cn(
                'flex shrink-0 items-center justify-center rounded-full bg-primary font-medium text-primary-foreground select-none',
                className
            )}
            style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
        >
            {getAvatarInitial(name)}
        </span>
    )
}
