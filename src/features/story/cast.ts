// 종이 무대에 나오는 인물. 이름은 서버 대본의 cast에 적는 말이고, 자리와 크기는 무대(1194×834) 기준이다.

export type Actor = {
  key: string
  x: number
  y: number
  w: number
  h: number
  /** 그림은 다람쥐만 빼고 모두 오른쪽을 본다 */
  flip?: boolean
  /** 이 조각의 뒤에 선다 */
  under?: string
  /** 나오는 방법. 없으면 팝업처럼 일어서고, 숫자는 그만큼 옆에서 들어온다 */
  enter?: 'fade' | number
}

/** foot은 발끝이 닿는 자리 */
const actor = (art: string, [w, h]: [number, number], foot: [number, number], more: Partial<Actor> = {}): Actor => ({
  key: `cast-${art}`, x: foot[0] - w / 2, y: foot[1] - h, w, h, ...more,
})
/** 디자인 자료의 자리 표에 적힌 값 그대로 */
const box = (art: string, x: number, y: number, w: number, h: number, more: Partial<Actor> = {}): Actor => ({ key: `cast-${art}`, x, y, w, h, ...more })
const LEFT = { flip: true }
const WOLF: [number, number] = [234.5, 310]

export const CAST: Record<string, Actor> = {
  mother: actor('mother', [164, 235], [476, 591], { flip: true }),
  wolf_tree: actor('wolf-stand', WOLF, [826, 543], { flip: true, under: 'stage-forest-tree-big', enter: 130 }),
  wolf_flower: actor('wolf-stand', WOLF, [838, 572], { flip: true }),
  wolf_run: actor('wolf-run', [310, 270], [300, 572], { enter: -300 }),
  wolf_door: actor('wolf-stand', WOLF, [428, 566]),
  wolf_wardrobe: actor('wolf-stand', WOLF, [850, 573]),
  wolf_shadow: { key: 'cast-wolf-shadow', x: 603, y: 121, w: 380, h: 356, under: 'stage-room-sh0', enter: 'fade' },
  wolf_bed: { key: 'cast-wolf-bed', x: 579, y: 292, w: 218, h: 144, enter: 'fade' },
  wolf_up: actor('wolf-nightgown', WOLF, [730, 573], { flip: true }),
  wolf_dash: actor('wolf-run-nightgown', [310, 279.5], [740, 573], { flip: true, enter: 260 }),
  wolf_shocked: actor('wolf-surprised', WOLF, [800, 573], { flip: true }),
  grandma: actor('grandma', [179.5, 262], [860, 573], { flip: true }),
  grandma_hug: actor('grandma-hug', [212.5, 261.5], [752, 573]),

  // 아기 돼지 삼 형제
  pig_first: box('pig-first', 740, 389, 150.7, 184.5),
  pig_second: box('pig-second', 873.9, 388, 152.2, 185.9),
  pig_first_run: box('pig-first-run', 716.8, 376, 166.5, 197.5),
  pig_first_in: box('pig-first-run', 910, 376.5, 166.5, 197.5, { flip: true, enter: 260 }),
  pig_second_wood: box('pig-second', 745.9, 387.6, 152.2, 185.9),
  pig_second_run: box('pig-second-run', 747.2, 375.7, 165.7, 197.8, { enter: -160 }),
  pig_first_away: box('pig-first-run', 926.8, 376.5, 166.5, 197.5, { enter: -160 }),
  pig_second_field: box('pig-second-run', 332.2, 382.1, 165.7, 197.8, { enter: -300 }),
  pig_first_field: box('pig-first-run', 551.8, 381.5, 166.5, 197.5, { enter: -300 }),
  pig_third_brick: box('pig-third-brick', 745.2, 391.1, 153.5, 182.5, LEFT),
  pig_third_left: box('pig-third', 744.6, 391.1, 146.9, 182.5, LEFT),
  pig_second_left: box('pig-second', 885.9, 388, 152.2, 185.9, LEFT),
  pig_first_left: box('pig-first', 1030.7, 390.4, 150.7, 184.5, LEFT),
  wolf_come: box('wolf-stand', 8, 269.5, 234, 309, { enter: -200 }),
  wolf_blow: box('wolf-blow', 3.9, 279.1, 242.1, 299.4),
  wolf_startled: box('wolf-startled', 11.2, 267, 227.5, 311.5),
  // 별 막대에 가리지 않게 지붕 앞쪽에 작게 선다
  wolf_roof: actor('wolf-run', [181, 158], [420, 284], { enter: -160 }),
  wolf_chimney: actor('wolf-stand', [130, 172], [610, 292]),
  wolf_away: actor('wolf-run', [310, 270], [760, 572], { enter: -520 }),
  wind: box('wind', 246.5, 348, 263.4, 129.9, { enter: -90 }),
  straw_fly: box('straw-fly', 416, 54, 534, 254, { enter: -140 }),
  leaf_fly: box('leaf-fly', 406, 60, 543, 259, { enter: -140 }),
  wood_pile: actor('wood-pile', [412, 157], [500, 566]),
  helper_dog: box('helper-dog', 325.8, 441.6, 148.4, 138.8, LEFT),
  helper_bird: box('helper-bird', 284.9, 294.2, 174.2, 136.1, { flip: true, enter: 160 }),

  // 토끼와 거북이
  rabbit_home: actor('rabbit-hop', [153.9, 271.1], [470, 591], LEFT),
  rabbit_start: box('rabbit-hop', 213, 304.7, 153.9, 271.1),
  rabbit_ahead: box('rabbit-hop', 723, 304.7, 153.9, 271.1, { enter: -380 }),
  rabbit_forest: box('rabbit-hop', 470, 304.7, 153.9, 271.1, { enter: -300 }),
  rabbit_sleep: box('rabbit-sleep', 636.9, 386.8, 230.2, 153.6),
  rabbit_awake: box('rabbit-hop', 660, 290, 153.9, 271.1),
  rabbit_run: box('rabbit-hop', 560, 304.7, 153.9, 271.1, { enter: -500 }),
  rabbit_sad: box('rabbit-sad', 160.8, 353.1, 154.5, 221.5),
  rabbit_touch: box('rabbit-touch', 167, 298.4, 142.1, 277.3),
  squirrel: box('squirrel', 471.8, 410.3, 176.4, 171.5),
  butterfly: box('butterfly', 420, 220, 120, 93.5, { enter: 140 }),
  tortoise_left: box('tortoise', 416, 420.2, 215.9, 163.9, LEFT),
  tortoise_tired: box('tortoise-tired', 308.3, 428.4, 243.5, 156.4),
  tortoise_flipped: box('tortoise-flipped', 487.1, 425.4, 245.8, 154.9),
  surprise: box('surprise', 462.3, 298.4, 298.6, 131.1, { enter: 'fade' }),
  balloon: box('balloon', 437.3, 24.1, 297.4, 367.9),
  tortoise_float: box('tortoise', 484.5, 332.9, 231, 175.3),
  branch: box('branch', 265.1, 371.2, 407.4, 201.5),
  tortoise_half_up: box('tortoise-half-up', 544.8, 315.4, 190.2, 243.9),
}

/** 주인공의 모습. art는 그림 이름 뒤에 붙고, x는 무대가 정한 자리 말고 따로 설 곳이다 */
export const HERO_POSES: Record<string, { art?: string; x?: number; friend?: number }> = {
  hero: {},
  hero_surprised: { art: 'surprised' },
  hero_hug: { art: 'hug', x: 896, friend: 440 },
  hero_ahead: { x: 420 },
  hero_in: { x: 150 },
  hero_won: { x: 960 },
}

/** 아이가 그린 그림의 자리: 가운데 x, 바닥 y, 크기. 적지 않은 값은 주인공 옆이다 */
export const DRAWN: Record<string, { x?: number; y?: number; size?: number }> = {
  drawn: {},
  drawn_lot: { x: 500, y: 578, size: 1.15 },
  drawn_sky: { x: 650, y: 385, size: 0.85 },
  drawn_help: { x: 400, y: 585 },
  drawn_gate: { x: 795, y: 585 },
  drawn_front: { x: 480, y: 588, size: 0.85 },
  drawn_cheer: { x: 560, y: 585 },
  drawn_dream: { x: 560, y: 330 },
  drawn_goal: { x: 825, y: 588 },
}
