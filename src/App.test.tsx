import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import App from './App'

describe('App', () => {
  it('동꾸북 홈 플레이스홀더와 주요 메뉴를 렌더링한다', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: '동꾸북' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /아이 모드/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /가족 릴레이/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /로딩 미니 게임/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /부모 모드/ }).length).toBeGreaterThan(0)
  })

  it('아이 모드 경로로 이동하면 아이 모드 준비 화면을 보여준다', () => {
    render(
      <MemoryRouter initialEntries={['/kid']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: '아이 모드' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '홈으로 돌아가기' })).toBeInTheDocument()
  })

  it('부모 모드 경로로 이동하면 부모 모드 준비 화면을 보여준다', () => {
    render(
      <MemoryRouter initialEntries={['/parent']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: '부모 모드' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '홈으로 돌아가기' })).toBeInTheDocument()
  })
})
