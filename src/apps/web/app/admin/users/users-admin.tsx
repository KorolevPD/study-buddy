'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ROLE_LABELS, type Role } from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@workspace/ui/components/select'
import { updateUserRoleAction } from '@/actions/users'

export interface UserRow {
    id: string
    name: string
    email: string
    role: Role
}

const ROLE_OPTIONS: Role[] = ['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT']

interface UsersAdminProps {
    users: UserRow[]
    currentUserId: string
}

interface Feedback {
    kind: 'ok' | 'error'
    text: string
}

export function UsersAdmin({ users, currentUserId }: UsersAdminProps) {
    const router = useRouter()
    const [pendingId, setPendingId] = useState<string | null>(null)
    const [feedback, setFeedback] = useState<Feedback | null>(null)

    async function handleRoleChange(user: UserRow, role: string | null) {
        if (!role || role === user.role) return

        setPendingId(user.id)
        setFeedback(null)

        const result = await updateUserRoleAction({ userId: user.id, role })
        setPendingId(null)

        if (!result.ok) {
            setFeedback({
                kind: 'error',
                text: result.formError ?? 'Не удалось изменить роль',
            })
            return
        }

        setFeedback({ kind: 'ok', text: result.message ?? 'Роль обновлена' })
        router.refresh()
    }

    if (users.length === 0) {
        return <p className="text-sm text-muted-foreground">Пользователей пока нет.</p>
    }

    return (
        <div className="flex flex-col gap-4">
            {feedback ? (
                <Alert
                    variant={feedback.kind === 'error' ? 'destructive' : undefined}
                    className={
                        feedback.kind === 'error'
                            ? 'border-destructive/30 bg-destructive/10'
                            : undefined
                    }
                >
                    <AlertDescription>{feedback.text}</AlertDescription>
                </Alert>
            ) : null}

            <ul className="flex flex-col divide-y divide-border/60">
                {users.map((user) => {
                    const isSelf = user.id === currentUserId
                    const isPending = pendingId === user.id

                    return (
                        <li
                            key={user.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                            <div className="flex min-w-0 flex-col">
                                <span className="font-medium">
                                    {user.name}
                                    {isSelf ? (
                                        <span className="ml-2 text-xs text-muted-foreground">
                                            (вы)
                                        </span>
                                    ) : null}
                                </span>
                                <span className="truncate text-sm text-muted-foreground">
                                    {user.email}
                                </span>
                            </div>

                            <Select
                                value={user.role}
                                items={ROLE_OPTIONS.map((role) => ({
                                    value: role,
                                    label: ROLE_LABELS[role],
                                }))}
                                onValueChange={(value) => handleRoleChange(user, value)}
                                disabled={isSelf || isPending}
                            >
                                <SelectTrigger
                                    className="w-48"
                                    aria-label={`Роль пользователя ${user.name}`}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {ROLE_OPTIONS.map((role) => (
                                        <SelectItem key={role} value={role}>
                                            {ROLE_LABELS[role]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}
