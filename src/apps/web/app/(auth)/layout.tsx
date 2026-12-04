import Link from 'next/link'
import { Card, CardContent } from '@workspace/ui/components/card'

export default function AuthLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
            <Link
                href="/"
                className="font-heading text-2xl font-semibold tracking-tight"
            >
                Study-Buddy
            </Link>
            <Card className="w-full max-w-md">
                <CardContent>{children}</CardContent>
            </Card>
        </main>
    )
}
