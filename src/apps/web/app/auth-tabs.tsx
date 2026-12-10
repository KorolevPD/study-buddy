'use client'

import { useState } from 'react'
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

            <TabsContent value="login" className="animate-auth-panel-in motion-reduce:animate-none">
                <LoginForm next={next} />
            </TabsContent>

            <TabsContent value="register" className="animate-auth-panel-in motion-reduce:animate-none">
                <RegisterForm />
            </TabsContent>
        </Tabs>
    )
}
