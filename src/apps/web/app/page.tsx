import Image from 'next/image'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { resolveRedirectPath } from '@workspace/lib'
import { Card, CardContent } from '@workspace/ui/components/card'
import { cn } from '@workspace/ui/lib/utils'
import { ThemeToggle } from '@/components/theme-toggle'
import {
    WINDOW_SURFACE_CLASS,
    WindowGlow,
} from '@/components/common/window-glow'
import { getCurrentUser } from '@/lib/auth'
import { AuthTabs, type AuthMode } from './auth-tabs'

interface HomePageProps {
    searchParams: Promise<{ next?: string; reset?: string; mode?: string }>
}

/**
 * Заголовок вкладки главной страницы (Issue #98).
 *
 * `/` — ровно «Study-Buddy» (без суффикса). Алиасы `/login` и `/register`
 * перенаправляют сюда с `mode=login` / `mode=register`, чтобы вкладка
 * показывала «Вход | Study-Buddy» и «Регистрация | Study-Buddy».
 *
 * Страница находится в одном сегменте с корневым layout, поэтому
 * `title.template` к ней не применяется — полный заголовок задаём здесь.
 */
export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
    const params = await searchParams
    if (params.mode === 'register') return { title: 'Регистрация | Study-Buddy' }
    if (params.mode === 'login') return { title: 'Вход | Study-Buddy' }
    return { title: 'Study-Buddy' }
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

/** Пиксельные квадраты фона: позиция у краёв, размер и заливка/контур из --primary. */
const BACKGROUND_PIXELS = [
    'left-[3%] top-[12%] size-3 bg-primary/25',
    'left-[9%] top-[38%] size-2 border border-primary/40',
    'left-[3%] bottom-[14%] size-5 bg-primary/15',
    'left-[14%] bottom-[6%] size-2 bg-primary/30',
    'right-[4%] top-[10%] size-4 border border-primary/35',
    'right-[11%] top-[32%] size-2 bg-primary/25',
    'right-[4%] bottom-[17%] size-6 bg-primary/15',
    'right-[15%] bottom-[5%] size-3 border border-primary/40',
    'left-[22%] top-[6%] size-2 bg-primary/20',
    'right-[24%] top-[8%] size-2 border border-primary/30',
    'left-[26%] bottom-[4%] size-3 border border-primary/30',
    'right-[28%] bottom-[7%] size-2 bg-primary/25',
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
                data-testid="auth-background"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
            >
                {/* Мягкое лаймовое свечение по углам и нижнему краю; центр остаётся спокойным. */}
                <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_oklch,var(--primary)_16%,transparent),transparent_45%),radial-gradient(ellipse_at_top_right,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_42%),radial-gradient(ellipse_at_bottom,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_55%)]"
                />
                {BACKGROUND_PIXELS.map((className) => (
                    <span
                        key={className}
                        aria-hidden="true"
                        className={cn('pointer-events-none absolute', className)}
                    />
                ))}
            </div>

            <div className="absolute right-4 top-4 z-10">
                <ThemeToggle />
            </div>

            <div className="relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-stretch lg:gap-16">
                <section className="flex animate-auth-card-in flex-col items-center text-center motion-reduce:animate-none lg:h-full lg:items-start lg:justify-start lg:gap-0 lg:text-left">
                    <div className="relative shrink-0">
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 -z-10 rounded-[2.5rem] bg-primary/20 blur-3xl"
                        />
                        {SPARKS.map((position) => (
                            <span
                                key={position}
                                aria-hidden="true"
                                className={cn(
                                    'pointer-events-none absolute size-2 animate-auth-spark rounded-[2px] bg-primary motion-reduce:animate-none',
                                    position
                                )}
                            />
                        ))}
                        <Image
                            src="/study-buddy-mascot.png"
                            alt="Маскот Study-Buddy"
                            width={1381}
                            height={1139}
                            priority
                            className="relative h-auto w-48 animate-auth-float object-contain motion-reduce:animate-none sm:w-56 lg:w-[28rem]"
                        />
                    </div>

                    <h1 className="mt-8 w-full max-w-[20rem] shrink-0 sm:max-w-[23rem] lg:-my-8 lg:max-w-md">
                        <Image
                            src="/study-buddy-logo-2.png"
                            alt="Study-Buddy"
                            width={2172}
                            height={724}
                            priority
                            className="h-auto w-full object-contain"
                        />
                    </h1>
                    <p className="mt-3 w-full max-w-md text-base text-muted-foreground lg:mt-0">
                        Календарь заданий, общий прогресс и ИИ-помощник — учитесь
                        вместе, не теряя мотивации.
                    </p>
                </section>

                <div className="relative w-full">
                    <WindowGlow className="animate-auth-card-in motion-reduce:animate-none [animation-delay:120ms]" />
                    <Card
                        className={cn(
                            'w-full animate-auth-card-in motion-reduce:animate-none [animation-delay:120ms]',
                            WINDOW_SURFACE_CLASS
                        )}
                    >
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
            </div>
        </main>
    )
}
