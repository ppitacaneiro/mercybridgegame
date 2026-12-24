import { BRIDGE_LENGTH, ROAD_EDGE } from '../bridgeRules'
import type { Vehicle } from './gameTypes'

export const PEDESTRIAN_GAP = 10
export const RUN_LIMIT_MS = 60_000
export const PEDESTRIAN_STOP_MS = 2_000
export const PEDESTRIAN_CONTACT_DEPTH = 0.85
export const PEDESTRIAN_CONTACT_WIDTH = 0.56
export const BRIDGE_SWING_REACH = 5.5
export const ink = '#18243e'
export const cream = '#fff3ce'
export const PAVEMENT_EDGE = 2.75
export const PEDESTRIAN_INNER_LANE = ROAD_EDGE + 0.2
export const PLAYER_DEPTH = 0.15
export const START_DISTANCE = -7
export const START_LANE = -2.25
export const GATE_SIDEWALK_Y = 258
export const GATE_CURB_Y = 271
export const GATE_ARCH_CENTER = 240
export const GATE_ARCH_HALF_WIDTH = 27
export const GATE_GUARD_Y = 180
// At this position the player's feet are on the far sidewalk, in front of the arch.
export const GATE_BLOCK_Y = 174
export const GATE_GUARD_OFFSETS = [-24, -8, 8, 24] as const
export const GATE_GUARD_FEET_Y = GATE_GUARD_Y + 7
export const GATE_SHOVE_LANDING_Y = 196
export const GATE_SHOVE_SPEED = 120
export const GATE_SHOVE_RECOVERY_SECONDS = 1
export const GATE_GUARD_CONTACT_WIDTH = 14
export const GATE_GUARD_CONTACT_DEPTH = 6
export const SENOR_LINES = [
  ['¡Ollo co Nordés!', 'Hoxe sopra que leva ata os pensamentos.'],
  ['Este vento vén do nordeste.', 'Agarra ben o paraugas, rapaz.'],
  ['Co Nordés, ata a ría se encrespa.', 'Vai amodo pola ponte.'],
] as const

export const BRIDGE_EXIT_CARS: readonly { arrivalDistance: number; car: Vehicle }[] = [
  {
    arrivalDistance: BRIDGE_LENGTH - 29,
    car: { z: BRIDGE_LENGTH - 14, lane: .78, speed: -5, color: '#73b5bd', kind: 'car' },
  },
  {
    arrivalDistance: BRIDGE_LENGTH - 18,
    car: { z: BRIDGE_LENGTH - 2, lane: -.78, speed: -5, color: '#e8a65a', kind: 'car' },
  },
  {
    arrivalDistance: BRIDGE_LENGTH - 10,
    car: { z: BRIDGE_LENGTH - .5, lane: .78, speed: -5, color: '#f7ca70', kind: 'car' },
  },
]

export function pedestrianLane(side: number, z: number, sway: number) {
  return side * (PEDESTRIAN_INNER_LANE + sway * (0.5 + 0.5 * Math.sin(z * 0.35 + side)))
}

export function celebrationHop(elapsed: number, height: number) {
  const progress = Math.min(1, (elapsed % 680) / 420)
  return Math.round(4 * height * progress * (1 - progress))
}

