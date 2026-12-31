/** 다 읽었다는 소식이 오지 않는 기기에서도 이만큼(ms) 지나면 다 읽은 것으로 본다 */
const MOST_MS = 6000

/** 다 읽으면 true로, 읽을 수 없으면 바로 false로 끝난다. 화면을 떠난 뒤 재생 실패가 늦게 와도 다시 읽지 않는다. */
export const readConfirmation = (text: string, url: string | null, signal: AbortSignal) => new Promise<boolean>((done) => {
  const end = () => done(true)
  const late = setTimeout(end, MOST_MS)
  signal.addEventListener('abort', () => { clearTimeout(late); end() }, { once: true })
  const speak = () => {
    if (signal.aborted || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return done(false)
    const line = new SpeechSynthesisUtterance(text)
    line.lang = 'ko-KR'
    line.onend = end
    line.onerror = () => done(false)
    signal.addEventListener('abort', () => speechSynthesis.cancel(), { once: true })
    speechSynthesis.speak(line)
  }
  if (!url || !URL.canParse(url) || new URL(url).protocol !== 'https:') return speak()
  const audio = new Audio(url)
  audio.onended = end
  signal.addEventListener('abort', () => audio.pause(), { once: true })
  void audio.play().catch(speak)
})
