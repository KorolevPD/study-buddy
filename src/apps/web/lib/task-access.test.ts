import { describe, expect, it } from 'vitest'
import {
    canChooseTaskGroup,
    canCloseTaskWithPoints,
    canCreateGroupTask,
    canEditTask,
    canManageTaskPoints,
    canViewTask,
    taskVisibilityWhere,
    type TaskViewer,
} from '@workspace/lib'

const STUDENT: TaskViewer = { id: 's1', role: 'STUDENT', groupId: 'g1' }
const OTHER_STUDENT: TaskViewer = { id: 's2', role: 'STUDENT', groupId: 'g2' }
const TEACHER: TaskViewer = { id: 't1', role: 'TEACHER', groupId: null }
const ADMIN: TaskViewer = { id: 'a1', role: 'ADMIN', groupId: null }
const HEADMAN: TaskViewer = { id: 'h1', role: 'HEADMAN', groupId: 'g1' }

const PERSONAL = { userId: 's1', groupId: null }
const GROUP_TASK = { userId: 't1', groupId: 'g1' }

describe('Доступ к заданиям (Issue #59)', () => {
    it('должен показывать личную задачу только автору', () => {
        // Дано/Когда/Тогда: владелец видит, любой другой — нет
        expect(canViewTask(STUDENT, PERSONAL)).toBe(true)
        expect(canViewTask(STUDENT, { userId: 's2', groupId: null })).toBe(false)
    })

    it('должен показывать групповое задание участникам группы', () => {
        // Дано: задание группы g1
        // Когда/Тогда: автор, студент g1 и староста g1 видят его,
        // студент другой группы — нет
        expect(canViewTask(TEACHER, GROUP_TASK)).toBe(true)
        expect(canViewTask(STUDENT, GROUP_TASK)).toBe(true)
        expect(canViewTask(HEADMAN, GROUP_TASK)).toBe(true)
        expect(canViewTask(OTHER_STUDENT, GROUP_TASK)).toBe(false)
    })

    it('должен запрещать студенту и старосте менять чужое групповое задание', () => {
        // Дано: групповое задание создал преподаватель
        // Когда/Тогда: студент и староста видят его только на чтение
        expect(canEditTask(STUDENT, GROUP_TASK)).toBe(false)
        expect(canEditTask(HEADMAN, GROUP_TASK)).toBe(false)
    })

    it('должен разрешать автору и TEACHER/ADMIN менять групповое задание', () => {
        // Дано: групповое задание
        // Когда/Тогда: автор и управляющие роли могут его менять
        expect(canEditTask(TEACHER, GROUP_TASK)).toBe(true)
        expect(canEditTask(ADMIN, GROUP_TASK)).toBe(true)
        expect(canEditTask({ ...STUDENT, id: 't1' }, GROUP_TASK)).toBe(true)
    })

    it('должен разрешать менять личную задачу только владельцу', () => {
        // Дано: личная задача студента s1
        // Когда/Тогда: владелец может, TEACHER и другой студент — нет
        expect(canEditTask(STUDENT, PERSONAL)).toBe(true)
        expect(canEditTask(TEACHER, PERSONAL)).toBe(false)
        expect(canEditTask({ id: 's2', role: 'STUDENT', groupId: 'g1' }, PERSONAL)).toBe(
            false
        )
    })

    it('должен выдавать переключатель «Для всей группы» только TEACHER/HEADMAN/ADMIN', () => {
        // Дано: роли пользователей
        // Когда/Тогда: студенту переключатель недоступен
        expect(canCreateGroupTask('TEACHER')).toBe(true)
        expect(canCreateGroupTask('HEADMAN')).toBe(true)
        expect(canCreateGroupTask('ADMIN')).toBe(true)
        expect(canCreateGroupTask('STUDENT')).toBe(false)
    })

    it('должен строить условие видимости: свои и групповые задания', () => {
        // Дано: студент с группой и студент без группы
        // Когда/Тогда: без группы — только свои, с группой — свои плюс групповые
        expect(taskVisibilityWhere({ id: 's1', role: 'STUDENT', groupId: null })).toEqual({
            userId: 's1',
        })
        expect(taskVisibilityWhere(STUDENT)).toEqual({
            OR: [{ userId: 's1' }, { groupId: 'g1' }],
        })
    })
})


describe('Поинты и закрытие задания (Issue #81)', () => {
    it('должен разрешать выбирать любую группу и назначать поинты только TEACHER/ADMIN', () => {
        expect(canChooseTaskGroup('TEACHER')).toBe(true)
        expect(canChooseTaskGroup('ADMIN')).toBe(true)
        expect(canChooseTaskGroup('HEADMAN')).toBe(false)
        expect(canChooseTaskGroup('STUDENT')).toBe(false)
        expect(canManageTaskPoints('TEACHER')).toBe(true)
        expect(canManageTaskPoints('STUDENT')).toBe(false)
    })

    it('должен разрешать закрытие с поинтами только TEACHER/ADMIN для открытого группового задания с поинтами', () => {
        const groupTask = { userId: 't1', groupId: 'g1', points: 100, status: 'OPEN' as const }
        expect(canCloseTaskWithPoints(TEACHER, groupTask)).toBe(true)
        expect(canCloseTaskWithPoints(ADMIN, groupTask)).toBe(true)
        expect(canCloseTaskWithPoints(STUDENT, groupTask)).toBe(false)
        expect(canCloseTaskWithPoints(HEADMAN, groupTask)).toBe(false)
        expect(canCloseTaskWithPoints(TEACHER, { ...groupTask, groupId: null })).toBe(false)
        expect(canCloseTaskWithPoints(TEACHER, { ...groupTask, points: null })).toBe(false)
        expect(canCloseTaskWithPoints(TEACHER, { ...groupTask, points: 0 })).toBe(false)
        expect(canCloseTaskWithPoints(TEACHER, { ...groupTask, status: 'CLOSED' })).toBe(false)
    })
})
