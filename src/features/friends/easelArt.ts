// 이젤에 걸린 그림: 누가 나올까요로 돌아오면 그리던 주인공이 이젤의 종이에 보인다(SCR-20). "내가 만들어요!"와 옛날 동화가 같다.
import type { Command } from '../../drawing-engine'
import { EASEL_PICKS } from '../../figma/ids'
import type { ScreenDef } from '../../screen-player/types'
import { cutOut, toBlob } from '../drawing'
import { put } from './art'
import type { DrawnSpot } from './draw'

/** 그림을 거는 이젤의 그림 키. 뒤에 "~<번호>"가 붙는다 */
const EASEL = 'xeasel'
const SCREENS = EASEL_PICKS.flat()
/** 이젤 그림(px)의 종이에서 테이프와 노란 크레용에 닿지 않는 자리 */
const SPOT: DrawnSpot = { box: [367, 405, 380, 390], flat: true }

export function createEaselArt() {
  let hung: { n: number; last: Command; commands: Command[] } | undefined
  let count = 0
  return {
    /** 누가 나올까요의 이젤에 지금 도화지의 그림을 건다. 빈 도화지면 이젤도 비어 있다 */
    hang(def: ScreenDef, commands: Command[] | null): ScreenDef {
      // 첫 획을 긋는 동안에는 아직 명령이 없다
      const last = commands?.at(-1)
      if (!commands || !last || !SCREENS.includes(def.id)) return def
      // 그림이 달라졌을 때만 번호를 새로 매긴다. 명령은 끝에서만 더하고 빼서, 마지막 명령이 같으면 같은 그림이다
      if (hung?.last !== last) hung = { n: ++count, last, commands: [...commands] }
      const { n } = hung
      return { ...def, layers: def.layers.map((L) => (L.k === EASEL ? { ...L, k: `${EASEL}~${n}` } : L)) }
    },
    /** 이젤 그림의 파일을 받을 때 끼어든다 (images.ts) */
    async dress(key: string, load: () => Promise<Blob>) {
      const file = await load()
      const cut = hung && key === `${EASEL}~${hung.n}` && cutOut(hung.commands, 0)
      if (!cut) return file
      const page = await createImageBitmap(file)
      const canvas = put(cut, SPOT, page)
      page.close()
      return toBlob(canvas)
    },
  }
}
export type EaselArtMaker = Pick<ReturnType<typeof createEaselArt>, 'hang'>
