'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@workspace/ui/components/tabs'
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
    const [mode, setMode] = useState<AuthMode>(initialMode)

    return (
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
    )
}
