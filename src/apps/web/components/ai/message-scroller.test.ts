import { describe, expect, it } from 'vitest'

import { isNearBottom } from '@workspace/ui/components/message-scroller'

describe('Автопрокрутка ленты сообщений', () => {
    it('должен считать пользователя у нижней границы в пределах порога', () => {
        expect(
            isNearBottom({ scrollHeight: 1000, scrollTop: 600, clientHeight: 380 })
        ).toBe(true)
    })

    it('должен отключать автопрокрутку, если пользователь отлистал выше', () => {
        expect(
            isNearBottom({ scrollHeight: 1000, scrollTop: 200, clientHeight: 400 })
        ).toBe(false)
    })
})
