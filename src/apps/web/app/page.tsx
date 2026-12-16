import Image from 'next/image'
import { redirect } from 'next/navigation'
import { resolveRedirectPath } from '@workspace/lib'
import { Card, CardContent } from '@workspace/ui/components/card'
import { cn } from '@workspace/ui/lib/utils'
import { ThemeToggle } from '@/components/theme-toggle'
import { getCurrentUser } from '@/lib/auth'
import { AuthTabs, type AuthMode } from './auth-tabs'

interface HomePageProps {
    searchParams: Promise<{ next?: string; reset?: string; mode?: string }>
}

/** Пиксельные искры вокруг маскота: позиция и задержка анимации. */
const SPARKS = [
    'left-0 top-1 [animation-delay:0ms]',
    'right-1 top-0 [animation-delay:350ms]',
    '-left-3 bottom-6 [animation-delay:700ms]',
    '-right-2 bottom-2 [animation-delay:1050ms]',
    'right-1/2 -top-3 [animation-delay:1400ms]',
    '-left-2 bottom-1/2 [animation-delay:1750ms]',
]

function resolveInitialMode(mode: string | undefined): AuthMode {
    return mode === 'register' ? 'register' : 'login'
}

export default async function Page({ searchParams }: HomePageProps) {
    const params = await searchParams

    const user = await getCurrentUser()
    if (user) {
        redirect('/dashboard')
    }

    const showResetNotice = params.reset === '1'

    return (
        <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-background px-4 py-10 sm:px-6">
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_20%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_45%),radial-gradient(circle_at_80%_80%,color-mix(in_oklch,var(--primary)_12%,transparent),transparent_40%)]"
            />

            <div className="absolute right-4 top-4 z-10">
                <ThemeToggle />
            </div>

            <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
                <section className="flex animate-auth-card-in flex-col items-center text-center motion-reduce:animate-none lg:items-start lg:text-left">
                    <div className="relative">
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 -z-10 rounded-[2.5rem] bg-primary/20 blur-3xl"
                        />
                        <Image
                            src="/study-buddy-mascot.png"
                            alt="Маскот Study-Buddy"
                            width={320}
                            height={320}
                            priority
                            className="relative size-40 animate-auth-float rounded-[1.75rem] border border-primary/30 object-cover shadow-2xl ring-1 ring-primary/20 motion-reduce:animate-none sm:size-48"
                        />
                        {SPARKS.map((position) => (
                            <span
                                key={position}
                                aria-hidden="true"
                                className={cn(
                                    'absolute size-2 animate-auth-spark rounded-[2px] bg-primary motion-reduce:animate-none',
                                    position
                                )}
                            />
                        ))}
                    </div>

                    <h1 className="mt-8 font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
                        Study-Buddy
                    </h1>
                    <p className="mt-3 max-w-md text-base text-muted-foreground">
                        Календарь заданий, общий прогресс и ИИ-помощник — учитесь
                        вместе, не теряя мотивации.
                    </p>
                </section>

                <Card className="w-full animate-auth-card-in motion-reduce:animate-none [animation-delay:120ms]">
                    <CardContent className="px-6 sm:px-8">
                        {showResetNotice ? (
                            <p
                                role="status"
                                className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm text-foreground"
                            >
                                Пароль изменён. Войдите с новым паролем.
                            </p>
                        ) : null}

                        <AuthTabs
                            next={resolveRedirectPath(params.next)}
                            initialMode={resolveInitialMode(params.mode)}
                        />
                    </CardContent>
                </Card>
            </div>
        </main>
    )
}
