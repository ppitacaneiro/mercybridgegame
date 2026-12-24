import { describe, expect, it } from 'vitest'
import { BridgeTraffic } from '../../src/scenes/BridgeTraffic'

describe('bridge traffic', () => {
  it('resets the seasonal pedestrians and vehicles for a new run', () => {
    const traffic = new BridgeTraffic()
    traffic.reset(false)
    expect(traffic.pedestrians[0].kind).toBe('jevi')
    expect(traffic.cars).toHaveLength(6)

    traffic.pedestrians[0].defeated = true
    traffic.reset(true)
    expect(traffic.pedestrians[0].kind).toBe('señor')
    expect(traffic.pedestrians[0].defeated).toBe(false)
    expect(traffic.cars).toHaveLength(6)
  })

  it('holds approaching cars at an active crossing with space between them', () => {
    const traffic = new BridgeTraffic()
    traffic.reset(false)
    traffic.update(1, 50, 0)

    expect(traffic.cars[1].z).toBe(61)
    expect(traffic.cars[2].z).toBe(92)
  })
})
