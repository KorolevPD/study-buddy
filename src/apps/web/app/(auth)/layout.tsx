import Link from 'next/link'
import { Card, CardContent } from '@workspace/ui/components/card'
import { ThemeToggle } from '@/components/theme-toggle'

export default function AuthLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <main className="relative flex min-h-svh flex-col items-center justify-center gap-6 p-6">
            <div className="absolute right-4 top-4">
                <ThemeToggle />
            </div>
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
