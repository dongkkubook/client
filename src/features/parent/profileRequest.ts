// 프로필 목록과 안전 설정은 요청이 응답하지 않아도 다시 시도할 수 있어야 한다.
const REQUEST_TIMEOUT_MS = 9000

export async function profileRequest<T>(signal: AbortSignal, run: (signal: AbortSignal) => Promise<T>) {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS)
  const request = AbortSignal.any([signal, timeout.signal])
  try {
    request.throwIfAborted()
    return await Promise.race([
      run(request),
      new Promise<never>((_, reject) => request.addEventListener('abort', () => reject(request.reason), { once: true })),
    ])
  } finally {
    clearTimeout(timer)
  }
}
