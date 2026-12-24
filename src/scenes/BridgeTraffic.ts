import { BRIDGE_CROSSINGS, BRIDGE_LENGTH } from '../bridgeRules'
import type { Pedestrian, Vehicle } from './gameTypes'
import { BRIDGE_EXIT_CARS, PEDESTRIAN_GAP, pedestrianLane } from './gameConstants'

export class BridgeTraffic {
  cars: Vehicle[] = []
  pedestrians: Pedestrian[] = []
  private waitingPedestrians: Pedestrian[] = []
  private nextBridgeExitCar = 0

  update(dt: number, distance: number, nextCrossing: number) {
    this.moveBridgeCars(dt, distance, nextCrossing)
    for (let index = this.cars.length - 1; index >= 0; index--) {
      const car = this.cars[index]
      if (car.z >= distance - 8) continue
      const preferredZ = distance + 44 + Math.random() * 82
      const respawnZ = this.bridgeCarRespawnZ(preferredZ, distance)
      if (respawnZ === null) this.cars.splice(index, 1)
      else car.z = respawnZ
    }
    this.spawnBridgeExitCar(distance)
    this.updateBridgePedestrians(dt, distance)
  }

  reset(winter: boolean) {
    this.waitingPedestrians = []
    this.nextBridgeExitCar = 0
    const kinds: readonly Pedestrian['kind'][] = winter
      ? ['señor', 'señora', 'señora', 'señor', 'señor', 'señora', 'señora', 'señor']
      : ['jevi', 'madrileño', 'madrileño', 'jevi', 'jevi', 'madrileño', 'madrileño', 'jevi']
    this.pedestrians = kinds.map((kind, index) => {
      const z = (index + 1) * PEDESTRIAN_GAP
      const side = index % 2 === 0 ? -1 : 1
      // Some walkers keep closer to the curb on each sidewalk.
      const sway = index % 4 < 2 ? 0.06 : 0.38
      return {
        z,
        lane: pedestrianLane(side, z, sway),
        speed: 3,
        sway,
        kind,
        defeated: false,
        bumped: false,
      }
    })
    this.cars = [
      { z: 42, lane: -0.78, speed: -6, color: '#e85b49', kind: 'car' },
      { z: 65, lane: 0.78, speed: -5, color: '#ed8b48', kind: 'truck' },
      { z: 100, lane: 0.78, speed: -8, color: '#f7ca70', kind: 'car' },
      { z: 137, lane: -0.78, speed: -7, color: '#7ac1c4', kind: 'car' },
      { z: 162, lane: 0.78, speed: -9, color: '#e85b49', kind: 'car' },
      { z: 21, lane: .78, speed: -5, color: '#86a8b8', kind: 'car' },
    ]
  }

  private bridgeCarRespawnZ(preferredZ: number, distance: number) {
    const nearestZ = distance + 22
    const gap = 14
    let z = Math.min(preferredZ, BRIDGE_LENGTH - 6)
    while (z >= nearestZ) {
      const neighbour = this.cars.find(car => Math.abs(car.z - z) < gap)
      if (!neighbour) return z
      z = neighbour.z - gap - 1
    }
    return null
  }

  private spawnBridgeExitCar(distance: number) {
    const arrival = BRIDGE_EXIT_CARS[this.nextBridgeExitCar]
    if (!arrival || distance < arrival.arrivalDistance) return

    // Let traffic already on the bridge pass before adding another car here.
    if (arrival.car.z < distance + 8) {
      this.nextBridgeExitCar++
    } else if (this.cars.every(car => Math.abs(car.z - arrival.car.z) >= 12)) {
      this.cars.push({ ...arrival.car })
      this.nextBridgeExitCar++
    }
  }

  private moveBridgeCars(dt: number, distance: number, nextCrossing: number) {
    const crossing = BRIDGE_CROSSINGS[nextCrossing]
    if (!crossing || distance < crossing.z - 7) {
      for (const car of this.cars) car.z += car.speed * dt
      return
    }

    // Cars that have passed the stop line clear the crossing first.
    const stopLine = crossing.z + 7
    const laneStops = new Map<number, number>()
    for (const car of [...this.cars].sort((a, b) => a.z - b.z)) {
      if (car.z < stopLine) {
        car.z += car.speed * dt
        continue
      }
      const laneStop = laneStops.get(car.lane) ?? stopLine
      car.z = Math.min(car.z, Math.max(laneStop, car.z + car.speed * dt))
      laneStops.set(car.lane, car.z + 8)
    }
  }

  private updateBridgePedestrians(dt: number, distance: number) {
    for (const pedestrian of this.pedestrians) {
      pedestrian.z -= pedestrian.speed * dt
    }

    // At the same walking speed, the initial order carries through each pass.
    while (this.pedestrians.length && this.pedestrians[0].z < distance - 6) {
      this.waitingPedestrians.push(this.pedestrians.shift()!)
    }

    // Near the end, wait until there is room for the next arrival.
    const nearExit = distance >= BRIDGE_LENGTH - 28
    const clearance = nearExit ? 8 : 14
    const lastSpawnZ = BRIDGE_LENGTH - (nearExit ? 2 : 6)
    const tail = this.pedestrians.at(-1)
    let nextZ = Math.max(distance + clearance, (tail?.z ?? -Infinity) + PEDESTRIAN_GAP)
    while (this.waitingPedestrians.length && nextZ <= lastSpawnZ) {
      const pedestrian = this.waitingPedestrians.shift()!
      pedestrian.z = nextZ
      pedestrian.defeated = false
      pedestrian.bumped = false
      this.pedestrians.push(pedestrian)
      nextZ += PEDESTRIAN_GAP
    }

    for (const pedestrian of this.pedestrians) {
      pedestrian.lane = pedestrianLane(Math.sign(pedestrian.lane), pedestrian.z, pedestrian.sway)
    }
  }

}
