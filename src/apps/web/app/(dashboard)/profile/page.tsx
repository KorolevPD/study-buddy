import { requireUser, ROLE_LABELS } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { LogoutButton } from '@/components/logout-button'
import { Badge } from '@workspace/ui/components/badge'
import { Card, CardContent } from '@workspace/ui/components/card'
import { AvatarForm } from './avatar-form'
import { ChangePasswordForm } from './change-password-form'
import { ProfileNameForm } from './profile-name-form'
import { ProfileProgramForm } from './profile-program-form'

export default async function ProfilePage() {
    const user = await requireUser('/profile')

    const programs = await prisma.studyProgram.findMany({
        select: { id: true, directionCode: true, programName: true },
        orderBy: [{ directionCode: 'asc' }, { programName: 'asc' }],
    })

    const programOptions = programs.map((program) => ({
        id: program.id,
        label: program.directionCode
            ? `(${program.directionCode}) ${program.programName}`
            : program.programName,
    }))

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

            <Card>
                <CardContent>
                    <ProfileProgramForm
                        programs={programOptions}
                        currentProgramId={user.programId}
                    />
                </CardContent>
            </Card>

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
                            <dt className="text-sm text-muted-foreground">Группа</dt>
                            <dd className="font-medium">{user.groupId ?? 'Не назначена'}</dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-sm text-muted-foreground">Специальность</dt>
                            <dd className="font-medium">
                                {programOptions.find((option) => option.id === user.programId)
                                    ?.label ?? 'Не выбрана'}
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
