import { childPath, uuid } from './profileClient'
import { ApiError, apiRequest } from './request'
import type { components } from './schema'

type Schemas = components['schemas']
export type Scene = Pick<Schemas['Scene'], 'id' | 'scene_no' | 'status' | 'question' | 'lines' | 'background'> & {
  actors?: Schemas['Scene']['actors']
  narration?: (Schemas['Narration'] & { line_urls?: (string | null)[] }) | null
}
export type Story = Pick<Schemas['Story'], 'id' | 'status' | 'outline' | 'current_scene'>
export type ClassicKey = Schemas['ClassicKey']
/** 그림(PNG)이나 낱말 중 하나 */
export type Answer = { drawing: Blob; keyword?: string } | { keyword: string }

export interface StoryClient {
  /** id는 앱이 만든 UUID. 같은 id로 다시 보내면 이미 만든 동화가 온다 */
  start(childId: string, id: string, classic: ClassicKey, signal: AbortSignal): Promise<Story>
  scene(id: string, signal: AbortSignal): Promise<Scene>
  /** retry면 같은 질문에 다시 답해야 한다 */
  answer(sceneId: string, answer: Answer, signal: AbortSignal): Promise<Schemas['CheckResult']>
  /** 같은 장면에서 두 번 보내도 한 장만 넘어간다 */
  next(storyId: string, fromSceneNo: number, signal: AbortSignal): Promise<Story>
}

const isId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value)
const segment = (id: string) => {
  if (!isId(id)) throw new ApiError('INVALID_REQUEST')
  return id
}

function toStory(value: unknown): Story {
  const story = value as Story | null
  if (!isId(story?.id) || !Array.isArray(story.outline)) throw new ApiError('INVALID_RESPONSE')
  if (story.status !== 'completed' && !isId(story.current_scene?.id)) throw new ApiError('INVALID_RESPONSE')
  return story
}

function toScene(value: unknown): Scene {
  const scene = value as Scene | null
  if (!isId(scene?.id) || !Number.isInteger(scene.scene_no) || !Array.isArray(scene.lines) ||
      !['waiting_input', 'generating', 'ready'].includes(scene.status) ||
      (scene.status === 'waiting_input' && !scene.question?.text)) throw new ApiError('INVALID_RESPONSE')
  return scene
}

export const storyClient: StoryClient = {
  async start(childId, id, classic, signal) {
    const body = { id: segment(id), kind: 'classic', classic_key: classic, with_mascot: false } satisfies Schemas['StoryCreate']
    return toStory(await apiRequest(`${childPath(childId)}/stories`, { method: 'POST', body, signal }))
  },
  async scene(id, signal) {
    return toScene(await apiRequest(`/v1/scenes/${segment(id)}`, { signal }))
  },
  async answer(sceneId, answer, signal) {
    const body = new FormData()
    if ('drawing' in answer) body.set('drawing', answer.drawing, 'drawing.png')
    if (answer.keyword) body.set('keyword', answer.keyword)
    const data = await apiRequest(`/v1/scenes/${segment(sceneId)}/answer`, { method: 'POST', body, signal }) as Schemas['AnswerResult'] | null
    if (data?.result !== 'accepted' && data?.result !== 'retry') throw new ApiError('INVALID_RESPONSE')
    return data.result
  },
  async next(storyId, fromSceneNo, signal) {
    const body = { from_scene_no: fromSceneNo } satisfies Schemas['NextRequest']
    return toStory(await apiRequest(`/v1/stories/${segment(storyId)}/next`, { method: 'POST', body, signal }))
  },
}

function recorded(audio: Blob) {
  const body = new FormData()
  const extension = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'
  body.set('audio', audio, `speech.${extension}`)
  return body
}

function toHeard(value: unknown) {
  const data = value as Schemas['SpeechResult'] | null
  if (data?.result === 'retry') return 'retry' as const
  if (data?.result !== 'accepted' || typeof data.keyword !== 'string' || !data.keyword.trim()) return null
  // 서버가 말을 순하게 바꿨으면 아이가 한 말(transcript)을 주지 않는다
  return { keyword: data.keyword.trim(), softened: data.transcript === null, url: data.confirm?.audio_url ?? null }
}

/** 서버의 장면 없이 아이의 말을 알아듣는다 */
export async function hearChild(childId: string, audio: Blob, signal: AbortSignal) {
  return toHeard(await apiRequest(`${childPath(childId)}/speech`, { method: 'POST', body: recorded(audio), signal }))
}

/** 놀이에서는 같은 그림의 용도와 부정 표현을 보존한다. 순화했다면 안전한 핵심어만 쓴다. */
export async function hearPlayIdea(sceneId: string, audio: Blob, signal: AbortSignal): Promise<string | null> {
  const body = recorded(audio)
  body.set('again', 'false')
  const raw = await apiRequest(`/v1/scenes/${segment(sceneId)}/speech`, { method: 'POST', body, signal, timeoutMs: 60_000 })
  const result = toHeard(raw)
  if (!result || result === 'retry') return null
  const transcript = (raw as Schemas['SpeechResult']).transcript
  return typeof transcript === 'string' && transcript.trim() && transcript.trim().length <= 50 ? transcript.trim() : result.keyword
}

/** 이야기를 시작하기 전에 아이의 말에서 알맹이만 알아듣는다. 못 알아들으면 null */
export async function hearStart(childId: string, audio: Blob, signal: AbortSignal) {
  const heard = await hearChild(childId, audio, signal)
  return heard && heard !== 'retry' ? heard.keyword : null
}

export async function hearScene(id: string, audio: Blob, again: boolean, signal: AbortSignal) {
  const body = recorded(audio)
  body.set('again', String(again))
  return toHeard(await apiRequest(`/v1/scenes/${segment(id)}/speech`, { method: 'POST', body, signal }))
}
