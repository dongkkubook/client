import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '../../../stores/session'
import { VoiceManagement } from './VoiceManagement'
import type { Voice, VoiceClient, VoiceLibrary } from './voice'

const mom: Voice = { id: 'm', label: '엄마', status: 'ready', preview_url: '/mom' }
const dad: Voice = { ...mom, id: 'd', label: '아빠', preview_url: '/dad' }
const library = (voices: Voice[] = []): VoiceLibrary => ({ consented: true, voices })
let node: HTMLDivElement
let root: Root
const revokeURL = vi.fn()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = () => 'blob:sample'
    static revokeObjectURL = revokeURL
  })
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
})
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function setup(initial = library()) {
  const finish = vi.fn(async (): Promise<Blob | 'silent'> => new Blob(['sample']))
  const client = {
    reading: '공룡이 강을 건넜어요.', consentText: '테스트용 동의 문안',
    read: vi.fn<VoiceClient['read']>().mockResolvedValue(initial),
    begin: vi.fn<VoiceClient['begin']>().mockResolvedValue({ finish }),
    grant: vi.fn(), remove: vi.fn(), revoke: vi.fn(), submit: vi.fn(), retry: vi.fn(),
  }
  function Host() {
    const [value, set] = useState<VoiceLibrary | null>(null)
    const [recording, setRecording] = useState(false)
    return <VoiceManagement client={client} library={value} onChange={set}
      recording={recording} setRecording={setRecording} />
  }
  await act(async () => root.render(<Host />))
  return { client, finish }
}

function button(name: string, target: Element = node) {
  const found = [...target.querySelectorAll('button')].find(b => b.textContent === name && !b.closest('[inert]'))
  if (!found) throw Error(name)
  return found
}
const click = (name: string) => act(async () => button(name).click())
async function start() {
  await click('＋ 새 목소리 등록')
  await click('엄마')
  await click('녹음 시작')
}

test('동의 체크와 저장 결과 재확인이 끝나야 등록할 수 있다', async () => {
  const { client } = await setup({ consented: false, voices: [mom] })
  expect(node.textContent).not.toContain('엄마 목소리')
  expect(button('동의 저장').disabled).toBe(true)
  act(() => node.querySelector('input')!.click())
  await click('동의 저장')
  expect(button('＋ 새 목소리 등록').disabled).toBe(true)
  client.read.mockResolvedValue(library())
  await click('다시 시도')
  expect(button('＋ 새 목소리 등록').disabled).toBe(false)
})

test('권한 거부와 무음 이후 재녹음하며 이전 시도와 미리 듣기 주소를 정리한다', async () => {
  const { client, finish } = await setup()
  client.begin.mockResolvedValueOnce(null)
  await start()
  expect(node.querySelector('progress')).toBeNull()
  await click('권한 다시 확인')
  finish.mockResolvedValueOnce('silent')
  await click('마치기')
  expect(node.textContent).toContain('목소리가 들리지 않아요')
  expect(client.begin.mock.calls[1][0].aborted).toBe(true)
  await click('녹음 시작')
  await click('마치기')
  await click('다시 녹음')
  expect(revokeURL).toHaveBeenCalledWith('blob:sample')
  act(() => root.render(null))
  expect(client.begin.mock.calls[3][0].aborted).toBe(true)
  expect(client.submit).not.toHaveBeenCalled()
})

test('전송 실패 후 같은 녹음과 ID를 한 번만 재전송하고 ready 전에는 선택을 막는다', async () => {
  vi.useFakeTimers()
  const { client } = await setup()
  await start()
  await click('마치기')
  client.submit.mockRejectedValueOnce(Error()).mockResolvedValue({ ...mom, status: 'registering' })
  await click('등록하기')
  const retry = button('다시 보내기')
  await act(async () => { retry.click(); retry.click() })
  expect(client.submit).toHaveBeenCalledTimes(2)
  expect(client.submit.mock.calls[1][0]).toBe(client.submit.mock.calls[0][0])
  expect(node.textContent).not.toContain('선택하기')
  client.read.mockResolvedValue(library([{ ...mom, status: 'failed' }]))
  await act(async () => vi.advanceTimersByTimeAsync(3000))
  client.retry.mockResolvedValue({ ...mom, status: 'registering' })
  await click('다시 시도')
  expect(client.retry).toHaveBeenCalledWith('m', expect.anything())
  client.read.mockResolvedValue(library([mom]))
  await act(async () => vi.advanceTimersByTimeAsync(3000))
  await click('선택하기')
  expect(useSession.getState().voiceId).toBe('m')
  await act(async () => vi.advanceTimersByTimeAsync(6000))
  expect(client.read).toHaveBeenCalledTimes(3)
})

test('삭제 실패 시 기존 선택을 유지하고 성공했을 때만 기본 성우로 전환한다', async () => {
  useSession.setState({ voiceId: mom.id })
  const { client } = await setup(library([mom, dad]))
  client.remove.mockRejectedValueOnce(Error())
  await click('삭제')
  await click('목소리 삭제')
  expect(useSession.getState().voiceId).toBe('m')
  await click('다시 시도')
  expect(useSession.getState().voiceId).toBeNull()
  expect(node.textContent).toContain('아빠 목소리')
  expect(node.textContent).not.toContain('엄마 목소리')
  await click('동의 철회')
  await click('동의 철회')
  expect(client.revoke).toHaveBeenCalledOnce()
  expect(node.textContent).not.toContain('아빠 목소리')
  expect(button('＋ 새 목소리 등록').disabled).toBe(true)
})

test('다른 목소리를 재생하거나 화면을 떠날 때 기존 재생을 중단한다', async () => {
  const pause = vi.fn()
  vi.stubGlobal('Audio', class { play = async () => {}; pause = pause; removeAttribute = vi.fn() })
  await setup(library([mom, dad]))
  await click('▶ 미리 듣기')
  await click('▶ 미리 듣기')
  expect(pause).toHaveBeenCalledOnce()
  act(() => root.render(null))
  expect(pause).toHaveBeenCalledTimes(2)
})

test('등록 중 탭 이탈 시 반복 조회를 중지한다', async () => {
  vi.useFakeTimers()
  const { client } = await setup(library([{ ...mom, status: 'registering' }]))
  act(() => root.render(null))
  await act(async () => vi.advanceTimersByTimeAsync(6000))
  expect(client.read).toHaveBeenCalledTimes(1)
})

test('권한 대기 중 취소하면 뒤늦게 허용되어도 녹음하지 않는다', async () => {
  const { client, finish } = await setup()
  let permit!: () => void
  client.begin.mockImplementationOnce(() => new Promise(resolve => { permit = () => resolve({ finish }) }))
  await start()
  await click('녹음 취소')
  await act(async () => permit())
  expect(client.begin.mock.calls[0][0].aborted).toBe(true)
  expect(node.querySelector('progress')).toBeNull()
  expect(client.submit).not.toHaveBeenCalled()
})

test('등록 상태 자동 조회가 실패해도 목록과 재생을 유지하고 3초 뒤 다시 확인한다', async () => {
  vi.useFakeTimers()
  const pause = vi.fn()
  vi.stubGlobal('Audio', class { play = async () => {}; pause = pause; removeAttribute = vi.fn() })
  const { client } = await setup(library([mom, { ...dad, status: 'registering' }]))
  await click('▶ 미리 듣기')
  client.read.mockRejectedValueOnce(new Error()).mockResolvedValue(library([mom, dad]))
  await act(async () => vi.advanceTimersByTimeAsync(3000))
  expect(node.textContent).toContain('아빠 목소리')
  expect(node.textContent).toContain('■ 그만 듣기')
  expect(pause).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTimeAsync(2999))
  expect(client.read).toHaveBeenCalledTimes(2)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(client.read).toHaveBeenCalledTimes(3)
  expect(node.textContent).toContain('목소리 등록을 마쳤어요')
  expect(pause).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTimeAsync(6000))
  expect(client.read).toHaveBeenCalledTimes(3)
})
