import { useEffect, useRef, useState } from 'react'
import { createStage } from '../../stage-engine/stage'

export default function PaperStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = canvas?.parentElement
    if (!canvas || !container) return

    let stage: ReturnType<typeof createStage>
    try {
      stage = createStage(canvas)
    } catch {
      setUnavailable(true)
      return
    }
    setUnavailable(false)

    const resize = () => {
      const { clientWidth, clientHeight } = container
      if (clientWidth > 0 && clientHeight > 0) stage.resize(clientWidth, clientHeight)
    }

    resize()
    stage.loadScene()
    const observer = new ResizeObserver(resize)
    observer.observe(container)

    return () => {
      observer.disconnect()
      stage.disposeScene()
    }
  }, [])

  return (
    <div className="relative grow">
      <canvas ref={canvasRef} className="absolute inset-0 block size-full" aria-hidden="true" />
      {unavailable && <p className="relative" role="status">이 브라우저에서 동화 무대를 열 수 없어요.</p>}
    </div>
  )
}
