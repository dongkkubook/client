import type { ReactNode } from 'react'

export interface StageEngineSlotProps {
  sceneId: string
  onStageInteract?: (sceneId: string) => void
  children?: ReactNode
}

export function StageEngineSlot({ sceneId, onStageInteract, children }: StageEngineSlotProps) {
  return (
    <div data-testid="stage-engine-slot" data-scene-id={sceneId}>
      {children}
      <button type="button" data-testid="stage-engine-interact" onClick={() => onStageInteract?.(sceneId)}>
        무대 상호작용
      </button>
    </div>
  )
}

export interface CanvasEngineSlotProps {
  screenId: string
  onDrawingComplete?: (screenId: string) => void
  children?: ReactNode
}

export function CanvasEngineSlot({ screenId, onDrawingComplete, children }: CanvasEngineSlotProps) {
  return (
    <div data-testid="canvas-engine-slot" data-screen-id={screenId}>
      {children}
      <button type="button" data-testid="canvas-engine-complete" onClick={() => onDrawingComplete?.(screenId)}>
        그리기 완료
      </button>
    </div>
  )
}
