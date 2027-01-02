import type { GameKind, GameProps } from '../types'
import { Motion } from './Motion'
import { Puzzles } from './Puzzles'

export const gameHints: Record<GameKind, string> = {
  jump: '친구를 톡 눌러 돌 사이를 폴짝 건너요!',
  fly: '친구를 꾹 누르고 날개로 언덕 위까지 날아요!',
  run: '친구를 꾹 눌러 물 위 돌다리를 달려요!',
  sail: '배를 잡고 별이 있는 곳까지 끌고 가요!',
  bridge: '널빤지를 끌어 빈자리에 놓아요!',
  ladder: '사다리 위 칸을 차례로 톡톡 눌러요!',
  spin: '빙글빙글 돌려 힘을 모아요!',
  rub: '숨은 친구를 손가락으로 문질러 찾아요!',
  trace: '점선을 따라 손가락으로 그려요!',
  bounce: '친구를 톡톡 눌러 다음 발판으로 튀어요!',
  catch: '바구니를 움직여 별을 받아요!',
  stack: '블록을 끌어 차곡차곡 쌓아요!',
  aim: '새총을 뒤로 당겼다 놓아요!',
  rhythm: '반짝이는 별을 차례로 눌러요!',
}

const puzzleKinds = new Set<GameKind>(['bridge', 'stack', 'rub', 'trace', 'spin', 'catch', 'aim', 'rhythm'])

export function GameStage(props: GameProps) {
  return puzzleKinds.has(props.kind) ? <Puzzles {...props} /> : <Motion {...props} />
}
