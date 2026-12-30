/// <reference types="vite/client" />
import { expect, test } from 'vitest'

const code = import.meta.glob<string>('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })

test('no lookbehind in the code, because one stops the whole app in Safari before 16.4', () => {
  expect(Object.keys(code).length).toBeGreaterThan(50)
  expect(Object.keys(code).filter((file) => /\(\?<[!=]/.test(code[file]))).toEqual([])
})
