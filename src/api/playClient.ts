// 종이 인형극(PoC)의 서버: 줄거리 없이 장면을 하나씩 써 주고, 말한 것을 글로 바꿔 준다. 운영 서버가 아니라 따로 띄우는 시험 서버다(ai 레포의 poc/paper_play, 주소는 vite.config.ts의 /play-api).
const BASE = '/play-api'

export type PlayLine = { text: string; who: string; move: string; talk: boolean }
export type PlayAsk = { kind: 'none' | 'say' | 'draw'; text: string; thing: string }
export type PlayScene = { no: number; name: string; /** 이번 장면에 새로 튀어나온 것 */ new?: string; stage: string; lines: PlayLine[]; ask: PlayAsk; end: boolean; title: string; ms: number; plan?: string }
/** 지나온 장면과 아이의 답 */
export type PlayPast = { no: number; stage: string; lines: PlayLine[]; kind: PlayAsk['kind']; ask: string; thing: string; answer: string }
export type PlayTurn = { session: string; hero: string; answer: string; cast: string[]; stage: string; past: PlayPast[] }

/** 다음 장면. 아이의 답을 이야기에 쓸 수 없으면 null */
export async function nextScene(turn: PlayTurn, signal?: AbortSignal): Promise<PlayScene | null> {
  const response = await fetch(`${BASE}/scene`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(turn), signal })
  if (!response.ok) throw new Error(`장면을 받지 못함 (${response.status})`)
  const scene = await response.json()
  return scene.blocked ? null : scene
}

/** 이야기에 튀어나온 것을 앱의 그림체로 그려 준다. 바탕이 투명한 PNG다 */
export async function paintPlay(word: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(`${BASE}/paint`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ word }), signal })
  if (!response.ok) throw new Error(`그리지 못함 (${response.status})`)
  return (await fetch(`data:image/png;base64,${(await response.json()).png}`)).blob()
}

/** 녹음에서 아이의 말을 알아듣는다. name이면 이름만 뽑는다. 못 알아들으면 null */
export async function hearPlay(audio: Blob, signal?: AbortSignal, name = false): Promise<string | null> {
  const form = new FormData()
  form.append('audio', audio, 'speech')
  const response = await fetch(`${BASE}/hear?name=${name}`, { method: 'POST', body: form, signal })
  if (!response.ok) throw new Error(`말을 알아듣지 못함 (${response.status})`)
  return (await response.json()).text?.replace(/[.。]+$/, '').slice(0, 40) || null
}
