export type Vehicle = { z: number; lane: number; speed: number; color: string; kind: 'car' | 'truck' }
export type Pedestrian = { z: number; lane: number; speed: number; sway: number; kind: 'jevi' | 'madrileño' | 'señor' | 'señora'; defeated: boolean; bumped: boolean }
export type Explosion = { z: number; lane: number; timer: number }
export type Season = 'summer' | 'winter'
export type Phase = 'intro' | 'bridge' | 'gate' | 'complete'
export type GateEnemy = { x: number; defeated: boolean; hitTimer: number; photoTimer: number }
export type GateVehicle = { x: number; y: number; speed: number; width: number; color: string }
