'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@workspace/ui/components/button'
import { logoutAction } from '@/actions/auth'

export function LogoutButton() {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()

    function handleLogout() {
        startTransition(async () => {
            const result = await logoutAction()
            router.replace(result.ok ? (result.redirectTo ?? '/login') : '/login')
            router.refresh()
        })
    }

    return (
        <Button variant="outline" size="sm" onClick={handleLogout} disabled={isPending}>
            Выйти
        </Button>
    )
}
