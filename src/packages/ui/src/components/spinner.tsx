import { cn } from 'cn'

/**
 * Индикатор загрузки. Вращается через CSS и доступен скринридеру
 * как `role="status"`.
 */
function Spinner({
    className,
    label = 'Загрузка',
    ...props
}: React.ComponentProps<'span'> & { label?: string }) {
    return (
        <span
            role="status"
            aria-label={label}
            data-slot="spinner"
            className={cn(
                'inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent',
                className
            )}
            {...props}
        />
    )
}

export { Spinner }
