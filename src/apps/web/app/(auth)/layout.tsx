import Link from 'next/link'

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
            <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
                {children}
            </div>
        </main>
    )
}
