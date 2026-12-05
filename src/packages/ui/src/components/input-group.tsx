'use client'

import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'

import { Input } from '@workspace/ui/components/input'
import { Textarea } from '@workspace/ui/components/textarea'
import { Button } from '@workspace/ui/components/button'

function InputGroup({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot="input-group"
            role="group"
            className={cn(
                'group/input-group relative flex min-h-10 w-full min-w-0 items-end rounded-2xl border border-input bg-input/30 transition-colors outline-none has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-[3px] has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-[3px] has-[[data-slot][aria-invalid=true]]:ring-destructive/20 dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40',
                className
            )}
            {...props}
        />
    )
}

const inputGroupAddonVariants = cva(
    'flex h-auto items-center justify-center gap-2 py-2 text-sm font-medium text-muted-foreground select-none group-data-[disabled=true]/input-group:opacity-50 [&>svg:not([class*=size-])]:size-4',
    {
        variants: {
            align: {
                'inline-start': 'order-first pl-2',
                'inline-end': 'order-last pr-2',
                'block-start': 'order-first w-full justify-start px-3 pt-3',
                'block-end': 'order-last w-full justify-start px-3 pb-2',
            },
        },
        defaultVariants: {
            align: 'inline-start',
        },
    }
)

function InputGroupAddon({
    className,
    align = 'inline-start',
    ...props
}: React.ComponentProps<'div'> & VariantProps<typeof inputGroupAddonVariants>) {
    return (
        <div
            role="group"
            data-slot="input-group-addon"
            data-align={align}
            className={cn(inputGroupAddonVariants({ align }), className)}
            {...props}
        />
    )
}

function InputGroupInput({ className, ...props }: React.ComponentProps<'input'>) {
    return (
        <Input
            data-slot="input-group-control"
            className={cn(
                'flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent',
                className
            )}
            {...props}
        />
    )
}

function InputGroupTextarea({ className, ...props }: React.ComponentProps<'textarea'>) {
    return (
        <Textarea
            data-slot="input-group-control"
            className={cn(
                'flex-1 resize-none rounded-none border-0 bg-transparent py-2 shadow-none focus-visible:ring-0 dark:bg-transparent',
                className
            )}
            {...props}
        />
    )
}

function InputGroupButton({
    className,
    ...props
}: React.ComponentProps<typeof Button>) {
    return <Button data-slot="input-group-button" className={cn('shrink-0', className)} {...props} />
}

export {
    InputGroup,
    InputGroupAddon,
    InputGroupInput,
    InputGroupTextarea,
    InputGroupButton,
}
