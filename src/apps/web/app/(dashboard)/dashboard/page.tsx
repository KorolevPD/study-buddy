import { requireUser, ROLE_LABELS } from '@/lib/auth'
import { Badge } from '@workspace/ui/components/badge'
import { Card, CardContent } from '@workspace/ui/components/card'

export default async function DashboardPage() {
    const user = await requireUser('/dashboard')

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Календарь заданий
                </h1>
                <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                    {user.name}
                    <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                </p>
            </div>
            <Card>
                <CardContent>
                    <p className="text-sm text-muted-foreground">
                        Календарь, задания и дедлайны появятся в следующих задачах.
                    </p>
                </CardContent>
            </Card>
        </div>
    )
}
