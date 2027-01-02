import { childPath, uuid } from './profileClient'
import { ApiError, apiRequest } from './request'
import { type Scene, type Story } from './storyClient'

export type TeamStory = Story & { hero_name?: string | null; title?: string | null }
export type TeamSummary = { id: string; title: string | null; status: 'in_progress' | 'completed' }

const segment = (id: string) => {
  if (!uuid.test(id)) throw new ApiError('INVALID_REQUEST')
  return id
}

function toTeamStory(value: unknown): TeamStory {
  const story = value as (TeamStory & { kind?: string; relay?: unknown }) | null
  if (!story || !uuid.test(story.id) || story.kind !== 'free' || story.relay != null ||
      !['in_progress', 'completed'].includes(story.status) || !Array.isArray(story.outline) || !story.outline.length ||
      (story.status !== 'completed' && (!story.current_scene || !uuid.test(story.current_scene.id) ||
        !Number.isInteger(story.current_scene.scene_no) || story.current_scene.scene_no < 1 || story.current_scene.scene_no > story.outline.length))) {
    throw new ApiError('INVALID_RESPONSE')
  }
  return story
}

function toScene(value: unknown): Scene {
  const scene = value as (Scene & { story_id?: string; bgm_mood?: string; action_effects?: string[] }) | null
  if (!scene || !uuid.test(scene.id) || !Number.isInteger(scene.scene_no) || scene.scene_no < 1 ||
      !Array.isArray(scene.lines) || !scene.lines.every(line => typeof line === 'string') ||
      !scene.background || (scene.actors != null && !Array.isArray(scene.actors)) ||
      (scene.action_effects != null && (!Array.isArray(scene.action_effects) || !scene.action_effects.every(effect => typeof effect === 'string'))) ||
      !['waiting_input', 'generating', 'ready'].includes(scene.status) ||
      (scene.status === 'waiting_input' && !scene.question?.text)) throw new ApiError('INVALID_RESPONSE')
  return scene
}

export const freeStoryClient = {
  async upload(childId: string, id: string, png: Blob, signal: AbortSignal): Promise<string | null> {
    const body = new FormData()
    body.set('id', segment(id))
    body.set('drawing', png, 'drawing.png')
    const data = await apiRequest(`${childPath(childId)}/drawings`, { method: 'POST', body, signal, timeoutMs: 60_000 }) as
      { result?: unknown; asset_id?: unknown } | null
    if (data?.result === 'retry') return null
    if (data?.result !== 'accepted' || !uuid.test(typeof data.asset_id === 'string' ? data.asset_id : '')) {
      throw new ApiError('INVALID_RESPONSE')
    }
    return data.asset_id as string
  },

  async start(childId: string, id: string, heroName: string, assetId: string | undefined, signal: AbortSignal): Promise<TeamStory> {
    const body = assetId
      ? { id: segment(id), kind: 'free', with_mascot: false, hero_asset_id: segment(assetId), hero_name: heroName }
      : { id: segment(id), kind: 'free', with_mascot: false, default_hero: true, hero_name: heroName }
    return toTeamStory(await apiRequest(`${childPath(childId)}/stories`, { method: 'POST', body, signal, timeoutMs: 60_000 }))
  },

  async list(childId: string, status: 'in_progress' | 'completed', signal: AbortSignal): Promise<TeamSummary[]> {
    const data = await apiRequest(`${childPath(childId)}/stories?status=${status}&kind=free`, { signal }) as
      { stories?: Array<{ id?: unknown; kind?: unknown; title?: unknown; status?: unknown; is_relay?: unknown }> } | null
    if (!Array.isArray(data?.stories)) throw new ApiError('INVALID_RESPONSE')
    const stories = data.stories.filter(story => story?.kind === 'free' && story.is_relay === false)
    if (stories.some(story => !uuid.test(typeof story.id === 'string' ? story.id : '') ||
      (story.title !== null && typeof story.title !== 'string') || story.status !== status)) throw new ApiError('INVALID_RESPONSE')
    return stories.map(story => ({ id: story.id as string, title: story.title as string | null, status }))
  },

  async get(id: string, signal: AbortSignal): Promise<TeamStory> {
    return toTeamStory(await apiRequest(`/v1/stories/${segment(id)}`, { signal }))
  },

  async book(id: string, signal: AbortSignal): Promise<Scene[]> {
    const data = await apiRequest(`/v1/stories/${segment(id)}/book`, { signal, timeoutMs: 60_000 }) as
      { id?: unknown; pages?: Array<Record<string, unknown>> } | null
    if (data?.id !== id || !Array.isArray(data.pages)) throw new ApiError('INVALID_RESPONSE')
    return data.pages.map(page => toScene({
      id: page.scene_id, scene_no: page.scene_no, status: 'ready', question: null,
      lines: page.lines, narration: page.narration, background: page.background, actors: page.actors,
      bgm_mood: page.bgm_mood, action_effects: page.action_effects,
    }))
  },

  async scene(id: string, signal: AbortSignal): Promise<Scene> {
    return toScene(await apiRequest(`/v1/scenes/${segment(id)}`, { signal }))
  },

  async next(storyId: string, fromNo: number, signal: AbortSignal): Promise<TeamStory> {
    if (!Number.isSafeInteger(fromNo) || fromNo < 1) throw new ApiError('INVALID_REQUEST')
    return toTeamStory(await apiRequest(`/v1/stories/${segment(storyId)}/next`, {
      method: 'POST', body: { from_scene_no: fromNo }, signal, timeoutMs: 60_000,
    }))
  },

  async answer(sceneId: string, answer: { drawing: Blob; keyword?: string } | { keyword: string }, signal: AbortSignal): Promise<'accepted' | 'retry'> {
    if (answer.keyword && answer.keyword.trim().length > 50) throw new ApiError('INVALID_REQUEST', 422)
    const body = new FormData()
    if ('drawing' in answer) body.set('drawing', answer.drawing, 'drawing.png')
    if (answer.keyword) body.set('keyword', answer.keyword)
    const data = await apiRequest(`/v1/scenes/${segment(sceneId)}/answer`, {
      method: 'POST', body, signal, timeoutMs: 60_000,
    }) as { result?: unknown } | null
    if (data?.result !== 'accepted' && data?.result !== 'retry') throw new ApiError('INVALID_RESPONSE')
    return data.result
  },
}
