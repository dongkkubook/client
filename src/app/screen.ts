import { screenData } from './screenData'
import { HOME } from '../features/home'

/** 처음 여는 화면. /<화면 코드>는 개발 중 화면 확인용이다. 배포판에서 읽으면 앞 화면을 건너뛸 수 있다. */
export const resolveScreen = (name: string | undefined, allowAddress: boolean): string => {
  const { screens, flow } = screenData
  if (!name || !allowAddress) return flow.start
  if (screens[name]) return name
  // SCR-01은 펼쳐지는 세 화면도 함께 쓰는 코드라 다 펼쳐진 홈으로 연다
  if (screens[HOME].code === name) return HOME
  return Object.keys(screens).find((id) => screens[id].code === name) ?? flow.start
}
