export const BRIDGE_LENGTH = 180
export const BRIDGE_CROSSINGS = [{ z: 54, closedSide: -1 }, { z: 117, closedSide: 1 }] as const
export const ROAD_EDGE = 1.56

export const CROSSING_CLEARANCE = 8

export function advanceBridge(
  distance: number,
  lane: number,
  speed: number,
  dt: number,
  crossing?: { z: number; closedSide: number },
) {
  const onOpenSide = crossing !== undefined && lane * -crossing.closedSide >= ROAD_EDGE + 0.16
  const limit = crossing && !onOpenSide ? Math.max(distance, crossing.z) : BRIDGE_LENGTH
  const nextDistance = Math.min(limit, distance + dt * speed)
  return {
    distance: nextDistance,
    crossed: Boolean(crossing && onOpenSide && nextDistance >= crossing.z + CROSSING_CLEARANCE),
  }
}
