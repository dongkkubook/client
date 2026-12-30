export type Destination = { screen: 'W-20' | 'W-20A' } | { screen: 'W-21'; childId: string }

export function childDestination(ids: readonly string[], previous?: string): Destination {
  if (!ids.length) return { screen: 'W-20' }
  if (ids.length === 1) return { screen: 'W-21', childId: ids[0] }
  if (previous && ids.includes(previous)) return { screen: 'W-21', childId: previous }
  return { screen: 'W-20A' }
}
