import { requireUser, ROLE_LABELS } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { LogoutButton } from '@/components/logout-button'
import { Badge } from '@workspace/ui/components/badge'
import { Card, CardContent } from '@workspace/ui/components/card'
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from '@workspace/ui/components/empty'
import { AvatarForm } from './avatar-form'
import { ChangePasswordForm } from './change-password-form'
import { ProfileNameForm } from './profile-name-form'
import { ProfileProgramForm } from './profile-program-form'

/** Заголовок вкладки: «Профиль». */
export const metadata = { title: 'Профиль' }

export default async function ProfilePage() {
    const user = await requireUser('/profile')

    const [programs, groups] = await Promise.all([
        prisma.studyProgram.findMany({
            select: { id: true, directionCode: true, programName: true },
            orderBy: [{ directionCode: 'asc' }, { programName: 'asc' }],
        }),
        prisma.group.findMany({
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        }),
    ])

    const programOptions = programs.map((program) => ({
        id: program.id,
        label: program.directionCode
            ? `(${program.directionCode}) ${program.programName}`
            : program.programName,
    }))

    const groupOptions = groups.map((group) => ({
        id: group.id,
        label: group.name,
    }))

    // Информация о студенте относится только к студентам и старостам.
    // Преподаватели и администраторы видят список учебных групп без выбора.
    const isStudent = user.role === 'STUDENT' || user.role === 'HEADMAN'

    return (
        <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">Профиль</h1>
                <p className="text-muted-foreground">Личные данные и настройки аккаунта.</p>
            </div>

            <Card>
                <CardContent>
                    <AvatarForm name={user.name} avatarUrl={user.avatarUrl} />
                </CardContent>
            </Card>

            {isStudent ? (
                <Card>
                    <CardContent>
                        <ProfileProgramForm
                            groups={groupOptions}
                            programs={programOptions}
                            currentGroupId={user.groupId}
                            currentProgramId={user.programId}
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card>
                    <CardContent className="flex flex-col gap-4">
                        <div className="flex flex-col gap-1">
                            <h2 className="text-lg font-semibold">Группы</h2>
                            <p className="text-sm text-muted-foreground">
                                Учебные группы, доступные для создания заданий.
                            </p>
                        </div>
                        {groups.length === 0 ? (
                            <Empty className="items-start border border-dashed p-4 text-left">
                                <EmptyHeader className="items-start text-left">
                                    <EmptyTitle>Группы ещё не заведены</EmptyTitle>
                                    <EmptyDescription>
                                        Учебные группы ещё не заведены администратором.
                                    </EmptyDescription>
                                </EmptyHeader>
                            </Empty>
                        ) : (
                            <ul
                                className="flex flex-col divide-y divide-border/60"
                                aria-label="Список групп"
                            >
                                {groups.map((group) => (
                                    <li key={group.id} className="py-2 font-medium">
                                        {group.name}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardContent>
                    <dl className="grid gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                            <dt className="text-sm text-muted-foreground">Имя</dt>
                            <dd className="font-medium">{user.name}</dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-sm text-muted-foreground">Email</dt>
                            <dd className="font-medium break-all">{user.email}</dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-sm text-muted-foreground">Роль</dt>
                            <dd>
                                <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                            </dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-sm text-muted-foreground">Баланс поинтов</dt>
                            <dd className="font-medium">{user.pointsBalance}</dd>
                        </div>
                    </dl>
                </CardContent>
            </Card>

            <Card>
                <CardContent>
                    <ProfileNameForm defaultName={user.name} />
                </CardContent>
            </Card>

            <Card>
                <CardContent>
                    <ChangePasswordForm />
                </CardContent>
            </Card>

            <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold">Выход</h2>
                        <p className="text-sm text-muted-foreground">
                            Завершить сессию на этом устройстве.
                        </p>
                    </div>
                    <LogoutButton />
                </CardContent>
            </Card>
        </div>
    )
}
