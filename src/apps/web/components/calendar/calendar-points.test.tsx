import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

import { CalendarGrid } from './calendar-grid'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная',
    description: null,
    startDate: '2026-12-18',
    endDate: '2026-12-18',
    groupId: 'g1',
    points: 250,
    status: 'OPEN',
}

describe('Календарь группы: отображение поинтов (Issue #81)', () => {
    it('должен показывать поинты задания в сетке календаря', () => {
        // Дано/Когда: в календаре есть групповое задание с поинтами
        render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-18"
                tasks={[TASK]}
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: поинты видны на карточке задания
        expect(screen.getByTestId('calendar-task-points')).toHaveTextContent('250')
    })
})
