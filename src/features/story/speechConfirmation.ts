/** 화면을 떠난 뒤 재생 실패가 늦게 와도 다시 읽지 않는다. */
export function readConfirmation(text: string, url: string | null, signal: AbortSignal) {
  const speak = () => {
    if (signal.aborted || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return
    const line = new SpeechSynthesisUtterance(text)
    line.lang = 'ko-KR'
    signal.addEventListener('abort', () => speechSynthesis.cancel(), { once: true })
    speechSynthesis.speak(line)
  }
  if (!url || !URL.canParse(url) || new URL(url).protocol !== 'https:') return speak()
  const audio = new Audio(url)
  signal.addEventListener('abort', () => audio.pause(), { once: true })
  void audio.play().catch(speak)
}
