import { requireUser } from '@/lib/auth'
import { listChatTasksForUser } from '@/lib/ai/chat-service'
import { AppShell } from '@/components/navigation/app-shell'
import type { ChatNavItem } from '@/components/navigation/sidebar-nav'

/**
 * Layout защищённых разделов.
 *
 * Читает пользователя и список его «чатов» (задачи с историей ИИ-диалога) и
 * передаёт их в клиентскую оболочку `AppShell`, которая отвечает за боковую
 * панель навигации (на десктопе — с логотипом, темой, профилем и выходом),
 * мобильную шапку и шторку. Ошибка чтения чатов не должна ломать страницу —
 * в этом случае панель покажет пустой список.
 */
export default async function DashboardLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const user = await requireUser()

    let chats: ChatNavItem[] = []
    try {
        chats = await listChatTasksForUser(user.id)
    } catch {
        chats = []
    }

    return (
        <AppShell
            user={{ name: user.name, email: user.email, avatarUrl: user.avatarUrl }}
            chats={chats}
        >
            {children}
        </AppShell>
    )
}
