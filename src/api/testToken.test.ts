import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

const load = async (mode: string) => {
  vi.stubEnv('MODE', mode)
  vi.stubEnv('VITE_TEST_TOKEN', 'token')
  return (await import('./testToken')).testToken
}

it('개발할 때만 토큰을 읽음', async () => {
  expect(await load('development')).toBe('token')
})

it('배포용에서는 토큰이 없음', async () => {
  expect(await load('production')).toBeUndefined()
})
