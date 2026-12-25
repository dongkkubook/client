/** 기기의 "움직임 줄이기" 설정. 켜져 있으면 움직임을 바로 끝낸 모습으로 보여 준다 */
export const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
