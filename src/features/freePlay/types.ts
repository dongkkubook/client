export const kinds = ['jump', 'fly', 'run', 'sail', 'bridge', 'ladder', 'spin', 'rub', 'trace', 'bounce', 'catch', 'stack', 'aim', 'rhythm'] as const
export type GameKind = typeof kinds[number]
export type GameProps = {
  kind: GameKind
  seed: number
  hero: string
  friend: string
  item: string
  assisted: boolean
  paused: boolean
  onComplete: (details: { touches: number; water: boolean }) => void
  onProgress: (ratio: number) => void
}
