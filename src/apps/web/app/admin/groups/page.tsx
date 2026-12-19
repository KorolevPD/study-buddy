import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { buttonVariants } from '@workspace/ui/components/button'
import { Card, CardContent } from '@workspace/ui/components/card'
import { GroupsAdmin, type GroupRow } from './groups-admin'

/** Заголовок вкладки: «Учебные группы». */
export const metadata = { title: 'Учебные группы' }

export default async function AdminGroupsPage() {
    await requireRole(['ADMIN'], '/admin/groups')

    const groups = await prisma.group.findMany({
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
    })

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="font-heading text-3xl font-semibold tracking-tight">
                        Учебные группы
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Список групп для выбора студентами в профиле.
                    </p>
                </div>
                <Link
                    href="/admin"
                    className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                    Назад в админку
                </Link>
            </div>

            <Card>
                <CardContent>
                    <GroupsAdmin groups={groups satisfies GroupRow[]} />
                </CardContent>
            </Card>
        </main>
    )
}
