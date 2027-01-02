import { useState } from 'react'
import { isPlay } from '../figma/ids'
import { usePlay } from './store'

/** PoC: 말 알아듣는 서버가 없을 때도 해 볼 수 있게, 말하기 화면 밖 아래에 글자로 답하는 칸을 둔다. 배포한 앱에는 넣지 않는다 */
export function TypeAnswer({ onAnswer }: { onAnswer: (text: string) => void }) {
  const at = usePlay((s) => s.cur) ?? ''
  const [text, setText] = useState('')
  const shown = /-(turn|talking)$/.test(at) && (isPlay(at) || at.startsWith('hero-'))
  if (!shown) return null
  return (
    <form
      data-testid="type-answer"
      className="fixed bottom-2 left-1/2 z-50 flex -translate-x-1/2 gap-2 rounded-xl bg-black/70 p-2 text-sm text-white"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onAnswer(text.trim())
        setText('')
      }}
    >
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={40} placeholder="시험용: 말 대신 적기" className="w-64 rounded-md bg-white px-3 py-1.5 text-black outline-none" />
      <button className="rounded-md bg-amber-500 px-3 font-bold">보내기</button>
    </form>
  )
}
