import Link from 'next/link'
import { requireRole, ROLE_LABELS } from '@/lib/auth'
import { Badge } from '@workspace/ui/components/badge'
import { buttonVariants } from '@workspace/ui/components/button'
import { Card, CardContent } from '@workspace/ui/components/card'

/** Заголовок вкладки: «Администрирование». */
export const metadata = { title: 'Администрирование' }

export default async function AdminPage() {
    const user = await requireRole(['ADMIN'], '/admin')

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 p-6">
            <div className="flex items-center justify-between gap-4">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Администрирование
                </h1>
                <Link href="/dashboard" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                    На главную
                </Link>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                {user.name}
                <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
            </p>
            <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold">Пользователи</h2>
                        <p className="text-sm text-muted-foreground">
                            Список пользователей и смена ролей.
                        </p>
                    </div>
                    <Link
                        href="/admin/users"
                        className={buttonVariants({ variant: 'default', size: 'sm' })}
                    >
                        Перейти
                    </Link>
                </CardContent>
            </Card>
            <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold">Учебные группы</h2>
                        <p className="text-sm text-muted-foreground">
                            Список групп для выбора студентами в профиле.
                        </p>
                    </div>
                    <Link
                        href="/admin/groups"
                        className={buttonVariants({ variant: 'default', size: 'sm' })}
                    >
                        Перейти
                    </Link>
                </CardContent>
            </Card>
            <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold">Образовательные программы</h2>
                        <p className="text-sm text-muted-foreground">
                            Загрузка каталога УрФУ и документов программ.
                        </p>
                    </div>
                    <Link
                        href="/admin/programs"
                        className={buttonVariants({ variant: 'default', size: 'sm' })}
                    >
                        Перейти
                    </Link>
                </CardContent>
            </Card>
        </main>
    )
}
