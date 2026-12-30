const GATE_SCREENS = ['W-18', 'W-18B', 'W-18C'] as const
const LOGIN_SCREENS = ['W-19', 'W-19B', 'W-19C', 'W-19D'] as const

export type GateScreen = (typeof GATE_SCREENS)[number]
export type LoginScreen = (typeof LOGIN_SCREENS)[number]
export type ParentScreen = GateScreen | LoginScreen

export const isLoginScreen = (screen: ParentScreen): screen is LoginScreen => screen.startsWith('W-19')

// 주소의 ?state=는 개발 중 화면 확인용이다. 배포판에서 읽으면 부모 확인을 건너뛸 수 있다.
export const resolveInitialScreen = (search: string, allowQueryState: boolean): ParentScreen => {
  const state = allowQueryState ? new URLSearchParams(search).get('state') : null
  return [...GATE_SCREENS, ...LOGIN_SCREENS].find((screen) => screen === state) ?? 'W-18'
}
