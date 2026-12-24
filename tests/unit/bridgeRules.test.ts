import { describe, expect, it } from 'vitest'
import { advanceBridge, BRIDGE_CROSSINGS, BRIDGE_LENGTH } from '../../src/bridgeRules'

describe('bridge crossings', () => {
  it('stops the player at a crossing on the closed side', () => {
    const crossing = BRIDGE_CROSSINGS[0]
    expect(advanceBridge(50, -2.25, 15, 1, crossing)).toEqual({ distance: crossing.z, crossed: false })
    expect(advanceBridge(crossing.z, -2.25, 15, 1, crossing)).toEqual({ distance: crossing.z, crossed: false })
  })

  it('lets the player pass and unlocks the next crossing only after clearance', () => {
    const crossing = BRIDGE_CROSSINGS[0]
    expect(advanceBridge(53, 2.25, 15, 0.5, crossing)).toEqual({ distance: 60.5, crossed: false })
    expect(advanceBridge(53, 2.25, 15, 0.6, crossing)).toEqual({ distance: 62, crossed: true })
  })

  it('reverses the open side at the second crossing', () => {
    const crossing = BRIDGE_CROSSINGS[1]
    expect(advanceBridge(115, 2.25, 15, 1, crossing).distance).toBe(117)
    expect(advanceBridge(115, -2.25, 15, 1, crossing)).toEqual({ distance: 130, crossed: true })
  })

  it('never advances beyond the bridge exit', () => {
    expect(advanceBridge(BRIDGE_LENGTH - 1, 0, 15, 1)).toEqual({ distance: BRIDGE_LENGTH, crossed: false })
  })
})
