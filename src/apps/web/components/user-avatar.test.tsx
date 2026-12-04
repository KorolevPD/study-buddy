/* eslint-disable @next/next/no-img-element */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { UserAvatar } from './user-avatar'

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

describe('Аватар пользователя', () => {
    it('должен показывать зелёный круглый плейсхолдер с первой буквой имени', () => {
        // Дано/Когда: у пользователя нет загруженного аватара
        render(<UserAvatar name="Анна" avatarUrl={null} />)

        // Тогда: показан круглый плейсхолдер в фирменном цвете с буквой «А»
        const placeholder = screen.getByText('А')
        expect(placeholder).toHaveClass('bg-primary')
        expect(placeholder).toHaveClass('rounded-full')
    })

    it('должен подставлять знак вопроса для пустого имени', () => {
        // Дано/Когда: имя состоит из пробелов
        render(<UserAvatar name="   " avatarUrl={null} />)

        // Тогда: показан безопасный плейсхолдер
        expect(screen.getByText('?')).toBeInTheDocument()
    })

    it('должен показывать загруженное изображение с alt', () => {
        // Дано/Когда: у пользователя есть аватар
        render(<UserAvatar name="Анна" avatarUrl="https://cdn.supabase.co/a.png" />)

        // Тогда: отображается изображение с доступным alt
        expect(screen.getByAltText('Аватар Анна')).toHaveAttribute(
            'src',
            'https://cdn.supabase.co/a.png'
        )
    })
})
