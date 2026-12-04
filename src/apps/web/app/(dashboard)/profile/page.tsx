import { requireUser, ROLE_LABELS } from '@/lib/auth'
import { LogoutButton } from '@/components/logout-button'
import { AvatarForm } from './avatar-form'
import { ChangePasswordForm } from './change-password-form'
import { ProfileNameForm } from './profile-name-form'

export default async function ProfilePage() {
    const user = await requireUser('/profile')

    return (
        <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">Профиль</h1>
                <p className="text-muted-foreground">Личные данные и настройки аккаунта.</p>
            </div>

            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
                <AvatarForm name={user.name} avatarUrl={user.avatarUrl} />
            </section>

            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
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
                        <dd className="font-medium">{ROLE_LABELS[user.role]}</dd>
                    </div>
                    <div className="flex flex-col gap-1">
                        <dt className="text-sm text-muted-foreground">Группа</dt>
                        <dd className="font-medium">{user.groupId ?? 'Не назначена'}</dd>
                    </div>
                    <div className="flex flex-col gap-1">
                        <dt className="text-sm text-muted-foreground">Баланс поинтов</dt>
                        <dd className="font-medium">{user.pointsBalance}</dd>
                    </div>
                </dl>
            </section>

            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
                <ProfileNameForm defaultName={user.name} />
            </section>

            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
                <ChangePasswordForm />
            </section>

            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-6 text-card-foreground">
                <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold">Выход</h2>
                    <p className="text-sm text-muted-foreground">
                        Завершить сессию на этом устройстве.
                    </p>
                </div>
                <LogoutButton />
            </section>
        </div>
    )
}
