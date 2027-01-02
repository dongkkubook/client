import { describe, expect, it } from 'vitest'
import { art, actors } from './story'
import { parseIntent, safeUrl, teamHero, teamPage, type PlayScene } from './teamScene'

const scene = (no: number, part: Partial<PlayScene> = {}): PlayScene => ({
  id: `story-scene-${no}`, scene_no: no, status: 'ready', question: null, lines: [`서버 문장 ${no}`],
  background: { url: null, prefab_key: 'flower_field', turns: [], cast: [] }, actors: [], ...part,
})
const drawing = (id: string, status: 'processing' | 'cutout_ready' | 'done' = 'cutout_ready') => ({
  role: 'drawn' as const, bundled_key: null,
  asset: { asset_id: id, revision: 1, status, cutout_url: `https://cdn.test/${id}.png`, coordinate_space: null, rig_url: null },
})

describe('team scene mapping', () => {
  it('parses actions and refusal without exposing the input as page text', () => {
    expect(parseIntent('다리 놓자')).toEqual({ action: 'bridge', declined: false })
    expect(parseIntent('바닷가 대신 바다로 가자').action).toBe('sail')
    expect(parseIntent('우주로 점프할래').action).toBe('jump')
    expect(parseIntent('안 할래')).toEqual({ declined: true })
    const page = teamPage(scene(7), [], parseIntent('안 할래'))
    expect(page.kind).toBeUndefined()
    expect(page.line).toBe('서버 문장 7')
    expect(page.line).not.toContain('안 할래')
  })

  it('uses only safe cutouts and retains previous friend when one is not repeated', () => {
    expect(safeUrl('https://user:pw@cdn.test/a')).toBeUndefined()
    expect(safeUrl('https://example.com/a')).toBeUndefined()
    expect(safeUrl('http://cdn.test/a')).toBeUndefined()
    expect(safeUrl('https://cdn.test/a')).toBe('https://cdn.test/a')
    const hero = teamHero(scene(1, { actors: [{ role: 'hero', bundled_key: null, asset: drawing('hero').asset }] }), actors[0])
    expect(hero.src).toBe('https://cdn.test/hero.png')
    const first = teamPage(scene(4, { actors: [drawing('friend')] }), [])
    const second = teamPage(scene(5), [first])
    expect(second.friend).toEqual(first.friend)
  })

  it('uses recalled drawings for items and local fallbacks when no image is ready', () => {
    const drawnPage = teamPage(scene(4, { actors: [drawing('recalled')] }), [])
    const sameDrawing = drawing('recalled')
    sameDrawing.asset.cutout_url += '?expiry=2'
    const recalledPage = teamPage(scene(9, { actors: [sameDrawing] }), [drawnPage])
    expect(drawnPage.friend?.src).toBe('https://cdn.test/recalled.png')
    expect(recalledPage.item?.src).not.toBe(drawnPage.friend?.src)
    const drawnItem = teamPage(scene(7, { actors: [drawing('ladder')] }), [])
    expect(drawnItem.item?.src).toBe('https://cdn.test/ladder.png')
    const bridge = teamPage(scene(7, { lines: ['길이 막혀서 다리를 놓자'] }), [], { declined: false })
    expect(bridge.kind).toBe('bridge')
    expect(bridge.item?.src).toBe(art('hint-bridge'))
    const fly = teamPage(scene(7, { lines: ['날개를 펴고 날아가자'] }), [], { declined: false })
    expect(fly.kind).toBe('fly')
    expect(fly.item?.src).toBe(art('forest-wings'))
  })

  it('chooses context games at allowed scenes, avoids repeats, and stays stable by scene id', () => {
    expect(teamPage(scene(7, { kind: 'watch' }), []).kind).toBeUndefined()
    expect(teamPage(scene(8, { kind: 'participate' }), []).kind).toBeDefined()
    const first = teamPage(scene(7), [])
    expect(['jump', 'fly', 'run', 'sail', 'bridge', 'ladder', 'spin', 'rub', 'trace', 'bounce', 'catch', 'stack', 'aim', 'rhythm']).toContain(first.kind)
    expect(teamPage(scene(7), []).kind).toBe(first.kind)
    expect(teamPage(scene(6), []).kind).toBeUndefined()
    const alternateId = teamPage(scene(7, { id: 'other-story-scene-7' }), [])
    expect(['jump', 'fly', 'run', 'sail', 'bridge', 'ladder', 'spin', 'rub', 'trace', 'bounce', 'catch', 'stack', 'aim', 'rhythm']).toContain(alternateId.kind)
    const next = teamPage(scene(9), [first])
    expect(next.kind).not.toBe(first.kind)
    expect(next.line).toBeDefined()
    expect(next.outcome).toBe('서버 문장 9')
    for (const sceneNo of [2, 4, 7, 9]) {
      const explicit = teamPage(scene(sceneNo), [], { action: 'aim', declined: false })
      expect(explicit.kind).toBe('aim')
      expect(teamPage(scene(sceneNo), [], { action: 'aim', declined: true }).kind).toBeUndefined()
    }
    expect(teamPage(scene(5), [], { action: 'aim', declined: false }).kind).toBeUndefined()
    const contextual = teamPage(scene(7, { action_effects: ['splash'] }), [])
    expect(contextual.kind).toBe('sail')
  })
})
