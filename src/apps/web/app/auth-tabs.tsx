'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@workspace/ui/components/tabs'
import { demoLoginAction } from '@/actions/auth'
import { LoginForm } from './(auth)/login/login-form'
import { RegisterForm } from './(auth)/register/register-form'

export type AuthMode = 'login' | 'register'

interface AuthTabsProps {
    /** Куда вернуть пользователя после входа. */
    next: string
    /** Вкладка, открытая по умолчанию. */
    initialMode?: AuthMode
}

/**
 * Плавно меняет высоту вокруг активной панели, чтобы смена вкладки
 * не вызывала резкого скачка макета. Работает поверх ResizeObserver;
 * без него (например, в jsdom) панель просто занимает высоту по контенту.
 *
 * Важно: высоту измеряем через `offsetHeight`, а не `getBoundingClientRect()`.
 * Карточка входит с анимацией `auth-card-in` (`transform: scale(0.98)`),
 * и `getBoundingClientRect()` возвращает визуально уменьшенную высоту.
 * `ResizeObserver` не реагирует на `transform`, поэтому заниженное значение
 * «залипало» и обрезало низ формы. `offsetHeight` игнорирует трансформации.
 *
 * Ограничиваем панель через `min-height`, а не `height`: при появлении ошибки
 * контент вырастает, и панель сразу получает нужную высоту, ничего не обрезая.
 * `overflow-hidden` не используем, чтобы не срезать кольцо фокуса у кнопки.
 */
function AnimatedTabPanels({ children }: { children: ReactNode }) {
    const innerRef = useRef<HTMLDivElement>(null)
    const [minHeight, setMinHeight] = useState<number>()

    useEffect(() => {
        const node = innerRef.current
        if (!node) return

        const measure = () => {
            const next = node.offsetHeight
            if (next > 0) setMinHeight(next)
        }

        measure()

        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return () => observer.disconnect()
    }, [])

    return (
        <div
            className="relative transition-[min-height] duration-300 ease-out motion-reduce:transition-none"
            style={minHeight ? { minHeight } : undefined}
        >
            <div ref={innerRef}>{children}</div>
        </div>
    )
}

/**
 * Единая панель авторизации: переключение «Войти» / «Зарегистрироваться»
 * без перезагрузки страницы. Формы и Server Actions переиспользуются как есть.
 */
export function AuthTabs({ next, initialMode = 'login' }: AuthTabsProps) {
    const router = useRouter()
    const [mode, setMode] = useState<AuthMode>(initialMode)
    const [demoPending, setDemoPending] = useState(false)
    const [demoError, setDemoError] = useState<string>()
    const demoPendingRef = useRef(false)

    /**
     * Вход в общий демо-аккаунт (Issue #78).
     * Синхронный ref-замок защищает от двойного клика до обновления состояния,
     * а `disabled` — от повторной отправки во время запроса.
     */
    async function handleDemoLogin() {
        if (demoPendingRef.current) return
        demoPendingRef.current = true
        setDemoPending(true)
        setDemoError(undefined)

        try {
            const result = await demoLoginAction()
            if (!result.ok) {
                setDemoError(
                    result.formError ??
                        'Не удалось войти в демо-аккаунт. Попробуйте ещё раз.'
                )
                return
            }
            router.replace(result.redirectTo ?? '/dashboard')
            router.refresh()
        } catch {
            setDemoError('Не удалось войти в демо-аккаунт. Попробуйте ещё раз.')
        } finally {
            demoPendingRef.current = false
            setDemoPending(false)
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <Tabs
                value={mode}
                onValueChange={(value) => setMode(value as AuthMode)}
                className="w-full gap-6"
            >
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger
                        value="login"
                        className="motion-reduce:transition-none"
                    >
                        Войти
                    </TabsTrigger>
                    <TabsTrigger
                        value="register"
                        className="motion-reduce:transition-none"
                    >
                        Зарегистрироваться
                    </TabsTrigger>
                </TabsList>

                <AnimatedTabPanels>
                    <TabsContent
                        value="login"
                        className="animate-auth-panel-in motion-reduce:animate-none"
                    >
                        <LoginForm next={next} />
                    </TabsContent>

                    <TabsContent
                        value="register"
                        className="animate-auth-panel-in motion-reduce:animate-none"
                    >
                        <RegisterForm />
                    </TabsContent>
                </AnimatedTabPanels>
            </Tabs>

            <div className="flex flex-col gap-3 border-t pt-4">
                <p className="text-center text-sm text-muted-foreground">
                    Или посмотрите сервис без регистрации
                </p>

                {demoError ? (
                    <Alert
                        variant="destructive"
                        className="border-destructive/30 bg-destructive/10"
                    >
                        <AlertDescription>{demoError}</AlertDescription>
                    </Alert>
                ) : null}

                <Button
                    type="button"
                    variant="outline"
                    className="w-full font-semibold"
                    disabled={demoPending}
                    aria-busy={demoPending}
                    onClick={handleDemoLogin}
                >
                    Демо
                </Button>
            </div>
        </div>
    )
}
