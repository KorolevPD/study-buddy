'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RiLogoutBoxRLine } from '@remixicon/react'
import { Button } from '@workspace/ui/components/button'
import { logoutAction } from '@/actions/auth'

interface LogoutButtonProps {
    /** Компактный вид для хедера: красная иконка без текста, с `aria-label`. */
    iconOnly?: boolean
}

export function LogoutButton({ iconOnly = false }: LogoutButtonProps) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()

    function handleLogout() {
        startTransition(async () => {
            const result = await logoutAction()
            router.replace(result.ok ? (result.redirectTo ?? '/login') : '/login')
            router.refresh()
        })
    }

    if (iconOnly) {
        return (
            <Button
                variant="destructive"
                size="icon-sm"
                aria-label="Выйти"
                onClick={handleLogout}
                disabled={isPending}
            >
                <RiLogoutBoxRLine aria-hidden />
            </Button>
        )
    }

    return (
        <Button variant="outline" size="sm" onClick={handleLogout} disabled={isPending}>
            Выйти
        </Button>
    )
}
