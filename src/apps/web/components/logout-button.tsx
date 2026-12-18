'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RiLogoutBoxRLine } from '@remixicon/react'
import {
    AlertDialog,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@workspace/ui/components/alert-dialog'
import { Button, buttonVariants } from '@workspace/ui/components/button'
import { logoutAction } from '@/actions/auth'

interface LogoutButtonProps {
    /** Компактный вид для хедера: красная иконка без текста, с `aria-label`. */
    iconOnly?: boolean
}

export function LogoutButton({ iconOnly = false }: LogoutButtonProps) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()
    const [isOpen, setIsOpen] = useState(false)

    function handleLogout() {
        startTransition(async () => {
            const result = await logoutAction()
            router.replace(result.ok ? (result.redirectTo ?? '/login') : '/login')
            router.refresh()
        })
    }

    return (
        <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
            <AlertDialogTrigger
                aria-label={iconOnly ? 'Выйти' : undefined}
                title={iconOnly ? 'Выйти' : undefined}
                disabled={isPending}
                className={
                    iconOnly
                        ? buttonVariants({ variant: 'destructive', size: 'icon-sm' })
                        : buttonVariants({ variant: 'outline', size: 'sm' })
                }
            >
                {iconOnly ? <RiLogoutBoxRLine aria-hidden /> : 'Выйти'}
            </AlertDialogTrigger>

            <AlertDialogContent onBackdropClick={() => setIsOpen(false)}>
                <AlertDialogHeader>
                    <AlertDialogTitle>Выйти из аккаунта?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Вы действительно хотите завершить сеанс?
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogClose
                        render={
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isPending}
                            />
                        }
                    >
                        Остаться
                    </AlertDialogClose>
                    <Button
                        type="button"
                        variant="destructive"
                        onClick={handleLogout}
                        disabled={isPending}
                    >
                        Выйти
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
