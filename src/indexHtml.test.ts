import { expect, test } from 'vitest'
import html from '../index.html?raw'

test('앱이 켜지는 동안에도 두 손가락 확대를 막고 미는 것만 연다', () => {
  const page = new DOMParser().parseFromString(html, 'text/html')
  expect(page.querySelector('head style')?.textContent).toMatch(/html\s*{[^}]*touch-action: pan-x pan-y;/)
})
