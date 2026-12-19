import Link from 'next/link'
import { requireRole, ROLE_LABELS } from '@/lib/auth'
import { Badge } from '@workspace/ui/components/badge'
import { buttonVariants } from '@workspace/ui/components/button'
import { Card, CardContent } from '@workspace/ui/components/card'

/** Заголовок вкладки: «Преподаватель». */
export const metadata = { title: 'Преподаватель' }

export default async function TeacherPage() {
    const user = await requireRole(['ADMIN', 'TEACHER'], '/teacher')

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 p-6">
            <div className="flex items-center justify-between gap-4">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Кабинет преподавателя
                </h1>
                <Link href="/dashboard" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                    На главную
                </Link>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                {user.name}
                <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                Проверка заданий появится в следующих задачах.
            </p>
            <Card>
                <CardContent>
                    <p className="text-sm text-muted-foreground">Раздел пока пуст.</p>
                </CardContent>
            </Card>
        </main>
    )
}
