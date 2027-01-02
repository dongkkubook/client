import { ApiError } from '../../api/request'
import { freeStoryClient, type TeamStory } from '../../api/freeStoryClient'
import { actors, type Actor, type Page } from './story'
import { teamHero, teamPage, type Intent, type PlayScene } from './teamScene'

export type TeamTurn = {
  story: TeamStory
  scene: PlayScene
  hero: Actor
  page: Page
  previous: Page[]
  intent?: Intent
}

export function message(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'LOGIN_REQUIRED' || error.status === 401) return '동꾸북 로그인이 필요해요. 기본 화면에서 로그인한 뒤 다시 열어 주세요.'
    if (error.code === 'CONSENT_REQUIRED' || error.status === 403) return '보호자의 AI 이용 동의가 필요해요.'
    if (error.code === 'FREE_STORY_LIMIT') return '만들고 있는 자유동화가 세 권이에요. 내 책장에서 한 권을 먼저 끝내 주세요.'
    if (error.code === 'NO_SPEECH') return '잘 못 들었어. 다시 한 번 이야기해 줄래?'
    if (error.code === 'STT_UNAVAILABLE') return '목소리를 읽지 못했어요. 글이나 그림으로 알려 주세요.'
    if (error.code === 'SAFETY_CHECK_UNAVAILABLE') return '그림 검사 서버가 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.'
    if (error.code === 'SCENE_TIMEOUT') return '장면을 만드는 중이에요. 이어서 확인하거나 내 책장에서 다시 열 수 있어요.'
    if (error.status === 422 || error.status === 400) return '그림이나 설명을 확인한 뒤 다시 보내 주세요.'
    if (error.status === 404) return '해당 프로필이나 동화를 찾을 수 없어요. 책장에서 다시 확인해 주세요.'
    if (error.status === 413 || error.status === 415) return '그림이나 녹음 파일을 읽지 못했어요. 다시 시도해 주세요.'
    if (error.status === 429) return '요청이 많아요. 잠시 쉬었다가 다시 해 볼까요?'
    if (error.status === 503) return '동꾸북 서버가 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.'
  }
  return '동꾸북 서버 응답을 받지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.'
}

/** 그리기 결과와 앱에서 제공하는 주인공만 업로드한다. 서버의 서명 URL은 다시 보내지 않는다. */
export async function pngFor(actor: Actor) {
  if (actor.src.startsWith('data:image/png;base64,')) {
    const bytes = Uint8Array.from(atob(actor.src.split(',')[1]), char => char.charCodeAt(0))
    return new Blob([bytes], { type: 'image/png' })
  }
  if (!actors.some(a => a.src === actor.src)) throw new ApiError('UNSUPPORTED_FILE', 415)
  const img = new Image()
  img.src = actor.src
  await img.decode()
  const canvas = document.createElement('canvas')
  const scale = 600 / Math.max(img.naturalWidth, img.naturalHeight)
  canvas.width = Math.round(img.naturalWidth * scale)
  canvas.height = Math.round(img.naturalHeight * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new ApiError('UNSUPPORTED_FILE', 415)), 'image/png',
  ))
}

export function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => { window.clearTimeout(timer); reject(signal.reason) }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function loadTurn(story: TeamStory, previous: Page[], signal: AbortSignal, intent?: Intent): Promise<TeamTurn> {
  const current = story.current_scene
  if (!current) throw new ApiError('INVALID_RESPONSE')
  const until = Date.now() + 65_000
  let interval = 650
  while (true) {
    signal.throwIfAborted()
    const scene: PlayScene = await freeStoryClient.scene(current.id, signal)
    if (scene.id !== current.id || scene.scene_no !== current.scene_no) throw new ApiError('INVALID_RESPONSE')
    if (scene.status !== 'generating') {
      const hero = teamHero(scene, previous.at(-1)?.hero ?? { ...actors[0], name: story.hero_name || '주인공' })
      const page = teamPage(scene, previous, intent)
      return { story, scene, hero, page, previous, intent }
    }
    if (Date.now() >= until) throw new ApiError('SCENE_TIMEOUT')
    await pause(interval, signal)
    interval = Math.min(2200, interval + 350)
  }
}
