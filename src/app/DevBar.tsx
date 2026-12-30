// 개발할 때만 주소에 ?dev=1을 붙이면 나오는 버튼. 친구 수를 바꾼다.
import { useEffect } from 'react'
import { FRIEND_COUNT, homeFriend } from '../features/friends'
import { dropDemoFriends, resetFriends, usePlay } from './store'

/** onChange는 바꾼 값으로 홈을 다시 연다 */
export function DevBar({ onChange }: { onChange: () => void }) {
  const now = usePlay((s) => s.vars[FRIEND_COUNT])
  const friend = usePlay((s) => homeFriend(s.vars).name)
  // 미리보기를 벗어나면 고른 목록을 비워 주소의 ?friends=1을 따르게 한다
  useEffect(() => dropDemoFriends, [])
  return (
    <div className="fixed top-0 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-b bg-black/75 p-1 text-sm whitespace-nowrap text-white">
      <span className="px-2">친구: {friend}</span>
      {[1, 2, 3].map((count) => (
        <button key={count} type="button" className={`rounded px-3 py-2 ${count === now ? 'bg-white text-black' : 'bg-white/20'}`} onClick={() => { resetFriends(count); onChange() }}>{count}명</button>
      ))}
    </div>
  )
}
