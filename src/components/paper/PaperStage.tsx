import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createStage, type StageScene } from '../../stage-engine/stage'

type Stage = ReturnType<typeof createStage>

type PaperStageProps = {
  scene: StageScene
  paused?: boolean
  /** 장면의 첫 모습을 그린 직후, 장면마다 한 번 */
  onReady?: () => void
  /** 마지막 자세를 그린 직후. 움직임이 없는 장면은 onReady 바로 다음 */
  onEnd?: () => void
  /** 그림을 불러오지 못했거나 기기에서 무대를 열 수 없을 때 */
  onError?: () => void
}

export default function PaperStage({ scene, paused = false, onReady, onEnd, onError }: PaperStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [failed, setFailed] = useState(false)
  // 부모가 알림 함수를 새로 만들어 넘겨도 장면을 다시 불러오지 않는다
  const ready = useEffectEvent(() => onReady?.())
  const end = useEffectEvent(() => onEnd?.())
  const error = useEffectEvent(() => onError?.())

  useEffect(() => {
    const canvas = canvasRef.current
    const container = canvas?.parentElement
    if (!canvas || !container) return

    let stage: Stage
    try {
      stage = createStage(canvas)
    } catch {
      setUnavailable(true)
      error()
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
      () => {
        if (stale) return
        ready()
        // 장면 교체·해제로 재생이 중단되는 것은 정상 흐름이다
        stage.playAction().then(() => { if (!stale) end() }, () => {})
      },
      () => {
        if (stale) return
        setFailed(true)
        error()
      },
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
