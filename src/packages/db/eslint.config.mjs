import { config } from '@workspace/eslint-config/base'

/** @type {import('eslint').Linter.Config[]} */
export default [
    ...config,
    { ignores: ['dist/**'] },
    {
        // Seed-скрипт запускается напрямую в Node, а не через TypeScript.
        files: ['**/*.mjs'],
        languageOptions: {
            globals: {
                process: 'readonly',
                console: 'readonly',
            },
        },
    },
]
