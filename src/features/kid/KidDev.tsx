// 개발할 때만 주소에 ?dev=1을 붙이면 나오는 버튼. 아직 없는 친구 늘리기와 자리 바뀜을 흉내 낸다.
import { FRIEND_LIST, homeFriend } from './data/friendPicks'
import { useKid } from './kidStore'

const LISTS = [[1, '1명'], [2, '2명'], [3, '3명'], [4, '자리 바뀜']] as const

/** onChange는 바꾼 값으로 홈을 다시 연다 */
export function KidDev({ onChange }: { onChange: () => void }) {
  const list = useKid((s) => s.vars[FRIEND_LIST])
  const friend = useKid((s) => homeFriend(s.vars).name)
  return (
    <div className="fixed top-0 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-b bg-black/75 p-1 text-sm whitespace-nowrap text-white">
      <span className="px-2">친구: {friend}</span>
      {LISTS.map(([one, name]) => (
        <button key={one} type="button" className={`rounded px-3 py-2 ${one === list ? 'bg-white text-black' : 'bg-white/20'}`} onClick={() => { useKid.setState({ demoList: one }); onChange() }}>{name}</button>
      ))}
    </div>
  )
}
