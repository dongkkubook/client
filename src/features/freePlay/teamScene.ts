import type { Actor, Page, Place } from './story'
import { actors, art, intended, moves, rejectsGoal } from './story'
import { kinds, type GameKind } from './types'
import type { Scene } from '../../api/storyClient'

export type PlayScene = Scene & { kind?: 'participate' | 'watch'; action_effects?: string[] }
export type Intent = { action?: GameKind; declined: boolean }

// API가 장면 종류를 주지 않는 완성본에는 자유동화 대본의 네 참여 장면을 쓴다.
const suggestions: Partial<Record<number, readonly GameKind[]>> = {
  2: ['jump', 'fly', 'run', 'sail', 'trace'],
  4: ['rub', 'rhythm', 'bounce', 'catch', 'spin'],
  7: kinds,
  9: ['fly', 'run', 'sail', 'jump', 'bounce', 'bridge'],
}
const places: Record<string, Place> = {
  forest: 'forest', forest_clearing: 'forest', flower: 'flower', flower_field: 'flower',
  beach: 'beach', sea: 'beach', snow: 'snow', space: 'space', house: 'house', village: 'house',
}

export function safeUrl(value?: string | null): string | undefined {
  if (typeof value !== 'string' || !URL.canParse(value)) return undefined
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && url.hostname !== 'example.com' ? url.href : undefined
}

export function parseIntent(text: string): Intent {
  if (rejectsGoal(text)) return { declined: true }
  const travel = /바다|해변|강가|호수/.test(text) ? 'sail' : /우주|달나라|하늘|구름/.test(text) ? 'fly' : undefined
  return { action: intended(text) ?? travel, declined: false }
}

function bundledActor(key: string | null | undefined, fallback: Actor): Actor {
  const found = actors.find(actor => actor.src.endsWith(`/${key}.webp`))
  if (found) return found
  const names: Record<string, string> = { rabbit: '토리', squirrel: '다람이', turtle: '꼬미', bird: '삐요', whale: '고미' }
  return key && names[key] ? { name: names[key], src: art(`hint-${key}`) } : fallback
}

export function teamHero(scene: PlayScene, fallback: Actor): Actor {
  const hero = scene.actors?.find(actor => actor.role === 'hero')
  const src = safeUrl(hero?.asset?.status === 'done' || hero?.asset?.status === 'cutout_ready' ? hero.asset.cutout_url : undefined)
  return { ...bundledActor(hero?.bundled_key, fallback), ...(src ? { src } : {}) }
}

function drawnActor(scene: PlayScene): Actor | undefined {
  const drawn = scene.actors?.filter(actor => actor.role === 'drawn').at(-1)
  const src = safeUrl(drawn?.asset?.status === 'done' || drawn?.asset?.status === 'cutout_ready' ? drawn.asset.cutout_url : undefined)
  return src ? { name: '내 그림', src, assetId: drawn?.asset?.asset_id } : undefined
}

function stableIndex(id: string, length: number): number {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash % length
}

function selectGame(scene: PlayScene, previous: Page[], intent?: Intent): GameKind | undefined {
  if (intent?.declined) return undefined
  const options = suggestions[scene.scene_no]
  if (scene.kind === 'watch' || (!options && scene.kind !== 'participate')) return undefined
  if (intent?.action) return intent.action
  const used = new Set(previous.map(page => page.kind).filter((kind): kind is GameKind => !!kind))
  const fresh = kinds.filter(kind => !used.has(kind))
  const pool = fresh.length ? fresh : kinds
  const evidence = [scene.question?.text, ...scene.lines, ...(scene.action_effects ?? [])].filter(Boolean).join(' ')
  const explicit = intended(evidence)
  if (explicit && pool.includes(explicit)) return explicit
  const effectGame: Partial<Record<string, GameKind>> = {
    splash: 'sail', water: 'sail', blocked: 'bridge', path: 'bridge', climb: 'ladder',
    wind: 'spin', hidden: 'rub', light: 'trace', stars: 'catch', sound: 'rhythm',
  }
  const effectChoice = (scene.action_effects ?? []).map(effect => effectGame[effect.toLowerCase()]).find(kind => kind && pool.includes(kind))
  if (effectChoice) return effectChoice
  const matching = options?.filter(kind => pool.includes(kind))
  const choices = matching?.length ? matching : pool
  return choices[stableIndex(scene.id, choices.length)]
}

export function teamPage(scene: PlayScene, previous: Page[], intent?: Intent): Page {
  const lines = scene.lines.filter(line => typeof line === 'string' && line.trim())
  const outcome = lines.join(' ')
  const prior = previous.at(-1)
  const game = scene.status === 'ready' ? selectGame(scene, previous, intent) : undefined
  const drawn = drawnActor(scene)
  const friend: Actor | undefined = scene.scene_no === 4 && scene.status === 'ready' ? drawn ?? actors[1] : prior?.friend
  // 같은 그림도 조회할 때마다 서명된 주소가 달라질 수 있다.
  const sameFriend = drawn && (drawn.src === friend?.src || (drawn.assetId && drawn.assetId === friend?.assetId))
  const item = drawn && !sameFriend ? drawn :
    game ? { name: moves[game][0], src: art(moves[game][1]) } : undefined
  const placeKey = scene.background.prefab_key ?? ''
  const place = places[placeKey] ?? prior?.place ?? 'forest'
  const line = game ? moves[game][3] : outcome
  return {
    line: line || scene.question?.text || '', place, friend, item,
    kind: game,
    outcome: game ? outcome : undefined,
    seed: stableIndex(scene.id, 1_000_000),
    sceneNo: scene.scene_no,
  }
}
