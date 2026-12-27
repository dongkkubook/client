// 홈 책장 그림의 모습과 숫자 글자 크기. three.js를 모르는 순수한 셈이라 시험으로 지킨다.

/** 홈 책장에 그려진 책 수. 0, 3, 6, 9, 12 다섯 가지이고, 숫자는 실제 권수를 쓴다 */
export const shelfLook = (count: number) => Math.min(12, Math.ceil(count / 3) * 3)

/** 홈 숫자 동그라미의 지름에 대한 글자 크기 */
export const badgeFont = (count: number) => (count < 10 ? 0.52 : count < 100 ? 0.45 : 0.34)
