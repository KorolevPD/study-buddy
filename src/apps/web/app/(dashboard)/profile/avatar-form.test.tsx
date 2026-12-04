/* eslint-disable @next/next/no-img-element */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AVATAR_MAX_SIZE_BYTES, AVATAR_SIZE_ERROR, AVATAR_TYPE_ERROR } from '@workspace/lib'

const { routerMock, uploadMock, deleteMock } = vi.hoisted(() => ({
    routerMock: { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() },
    uploadMock: vi.fn(),
    deleteMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))
vi.mock('@/actions/profile', () => ({
    uploadAvatarAction: uploadMock,
    deleteAvatarAction: deleteMock,
}))

import { AvatarForm } from './avatar-form'

function makeFile(type: string, name: string, size = 1024): File {
    const file = new File([new Uint8Array(1)], name, { type })
    Object.defineProperty(file, 'size', { value: size })
    return file
}

function selectFile(input: HTMLElement, file: File): void {
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    fireEvent.change(input)
}

function submitForm(): void {
    const form = screen.getByRole('button', { name: 'Сохранить' }).closest('form')
    fireEvent.submit(form as HTMLFormElement)
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Форма аватара', () => {
    it('не должен отправлять запрос в Storage для файла неподдерживаемого формата', async () => {
        // Дано: пользователь выбрал PDF
        render(<AvatarForm name="Анна" avatarUrl={null} />)
        selectFile(screen.getByLabelText('Загрузить фото'), makeFile('application/pdf', 'doc.pdf'))

        // Когда: он нажимает «Сохранить»
        submitForm()

        // Тогда: показана понятная ошибка, запрос на сервер не отправлен
        expect(await screen.findByRole('alert')).toHaveTextContent(AVATAR_TYPE_ERROR)
        expect(uploadMock).not.toHaveBeenCalled()
    })

    it('не должен отправлять запрос в Storage для файла больше 2 МБ', async () => {
        // Дано: пользователь выбрал PNG больше 2 МБ
        render(<AvatarForm name="Анна" avatarUrl={null} />)
        selectFile(
            screen.getByLabelText('Загрузить фото'),
            makeFile('image/png', 'big.png', AVATAR_MAX_SIZE_BYTES + 1)
        )

        // Когда: он нажимает «Сохранить»
        submitForm()

        // Тогда: показана ошибка размера, запрос на сервер не отправлен
        expect(await screen.findByRole('alert')).toHaveTextContent(AVATAR_SIZE_ERROR)
        expect(uploadMock).not.toHaveBeenCalled()
    })

    it('должен отправлять валидный файл в Server Action', async () => {
        // Дано: пользователь выбрал корректный PNG
        uploadMock.mockResolvedValue({ ok: true, message: 'Аватар обновлён' })
        render(<AvatarForm name="Анна" avatarUrl={null} />)
        const file = makeFile('image/png', 'avatar.png')
        selectFile(screen.getByLabelText('Загрузить фото'), file)

        // Когда: он нажимает «Сохранить»
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: файл передан в Server Action и страница обновлена
        await waitFor(() => expect(uploadMock).toHaveBeenCalledTimes(1))
        const formData = uploadMock.mock.calls[0]?.[0] as FormData
        expect(formData.get('avatar')).toBe(file)
        expect(routerMock.refresh).toHaveBeenCalled()
    })

    it('должен вызывать удаление фото, когда аватар есть', async () => {
        // Дано: у пользователя есть аватар
        deleteMock.mockResolvedValue({ ok: true, message: 'Фото удалено' })
        render(<AvatarForm name="Анна" avatarUrl="https://cdn.supabase.co/a.png" />)

        // Когда: он нажимает «Удалить фото»
        fireEvent.click(screen.getByRole('button', { name: 'Удалить фото' }))

        // Тогда: вызвано удаление и обновлена страница
        await waitFor(() => expect(deleteMock).toHaveBeenCalledTimes(1))
        expect(routerMock.refresh).toHaveBeenCalled()
    })
})
