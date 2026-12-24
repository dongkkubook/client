import { useEffect, useRef, useState } from 'react'
import { createStage, type StageScene } from '../../stage-engine/stage'

type Stage = ReturnType<typeof createStage>

export default function PaperStage({ scene, paused = false }: { scene: StageScene; paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = canvas?.parentElement
    if (!canvas || !container) return

    let stage: Stage
    try {
      stage = createStage(canvas)
    } catch {
      setUnavailable(true)
      return
    }
    setUnavailable(false)
    stageRef.current = stage

    const resize = () => {
      const { clientWidth, clientHeight } = container
      if (clientWidth > 0 && clientHeight > 0) stage.resize(clientWidth, clientHeight)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(container)

    return () => {
      observer.disconnect()
      stageRef.current = null
      stage.dispose()
    }
  }, [])

  // 장면 효과보다 앞에 선언해 처음부터 멈춘 경우에도 loadScene 전에 적용된다
  useEffect(() => {
    if (paused) stageRef.current?.pauseLoop()
    else stageRef.current?.resumeLoop()
  }, [paused])

  // 마운트 효과보다 뒤에 선언해 resize가 loadScene보다 먼저 호출된다
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    let stale = false
    setFailed(false)
    stage.loadScene(scene).then(
      // 장면 교체·해제로 재생이 중단되는 것은 정상 흐름이다
      () => { if (!stale) stage.playAction().catch(() => {}) },
      () => { if (!stale) setFailed(true) },
    )
    return () => {
      stale = true
    }
  }, [scene])

  return (
    <div className="relative grow">
      <canvas ref={canvasRef} className="absolute inset-0 block size-full" aria-hidden="true" />
      {unavailable && <p className="relative" role="status">이 브라우저에서 동화 무대를 열 수 없어요.</p>}
      {failed && <p className="relative" role="status">그림을 불러오지 못했어요.</p>}
    </div>
  )
}
