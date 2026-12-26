// 진짜 마이크 대신 쓰는 가짜 말소리 크기. 권한을 묻지 않고, 듣고 있는 것처럼 보이게만 한다.
// 고른 사인 곡선은 기계처럼 보인다. 그래서 말의 짜임을 흉내 낸다: 짧은 소리마디가 이어져 낱말이 되고, 낱말 사이는 살짝, 몇 낱말 뒤에는 숨 쉬듯 길게 쉰다.

type Syllable = { at: number; ms: number; peak: number }
export type Voice = {
  /** 그때(ms)의 소리 크기 0~1. 조금 지난 때도 물을 수 있다 */
  level(t: number): number
}

/** 이만큼(ms) 지난 소리는 잊는다. 먼 막대가 늦게 따라오는 시간보다 길어야 한다 */
const KEEP = 800
const smooth = (u: number) => u * u * (3 - 2 * u)

export function createVoice(random: () => number = Math.random): Voice {
  const between = (a: number, b: number) => a + (b - a) * random()
  let said: Syllable[] = []
  /** 여기까지 지어냈다 */
  let end = 0
  let wordsLeft = 3

  const word = () => {
    const loud = between(0.75, 1)
    const count = Math.round(between(2, 4))
    for (let i = 0; i < count; i++) {
      const last = i === count - 1
      // 끝소리는 조금 길고 작다
      const ms = last ? between(420, 560) : between(300, 420)
      said.push({ at: end, ms, peak: loud * (last ? between(0.6, 0.8) : between(0.75, 1)) })
      // 다음 소리마디는 앞의 것이 다 잦아들기 전에 나온다
      end += ms * (last ? 1 : 0.62)
    }
    if (--wordsLeft > 0) end += between(20, 140)
    else {
      wordsLeft = Math.round(between(2, 4))
      end += between(380, 700)
    }
  }

  return {
    level(t) {
      while (end <= t) word()
      if (said[0] && said[0].at + said[0].ms < t - KEEP) said = said.filter((s) => s.at + s.ms >= t - KEEP)
      let still = 1
      for (const { at, ms, peak } of said) {
        const u = (t - at) / ms
        // 조금 빨리 커지고 천천히 잦아든다. 겹친 소리마디는 큰 쪽을 고르지 않고 어우러지게 더해서, 다음 소리로 넘어갈 때 꺾이지 않는다
        if (u > 0 && u < 1) still *= 1 - peak * smooth(u < 0.42 ? u / 0.42 : (1 - u) / 0.58)
      }
      return 1 - still
    },
  }
}

/** 막대 하나: 왼쪽 x, 멈춰 있을 때의 높이(Figma, 골판지 두께 포함), 색, 마이크에서 몇 번째로 가까운지 */
export type Bar = { x: number; rest: number; color: string; far: number }
/** 큰 마이크 그림(644x386)의 왼쪽 위를 기준으로 한 막대 여덟 개. 너비는 모두 30, 골판지 두께를 뺀 가운데는 모두 y 191 */
export const BARS: Bar[] = [
  { x: 0, rest: 153, color: '#3d8b40', far: 3 },
  { x: 40, rest: 109, color: '#f9ce56', far: 2 },
  { x: 80, rest: 189, color: '#f39237', far: 1 },
  { x: 120, rest: 133, color: '#e85a4f', far: 0 },
  { x: 494, rest: 133, color: '#f9ce56', far: 0 },
  { x: 534, rest: 189, color: '#3d8b40', far: 1 },
  { x: 574, rest: 109, color: '#4a9fd8', far: 2 },
  { x: 614, rest: 153, color: '#e85a4f', far: 3 },
]
/** 골판지 두께 */
export const EDGE = 5
/** 가장 낮은 막대: 30x30 둥근 점 + 골판지 두께 */
export const BAR_MIN = 30 + EDGE
/** 가장 높은 막대는 Figma 높이보다 조금 더 높다. 그래도 고리와 버튼에 닿지 않는다 */
export const barMax = ({ rest }: Bar) => Math.min(211, rest * 1.25)
/** 한 칸 멀어질 때마다 늦게 따라오는 시간(ms) */
const LAG = 45

/** 그 막대가 듣는 크기 0~1. 막대마다 다른 높낮이의 소리를 듣는 것처럼 저마다 조금씩 다르게 흔들린다 */
export function barLevel(voice: Voice, index: number, t: number): number {
  const at = t - BARS[index].far * LAG
  const sway = 0.5 + 0.25 * Math.sin(at / (170 + index * 17) + index * 1.9) + 0.25 * Math.sin(at / (290 - index * 13) + index * 4.1)
  const heard = voice.level(at) * (0.55 + 0.45 * sway)
  // 따라가는 동안 봉우리가 낮아지므로 미리 키워 둔다. 0 과 1 은 그대로라 끝에서 꺾이지 않는다
  return heard * (1.7 - 0.7 * heard)
}

/** 크기 0~1 → 막대 높이(골판지 두께 포함) */
export const barHeight = (bar: Bar, level: number) => BAR_MIN + (barMax(bar) - BAR_MIN) * Math.min(1, Math.max(0, level))
/** 그 높이가 되는 크기 */
export const levelAt = (bar: Bar, height: number) => (height - BAR_MIN) / (barMax(bar) - BAR_MIN)

/** 목표를 따라가는 값: 지금 크기와 빠르기(1ms 에 바뀌는 만큼) */
export type Spring = { at: number; v: number }
/** 오를 때는 조금 빠르게, 내릴 때는 조금 느리게(ms). 85 보다 작으면 한 프레임에 최대 높이의 8% 를 넘게 뛸 수 있다 */
const RISE = 85
const FALL = 125

/**
 * 목표를 향해 부드럽게 따라간다 (튕기지 않는 임계 감쇠 스프링).
 * 빠르기를 기억하므로 목표가 갑자기 바뀌어도 천천히 움직이기 시작해 천천히 멈춘다(ease in out). 프레임 간격(dt)이 달라도 같은 길을 간다.
 */
export function follow(s: Spring, to: number, dt: number) {
  const w = 1 / (to > s.at ? RISE : FALL)
  const off = s.at - to
  const pull = s.v + w * off
  const fade = Math.exp(-w * dt)
  s.at = to + (off + pull * dt) * fade
  s.v = (s.v - w * pull * dt) * fade
}
