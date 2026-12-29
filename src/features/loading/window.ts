// 로딩창: 이야기를 만들거나 책을 가져오는 동안 지금 화면 위에 덮는다. 화면을 옮기는 일은 모른다. 언제 열고 닫을지는 app/engine.ts가 정한다.
import './loading.css'
import { openBook } from './book'
import { openCart } from './cart'
import { box, FILES, FRAME, HOME, loader, mascot, MUSIC, MUSIC_OFF, picture, rest, type Mascot, type Words } from './kit'
import { openSketch, SKETCH_FILES } from './sketch'
import { RISE, snap, TURN_MS, turnPage } from './turn'

/** first 첫 장면을 만든다 · answer 아이의 답으로 만든다 · between 묻지 않고 다음 장면으로 간다 · fetch 책장에서 책을 가져온다 */
export type LoadingKind = 'first' | 'answer' | 'between' | 'fetch'

/** 이만큼(ms) 안에 준비되면 창을 띄우지 않는다 */
export const LATE_MS = 800
/** 다 됐다는 말을 보여 주는 시간(ms). 그 끝의 UNDER_MS 동안 창 뒤에서 다음 장면이 다 나타난다 */
const DONE_MS = 1000
const UNDER_MS = 350
/** 묻지 않는 장면 사이에서는 말 없이 넘어간다. 번쩍이지 않게 적어도 이만큼(ms) 보인다 */
const HOLD_MS = 1000
const FADE_IN = 300
const FADE_OUT = 280

const DONE: Record<LoadingKind, Words | null> = { first: ['이야기가', '다 됐어요!'], answer: ['이야기가', '다 됐어요!'], between: null, fetch: ['책이', '왔어요!'] }
/** 다 되면 책장처럼 넘어간다. 나머지는 스르르 사라진다 */
const TURNS: LoadingKind[] = ['first', 'answer']

export type LoadingOptions = {
  /** 1194×834 무대. 창을 이 안에 얹는다 */
  stage: HTMLElement
  /** 화면을 그려 넣는 곳 */
  views: HTMLElement
  /** 아이가 고른 친구 */
  friend: () => Mascot
  /** 나가기 확인의 조각: 어두운 층, "더 볼래!", "그만 볼래!", 말풍선 (features/story) */
  ask: () => Promise<HTMLElement[]>
  /** 음악을 켰는지 */
  music: () => boolean
  /** 음악을 켜거나 끈다 */
  toggleMusic: () => void
}

type Run = {
  kind: LoadingKind
  root: HTMLElement
  /** "그만 볼래!"를 눌렀다 */
  quit: () => void
  /** 나가기를 묻는 중이다. 더 보기로 하거나 창을 닫으면 풀린다 */
  asking?: Promise<void>
  /** 준비되면 움직임을 멈춘다. closed는 창을 치웠다는 뜻이다 */
  ready: AbortController
  closed: AbortController
  timer?: ReturnType<typeof setTimeout>
  /** 창이 보인 때. 아직이면 없다 */
  shownAt?: number
  ending: boolean
  /** 뒤의 화면을 바꿔도 된다고 알렸다 */
  opened?: boolean
  cover?: Element
  window?: HTMLElement
  say?: (words: Words) => void
  hop?: () => void
  button?: HTMLButtonElement
}

export function createLoading({ stage, views, friend, ask, music, toggleMusic }: LoadingOptions) {
  let run: Run | undefined
  let files: HTMLImageElement[] = []

  /** 창 뒤의 버튼이 키보드로도 눌리지 않게 한다. 알림은 계속 읽힌다 */
  const shut = (on: boolean, root?: Element) => {
    for (const el of stage.children) if (el !== root && el.getAttribute('role') !== 'status') el.toggleAttribute('inert', on)
  }
  /** 창을 치운다. 다 사라지면 풀린다 */
  const clear = (mine: Run, fade: number) => {
    clearTimeout(mine.timer)
    mine.ready.abort()
    mine.closed.abort()
    if (run === mine) {
      run = undefined
      shut(false)
    }
    const { root } = mine
    root.style.pointerEvents = 'none'
    if (!fade || !mine.window) {
      root.remove()
      return Promise.resolve()
    }
    root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'ease-out', fill: 'forwards' })
    return new Promise<void>((done) => setTimeout(() => {
      root.remove()
      done()
    }, fade))
  }

  /** 나가기를 묻는다. 묻는 동안 준비가 끝나도 넘어가지 않는다 */
  const askLeave = (mine: Run) => {
    const { root, window, closed } = mine
    window!.toggleAttribute('inert', true)
    mine.asking = new Promise((done) => {
      closed.signal.addEventListener('abort', () => done())
      void ask().then(([dim, stay, leave, say]) => {
        if (closed.signal.aborted) return
        const sheet = box(root, 'kl-ask')
        /** 그림을 버튼에 담는다. 두 버튼을 함께 누르면 남도록(staysFirst) 층 id를 적는다 */
        const choice = (name: string, layer: string, face: HTMLElement) => {
          const button = box(sheet, 'kl-choice', {}, 'button') as HTMLButtonElement
          const { left, top, width, height } = face.style
          Object.assign(button.style, { left, top, width, height })
          Object.assign(face.style, { left: 0, top: 0 })
          button.type = 'button'
          button.setAttribute('aria-label', name)
          button.dataset.layer = layer
          button.append(face)
          return button
        }
        sheet.append(dim)
        choice('더 볼래!', 'leave-stay', stay).onclick = () => {
          sheet.remove()
          window!.toggleAttribute('inert', false)
          mine.asking = undefined
          mine.button!.focus({ preventScroll: true })
          done()
        }
        choice('그만 볼래!', 'leave-go', leave).onclick = () => {
          // 홈이 나타날 때까지 창을 그대로 둔다
          mine.ending = true
          sheet.toggleAttribute('inert', true)
          mine.quit()
        }
        sheet.append(say)
        sheet.querySelector('button')!.focus({ preventScroll: true })
      })
    })
  }

  const show = (mine: Run) => {
    clearTimeout(mine.timer)
    if (mine.window || run !== mine) return
    mine.shownAt = performance.now()
    const window = (mine.window = box(mine.root, 'kl-window'))
    const pal = friend()
    const { kind, ready } = mine
    const play = kind === 'answer' ? openSketch(window) : kind === 'fetch' ? openCart(window, pal, mine.cover) : openBook(window)
    const { button, hop } = mascot(window, pal)
    if (kind === 'fetch') button.classList.add('kl-tug')
    const say = loader(window)
    /** 이야기 화면의 위쪽 버튼과 같은 그림, 같은 자리다 */
    const top = (name: string, src: string, left: number, width: number, height: number) => {
      const button = box(window, 'kl-top', { left, top: 26, width, height }, 'button') as HTMLButtonElement
      button.type = 'button'
      button.setAttribute('aria-label', name)
      return { button, image: picture(button, src, {}) }
    }
    const home = (mine.button = top('홈', HOME, 34, 123, 126).button)
    home.onclick = () => { if (!mine.ending && !mine.asking) askLeave(mine) }
    // 물을 때 바로 뜨도록 그림을 미리 받는다
    void ask()
    const sound = top('음악', MUSIC, 1032, 132, 134)
    const dress = () => {
      sound.image.src = music() ? MUSIC : MUSIC_OFF
      sound.button.setAttribute('aria-pressed', String(music()))
    }
    dress()
    sound.button.onclick = () => {
      toggleMusic()
      dress()
    }
    // 좌우 골판지 띠는 넘어가지 않고 그대로 있다
    picture(mine.root, FRAME, { left: 0, top: 0, width: 1194, height: 834, zIndex: 20 }, 'kl-frame')
    Object.assign(mine, { say, hop })
    mine.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN, easing: 'ease-out' })
    void play(say, ready.signal, hop)
  }

  return {
    /** 그림을 미리 받아 둔다 */
    prepare() {
      if (files.length) return
      files = [...FILES, ...SKETCH_FILES].map((src) => Object.assign(new Image(), { src }))
    },
    active: () => !!run,
    /** 아직 준비를 기다리는 중인지. 이때는 뒤의 화면이 스스로 넘어가지 않게 한다 */
    waiting: () => !!run && !run.opened,
    /** 기다리기 시작한다. 바로 누르기를 막고, 오래 걸리면 창을 띄운다. now면 바로 띄운다. quit은 나가기를 물어 "그만 볼래!"를 눌렀을 때 하는 일 */
    begin(kind: LoadingKind, quit: () => void, { now = false, cover }: { now?: boolean; cover?: Element } = {}) {
      this.prepare()
      if (run?.kind === kind && !run.ending) run.quit = quit
      else {
        if (run) void clear(run, 0)
        const root = box(stage, 'kl-root')
        // 창에서 누른 것이 뒤의 화면에 닿지 않게 한다
        for (const type of ['pointerdown', 'click']) root.addEventListener(type, (e) => e.stopPropagation())
        const mine: Run = { kind, root, quit, ready: new AbortController(), closed: new AbortController(), ending: false, cover }
        run = mine
        shut(true, root)
        mine.timer = setTimeout(show, LATE_MS, mine)
      }
      if (now) show(run!)
    },
    /** 준비가 끝났다. 창이 보이면 다 됐다고 말하고, 뒤의 화면을 바꿔도 될 때 true로 풀린다. 그 사이에 창을 닫았으면 false */
    async finish(): Promise<boolean> {
      const mine = run
      if (mine?.asking) await mine.asking
      if (!mine || run !== mine || mine.ending) return false
      clearTimeout(mine.timer)
      mine.ending = true
      if (mine.shownAt === undefined) return (mine.opened = true)
      const words = DONE[mine.kind]
      if (!words) await rest(HOLD_MS - (performance.now() - mine.shownAt), mine.closed.signal)
      mine.button!.disabled = true
      mine.ready.abort()
      if (words) {
        mine.say!(words)
        mine.hop!()
        await rest(DONE_MS - UNDER_MS, mine.closed.signal)
      }
      mine.opened = true
      return run === mine
    },
    /** 뒤의 화면이 넘어가는 종이에 가려 있는 시간(ms). 일어서는 조각은 이만큼 기다린다. 창 없이 넘어가면 0 */
    lead: () => (!run?.opened || !run.window || run.kind === 'fetch' ? 0 : UNDER_MS + (TURNS.includes(run.kind) ? TURN_MS * RISE : 0)),
    /** 창이 떠 있고, 다 되면 책장처럼 넘어가는지 */
    turns: () => !!run?.window && TURNS.includes(run.kind),
    /** 바뀐 화면을 드러낸다. still은 층 밖에서 그리는 배경을 대신할 그림이고, 책장처럼 넘어갈 때만 부른다 */
    async leave(still: () => Promise<HTMLElement | null> = async () => null) {
      const mine = run
      if (!mine) return
      const { root, window, closed } = mine
      const picture = this.turns() ? still() : null
      // 뒤의 화면이 다 나타날 때까지 가리고 있는다
      if (window && mine.kind !== 'fetch') await rest(UNDER_MS, closed.signal)
      const back = await picture
      if (closed.signal.aborted) return
      if (window && TURNS.includes(mine.kind)) {
        const { background } = getComputedStyle(views)
        const next = Object.assign(document.createElement('div'), { className: 'kl-next' })
        next.style.background = background
        if (back) next.append(back)
        next.append(snap(views, true))
        await turnPage(root, window, [next], closed.signal)
        return clear(mine, 0)
      }
      return clear(mine, FADE_OUT)
    },
    /** 준비되지 않은 채 닫는다 (나가기, 다시 묻기, 오류) */
    close() { if (run) void clear(run, FADE_OUT) },
    dispose() { if (run) void clear(run, 0) },
  }
}
