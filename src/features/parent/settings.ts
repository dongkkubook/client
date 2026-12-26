export type SettingsClient = Record<'logout' | 'withdraw', (signal?: AbortSignal) => Promise<void>>
const unlinked = () => Promise.reject(new Error('설정 API가 아직 연결되지 않았습니다.'))
export const defaultSettingsClient: SettingsClient = { logout: unlinked, withdraw: unlinked }
