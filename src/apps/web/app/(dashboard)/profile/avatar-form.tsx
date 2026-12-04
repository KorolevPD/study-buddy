'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { validateAvatarFile } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { deleteAvatarAction, uploadAvatarAction } from '@/actions/profile'
import { UserAvatar } from '@/components/user-avatar'

interface AvatarFormProps {
    name: string
    avatarUrl: string | null
}

const NO_FILE_ERROR = 'Выберите файл изображения'
const UPLOAD_ERROR = 'Не удалось загрузить аватар'
const DELETE_ERROR = 'Не удалось удалить фото'

/** Загрузка, замена и удаление аватара в профиле. */
export function AvatarForm({ name, avatarUrl }: AvatarFormProps) {
    const router = useRouter()
    const formRef = useRef<HTMLFormElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [error, setError] = useState<string>()
    const [message, setMessage] = useState<string>()
    const [isPending, startTransition] = useTransition()

    function resetFeedback() {
        setError(undefined)
        setMessage(undefined)
    }

    function handleUpload(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        resetFeedback()

        if (!file) {
            setError(NO_FILE_ERROR)
            return
        }

        // Валидация на клиенте: при ошибке запрос в Storage не отправляется.
        const validation = validateAvatarFile(file)
        if (!validation.ok) {
            setError(validation.message)
            formRef.current?.reset()
            setFile(null)
            return
        }

        const formData = new FormData()
        formData.append('avatar', file)

        startTransition(async () => {
            const result = await uploadAvatarAction(formData)
            if (!result.ok) {
                setError(result.fieldErrors?.avatar ?? result.formError ?? UPLOAD_ERROR)
                return
            }

            setMessage(result.message ?? 'Аватар обновлён')
            formRef.current?.reset()
            setFile(null)
            router.refresh()
        })
    }

    function handleDelete() {
        resetFeedback()
        startTransition(async () => {
            const result = await deleteAvatarAction()
            if (!result.ok) {
                setError(result.formError ?? DELETE_ERROR)
                return
            }

            setMessage(result.message ?? 'Фото удалено')
            formRef.current?.reset()
            setFile(null)
            router.refresh()
        })
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">Фото профиля</h2>
                <p className="text-sm text-muted-foreground">
                    JPG, PNG или WebP, размером не больше 2 МБ.
                </p>
            </div>

            {error ? (
                <p className="text-sm text-destructive" role="alert">
                    {error}
                </p>
            ) : null}
            {message ? (
                <p className="text-sm text-foreground" role="status">
                    {message}
                </p>
            ) : null}

            <form ref={formRef} className="flex flex-col gap-4" onSubmit={handleUpload} noValidate>
                <div className="flex items-center gap-4">
                    <UserAvatar name={name} avatarUrl={avatarUrl} size={64} />
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="avatar-file">Загрузить фото</Label>
                        <Input
                            id="avatar-file"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={isPending}
                            onChange={(event) => {
                                setFile(event.target.files?.[0] ?? null)
                                resetFeedback()
                            }}
                        />
                    </div>
                </div>

                <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={isPending}>
                        Сохранить
                    </Button>
                    {avatarUrl ? (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleDelete}
                            disabled={isPending}
                        >
                            Удалить фото
                        </Button>
                    ) : null}
                </div>
            </form>
        </div>
    )
}
