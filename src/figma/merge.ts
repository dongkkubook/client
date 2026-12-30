import type { Flow, FlowFile, FlowPatch, ScreensFile, ScreensPatch } from '../screen-player/types'

// Figma에서 다시 뽑아도 손으로 고친 것이 남도록 *.patch.json에 따로 두고 읽을 때 합친다. 원본은 바꾸지 않는다.
type Warn = (text: string) => void

export function mergeScreens(file: ScreensFile, patch: ScreensPatch, warn: Warn = console.warn): ScreensFile {
  const merged = structuredClone(file)
  for (const [screenId, byName] of Object.entries(patch.move ?? {})) {
    for (const [name, value] of Object.entries(byName)) {
      const layers = (merged.screens[screenId]?.layers ?? []).filter((layer) => layer.n === name)
      if (!layers.length) warn(`screens.patch가 가리키는 층이 없음: ${screenId} ${name}`)
      for (const layer of layers) Object.assign(layer, value)
    }
  }
  for (const [screenId, names] of Object.entries(patch.hide ?? {})) {
    const screen = merged.screens[screenId]
    for (const name of names) {
      if (!screen?.layers.some((layer) => layer.n === name)) warn(`screens.patch가 가리키는 층이 없음: ${screenId} ${name}`)
    }
    if (screen) screen.layers = screen.layers.filter((layer) => !names.includes(layer.n))
  }
  return merged
}

export function mergeFlow(file: FlowFile, patch: FlowPatch, warn: Warn = console.warn): Flow {
  const flow: Flow = { ...structuredClone(file), start: patch.start }
  for (const [screenId, nodes] of Object.entries(patch.replace ?? {})) {
    for (const [nodeId, on] of Object.entries(nodes)) {
      const hot = flow.screens[screenId]?.hots.find((h) => h.id === nodeId)
      if (hot) hot.on = on
      else warn(`flow.patch가 가리키는 노드가 없음: ${screenId} ${nodeId}`)
    }
  }
  for (const [screenId, boxes] of Object.entries(patch.box ?? {})) {
    for (const [nodeId, box] of Object.entries(boxes)) {
      const hot = flow.screens[screenId]?.hots.find((h) => h.id === nodeId)
      if (hot) hot.box = box
      else warn(`flow.patch가 가리키는 노드가 없음: ${screenId} ${nodeId}`)
    }
  }
  for (const [screenId, hots] of Object.entries(patch.add ?? {})) {
    const screen = flow.screens[screenId]
    if (screen) screen.hots.push(...structuredClone(hots))
    else warn(`flow.patch가 가리키는 화면이 없음: ${screenId}`)
  }
  return flow
}
