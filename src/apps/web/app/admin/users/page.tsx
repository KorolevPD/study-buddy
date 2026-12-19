import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { buttonVariants } from '@workspace/ui/components/button'
import { Card, CardContent } from '@workspace/ui/components/card'
import { UsersAdmin, type UserRow } from './users-admin'

/** Заголовок вкладки: «Пользователи». */
export const metadata = { title: 'Пользователи' }

export default async function AdminUsersPage() {
    const currentUser = await requireRole(['ADMIN'], '/admin/users')

    const users = await prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true },
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
    })

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="font-heading text-3xl font-semibold tracking-tight">
                        Пользователи
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Смена роли пользователя. Свою роль изменить нельзя.
                    </p>
                </div>
                <Link
                    href="/admin"
                    className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                    Назад
                </Link>
            </div>

            <Card>
                <CardContent>
                    <UsersAdmin
                        users={users satisfies UserRow[]}
                        currentUserId={currentUser.id}
                    />
                </CardContent>
            </Card>
        </main>
    )
}
