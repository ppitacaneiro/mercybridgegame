import Phaser from 'phaser'

import { ArcadeAudio } from '../ArcadeAudio'

const BRIDGE_LENGTH = 180
const BRIDGE_CROSSINGS = [{ z: 54, closedSide: -1 }, { z: 117, closedSide: 1 }] as const
const CROSSING_CLEARANCE = 8
const PEDESTRIAN_GAP = 10
const RUN_LIMIT_MS = 60_000
const PEDESTRIAN_STOP_MS = 2_000
const PEDESTRIAN_CONTACT_DEPTH = 0.85
const PEDESTRIAN_CONTACT_WIDTH = 0.56
const BRIDGE_SWING_REACH = 5.5
const ink = '#18243e'
const cream = '#fff3ce'
const ROAD_EDGE = 1.56
const PAVEMENT_EDGE = 2.75
const PEDESTRIAN_INNER_LANE = ROAD_EDGE + 0.2
const PLAYER_DEPTH = 0.15
const START_DISTANCE = -7
const START_LANE = -2.25
const GATE_SIDEWALK_Y = 258
const GATE_CURB_Y = 271
const GATE_ARCH_CENTER = 240
const GATE_ARCH_HALF_WIDTH = 27
const GATE_GUARD_Y = 180
// At this position the player's feet are on the far sidewalk, in front of the arch.
const GATE_BLOCK_Y = 174
const GATE_GUARD_OFFSETS = [-24, -8, 8, 24] as const
const GATE_GUARD_FEET_Y = GATE_GUARD_Y + 7
const GATE_SHOVE_LANDING_Y = 196
const GATE_SHOVE_SPEED = 120
const GATE_SHOVE_RECOVERY_SECONDS = 1
const GATE_GUARD_CONTACT_WIDTH = 14
const GATE_GUARD_CONTACT_DEPTH = 6
const menuSound = new Phaser.Geom.Rectangle(350, 5, 124, 22)
const summerChoice = new Phaser.Geom.Rectangle(26, 232, 204, 58)
const winterChoice = new Phaser.Geom.Rectangle(250, 232, 204, 58)
const introBack = new Phaser.Geom.Rectangle(22, 278, 166, 34)
const introPlay = new Phaser.Geom.Rectangle(204, 278, 254, 34)
type Vehicle = { z: number; lane: number; speed: number; color: string; kind: 'car' | 'truck' }
type Pedestrian = { z: number; lane: number; speed: number; sway: number; kind: 'jevi' | 'madrileño' | 'señor' | 'señora'; defeated: boolean; bumped: boolean }
type Explosion = { z: number; lane: number; timer: number }
type Season = 'summer' | 'winter'
type Phase = 'intro' | 'bridge' | 'gate' | 'complete'
type GateEnemy = { x: number; defeated: boolean; hitTimer: number; photoTimer: number }
type GateVehicle = { x: number; y: number; speed: number; width: number; color: string }

const SENOR_LINES = [
  ['¡Ollo co Nordés!', 'Hoxe sopra que leva ata os pensamentos.'],
  ['Este vento vén do nordeste.', 'Agarra ben o paraugas, rapaz.'],
  ['Co Nordés, ata a ría se encrespa.', 'Vai amodo pola ponte.'],
] as const

const BRIDGE_EXIT_CARS: readonly { arrivalDistance: number; car: Vehicle }[] = [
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

function pedestrianLane(side: number, z: number, sway: number) {
  return side * (PEDESTRIAN_INNER_LANE + sway * (0.5 + 0.5 * Math.sin(z * 0.35 + side)))
}

function celebrationHop(elapsed: number, height: number) {
  const progress = Math.min(1, (elapsed % 680) / 420)
  return Math.round(4 * height * progress * (1 - progress))
}

export class BootScene extends Phaser.Scene {
  private audio = new ArcadeAudio()
  private season: Season | null = null
  private phase: Phase = 'bridge'
  private gateX = 380
  private gateY = GATE_SIDEWALK_Y
  private gateTargetX: number | null = null
  private gateTargetY: number | null = null
  private gateWaitForUpRelease = false
  private gateShoveRemaining = 0
  private gateShoveCooldown = 0
  private gateEnemies: GateEnemy[] = []
  private gateBonusAwarded = false
  private gateTraffic: GateVehicle[] = []
  private plazaArrivalTime = 0
  private surface!: Phaser.Textures.CanvasTexture
  private keys!: Phaser.Types.Input.Keyboard.CursorKeys
  private mobileLeft = false
  private mobileRight = false
  private mobileForward = false
  private mobileBack = false
  private distance = START_DISTANCE
  private lane = START_LANE
  private nextCrossing = 0
  private running = false
  private travel = 0
  private started = false
  private lives = 5
  private remainingMs = RUN_LIMIT_MS
  private invulnerable = 0
  private impactTimer = 0
  private impactMessage = ''
  private score = 0
  private heavyHits = 0
  private fodechinchoHits = 0
  private senoresMet = 0
  private senorasMet = 0
  private pedestrianStopMs = 0
  private pedestrianDialogue: { speaker: string; lines: readonly string[] } | null = null
  private swingTimer = 0
  private swingCooldown = 0
  private bridgeSwingPending = false
  private pointsTimer = 0
  private pointsEarned = 0
  private explosions: Explosion[] = []
  private pedestrians: Pedestrian[] = []
  private waitingPedestrians: Pedestrian[] = []
  private nextBridgeExitCar = 0
  private cars: Vehicle[] = []

  preload() {
    this.load.image('intro-bridge', new URL('../assets/puente-misericordia-arcade.png', import.meta.url).href)
  }

  create() {
    this.surface = this.textures.createCanvas('view', 480, 320)!
    this.add.image(0, 0, 'view').setOrigin(0)
    this.keys = this.input.keyboard!.createCursorKeys()
    const startRun = () => {
      this.resetRun()
      this.started = this.running = true
      this.audio.start()
    }
    const chooseSeason = (season: Season) => {
      this.season = season
      const attackButton=document.querySelector<HTMLButtonElement>('#touch-controls button[data-action="bat"]')
      if(attackButton) {
        attackButton.textContent=season==='winter'?'PARAGUAS':'BATE'
        attackButton.setAttribute('aria-label',season==='winter'?'Golpear con el paraguas':'Golpear con el bate')
      }
      this.phase = 'intro'
      this.running = false
    }
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.season) {
        if (menuSound.contains(pointer.x, pointer.y)) this.audio.toggleMenuMusic()
        else if (summerChoice.contains(pointer.x, pointer.y)) chooseSeason('summer')
        else if (winterChoice.contains(pointer.x, pointer.y)) chooseSeason('winter')
        else this.audio.playMusic()
        return
      }
      if (this.phase === 'intro') {
        if (introPlay.contains(pointer.x, pointer.y)) startRun()
        else if (introBack.contains(pointer.x, pointer.y)) this.season = null
        return
      }
      if (this.phase === 'complete' || this.defeatMessage) {
        startRun()
        return
      }
      if (this.pedestrianDialogue) return
      if (this.phase === 'gate') {
        this.gateTargetX = pointer.x
        this.gateTargetY = pointer.y
        return
      }
      this.started = this.running = true
      this.audio.start()
    })
    const togglePause = () => {
      if (!this.season) return
      if (this.phase === 'intro' || this.phase === 'complete' || this.defeatMessage) {
        startRun()
        return
      }
      if (this.pedestrianDialogue) return
      this.started = true
      this.running = !this.running
      if (this.running) this.audio.start()
    }
    this.input.keyboard!.on('keydown-SPACE', (e: KeyboardEvent) => {
      if (!e.repeat) togglePause()
    })
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.season = null
        this.running = false
      } else if (this.season && this.phase === 'intro' && event.key === 'Enter' && !event.repeat) {
        startRun()
      } else if (!this.season && event.key === '1') chooseSeason('summer')
      else if (!this.season && event.key === '2') chooseSeason('winter')
    })
    this.input.keyboard!.on('keydown-M', (e: KeyboardEvent) => {
      if (e.repeat) return
      if (this.season) this.audio.toggleMute()
      else this.audio.toggleMenuMusic()
    })
    const swingBat = () => {
      if (!this.season || !this.started || !this.running || this.lives === 0 ||
          this.swingCooldown > 0 || this.pedestrianDialogue) return
      this.swingTimer = 0.5
      this.swingCooldown = this.phase === 'gate' ? 0.48 : 0.65
      this.audio.swing()
      if (this.phase === 'gate') {
        let target: GateEnemy | undefined
        let closest = 48
        for (const enemy of this.gateEnemies) {
          if (enemy.defeated) continue
          const distance = Math.hypot(enemy.x - this.gateX, GATE_GUARD_Y - this.gateY)
          if (distance < closest) {
            closest = distance
            target = enemy
          }
        }
        if (target) {
          target.defeated=true
          target.hitTimer=.6
          this.score+=100
          this.pointsEarned=100
          this.pointsTimer=.9
          this.audio.explosion()
          if (this.gateEnemies.every(enemy=>enemy.defeated) && !this.gateBonusAwarded) {
            this.gateBonusAwarded=true
            this.score+=500
            this.pointsEarned=500
            this.pointsTimer=2
          }
        }
        return
      }
      if (this.phase !== 'bridge') return
      this.bridgeSwingPending = true
      this.tryHitBridgePedestrian()
    }
    this.input.keyboard!.on('keydown-X', (e: KeyboardEvent) => {
      if (!e.repeat) swingBat()
    })
    document.querySelectorAll<HTMLButtonElement>('#touch-controls button').forEach(button => {
      const action = button.dataset.action
      button.addEventListener('pointerdown', event => {
        event.preventDefault()
        if (action === 'left' || action === 'right' || action === 'forward' || action === 'back') {
          button.setPointerCapture(event.pointerId)
          if (action === 'left') this.mobileLeft = true
          if (action === 'right') this.mobileRight = true
          if (action === 'forward') this.mobileForward = true
          if (action === 'back') this.mobileBack = true
        }
      })
      button.addEventListener('click', () => {
        if (action === 'bat') swingBat()
        if (action === 'pause') togglePause()
      })
      const release = (event: PointerEvent) => {
        event.preventDefault()
        if (action === 'left') this.mobileLeft = false
        if (action === 'right') this.mobileRight = false
        if (action === 'forward') this.mobileForward = false
        if (action === 'back') this.mobileBack = false
      }
      button.addEventListener('pointerup', release)
      button.addEventListener('pointercancel', release)
      button.addEventListener('lostpointercapture', release)
    })
  }

  private resetRun() {
    this.phase = 'bridge'
    this.distance = START_DISTANCE
    this.lane = START_LANE
    this.nextCrossing = 0
    this.lives = 5
    this.remainingMs = RUN_LIMIT_MS
    this.invulnerable = 0
    this.impactTimer = 0
    this.score = 0
    this.heavyHits = 0
    this.fodechinchoHits = 0
    this.senoresMet = 0
    this.senorasMet = 0
    this.pedestrianStopMs = 0
    this.pedestrianDialogue = null
    this.swingTimer = 0
    this.swingCooldown = 0
    this.bridgeSwingPending = false
    this.pointsTimer = 0
    this.explosions = []
    this.gateX = 380
    this.gateY = GATE_SIDEWALK_Y
    this.gateTargetX = this.gateTargetY = null
    this.gateWaitForUpRelease = false
    this.gateShoveRemaining = 0
    this.gateShoveCooldown = 0
    this.gateEnemies = GATE_GUARD_OFFSETS.map(offset => ({
      x: GATE_ARCH_CENTER + offset, defeated: false, hitTimer: 0, photoTimer: 0,
    }))
    this.gateBonusAwarded = false
    this.gateTraffic = this.season === 'winter' ? [
      { x: -110, y: 126, speed: 85, width: 65, color: '#b89566' },
      { x: 620, y: 159, speed: -95, width: 70, color: '#a67c56' },
      { x: -370, y: 126, speed: 85, width: 65, color: '#c4a06b' },
    ] : [
      { x: -100, y: 126, speed: 100, width: 36, color: '#e85b49' },
      { x: 630, y: 159, speed: -115, width: 38, color: '#73b5bd' },
      { x: -355, y: 126, speed: 100, width: 36, color: '#e8a65a' },
    ]
    this.resetBridgeTraffic()
  }

  private resetBridgeTraffic() {
    this.waitingPedestrians = []
    this.nextBridgeExitCar = 0
    const winter = this.season === 'winter'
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

  private bridgeCarRespawnZ(preferredZ: number) {
    const nearestZ = this.distance + 22
    const gap = 14
    let z = Math.min(preferredZ, BRIDGE_LENGTH - 6)
    while (z >= nearestZ) {
      const neighbour = this.cars.find(car => Math.abs(car.z - z) < gap)
      if (!neighbour) return z
      z = neighbour.z - gap - 1
    }
    return null
  }

  private spawnBridgeExitCar() {
    const arrival = BRIDGE_EXIT_CARS[this.nextBridgeExitCar]
    if (!arrival || this.distance < arrival.arrivalDistance) return

    // Let traffic already on the bridge pass before adding another car here.
    if (arrival.car.z < this.distance + 8) {
      this.nextBridgeExitCar++
    } else if (this.cars.every(car => Math.abs(car.z - arrival.car.z) >= 12)) {
      this.cars.push({ ...arrival.car })
      this.nextBridgeExitCar++
    }
  }

  private moveBridgeCars(dt: number) {
    const crossing = BRIDGE_CROSSINGS[this.nextCrossing]
    if (!crossing || this.distance < crossing.z - 7) {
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

  private updateBridgePedestrians(dt: number) {
    for (const pedestrian of this.pedestrians) {
      pedestrian.z -= pedestrian.speed * dt
    }

    // At the same walking speed, the initial order carries through each pass.
    while (this.pedestrians.length && this.pedestrians[0].z < this.distance - 6) {
      this.waitingPedestrians.push(this.pedestrians.shift()!)
    }

    // Near the end, wait until there is room for the next arrival.
    const nearExit = this.distance >= BRIDGE_LENGTH - 28
    const clearance = nearExit ? 8 : 14
    const lastSpawnZ = BRIDGE_LENGTH - (nearExit ? 2 : 6)
    const tail = this.pedestrians.at(-1)
    let nextZ = Math.max(this.distance + clearance, (tail?.z ?? -Infinity) + PEDESTRIAN_GAP)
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

  private gatePlayerScale() {
    return Phaser.Math.Clamp(.56+(this.gateY-170)*.19/110,.56,.75)
  }

  private gatePlayerFeet() {
    return this.gateY + 29 * this.gatePlayerScale()
  }

  private moveGatePlayer(dt: number, forward: boolean) {
    if (this.gateShoveRemaining > 0) {
      this.gateShoveRemaining = Math.max(0, this.gateShoveRemaining - GATE_SHOVE_SPEED * dt)
      this.gateY = GATE_SHOVE_LANDING_Y - this.gateShoveRemaining
      return
    }
    this.gateShoveCooldown = Math.max(0, this.gateShoveCooldown - dt)

    const previousX = this.gateX
    const previousY = this.gateY
    const keyboardX=Number(this.keys.right.isDown || this.mobileRight)-
      Number(this.keys.left.isDown || this.mobileLeft)
    const keyboardY=Number(this.keys.down.isDown || this.mobileBack)-
      Number(forward && !this.gateWaitForUpRelease)
    if (keyboardX || keyboardY) {
      this.gateTargetX=this.gateTargetY=null
      this.gateX=Phaser.Math.Clamp(this.gateX+keyboardX*95*dt,15,465)
      this.gateY=Phaser.Math.Clamp(this.gateY+keyboardY*95*dt,170,280)
    } else if (this.gateTargetX!==null && this.gateTargetY!==null) {
      const dx=this.gateTargetX-this.gateX
      const dy=this.gateTargetY-this.gatePlayerFeet()
      const distance=Math.hypot(dx,dy)
      if (distance>1) {
        this.gateX+=dx/distance*Math.min(95*dt,distance)
        this.gateY+=dy/distance*Math.min(95*dt,distance)
        this.gateY=Phaser.Math.Clamp(this.gateY,170,280)
      }
    }

    const movingForward = this.gateY < previousY
    const backingAway = this.gateY > previousY
    const fromArchCenter = Math.abs(this.gateX - GATE_ARCH_CENTER)
    if (fromArchCenter <= GATE_ARCH_HALF_WIDTH && this.gateY < GATE_BLOCK_Y &&
        this.gateEnemies.some(enemy => !enemy.defeated)) {
      this.gateY = GATE_BLOCK_Y
      if (this.gateTargetY !== null) this.gateTargetY = this.gatePlayerFeet()
    }

    if (backingAway || this.gateShoveCooldown > 0 ||
        Math.abs(this.gatePlayerFeet() - GATE_GUARD_FEET_Y) > GATE_GUARD_CONTACT_DEPTH) return

    const touchesGuard = this.gateEnemies.some(enemy => {
      const gap = Math.abs(enemy.x - this.gateX)
      return !enemy.defeated && gap <= GATE_GUARD_CONTACT_WIDTH &&
        (movingForward || gap < Math.abs(enemy.x - previousX))
    })
    if (touchesGuard) {
      this.gateShoveRemaining = GATE_SHOVE_LANDING_Y - this.gateY
      this.gateShoveCooldown = GATE_SHOVE_RECOVERY_SECONDS
      this.gateTargetX = this.gateTargetY = null
    }
  }

  private get defeatMessage() {
    if (this.remainingMs === 0) return 'TIEMPO AGOTADO'
    return this.lives === 0 ? 'SIN VIDAS' : null
  }

  private get countdown() {
    const seconds = Math.ceil(this.remainingMs / 1000)
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }

  private get countdownColor() {
    return this.remainingMs <= 10_000 ? '#ff9b9f' : '#ffdb70'
  }

  private hitVehicle(message: string, heavy: boolean, immunity: number) {
    this.lives--
    this.invulnerable = immunity
    this.impactMessage = message
    this.impactTimer = 1
    this.audio.collision(heavy)
    if (this.lives === 0) this.running = false
  }

  private bumpIntoPedestrian(pedestrian: Pedestrian) {
    pedestrian.bumped = true
    this.pedestrianStopMs = PEDESTRIAN_STOP_MS
    if (pedestrian.kind === 'señor') {
      this.pedestrianDialogue = { speaker: 'SEÑOR', lines: SENOR_LINES[this.senoresMet % SENOR_LINES.length] }
      this.senoresMet++
    } else if (pedestrian.kind === 'señora') {
      this.pedestrianDialogue = { speaker: 'SEÑORA', lines: ['Que cadela máis bonita! Toma unha chuche.'] }
      this.senorasMet++
    } else if (pedestrian.kind === 'jevi') {
      this.pedestrianDialogue = { speaker: 'HEAVY', lines: ['¿Cómo se llega hasta el Resu?'] }
    } else {
      this.pedestrianDialogue = { speaker: 'FODECHINCHO', lines: ['¿Dónde ponen tapas gratis?'] }
    }
    this.audio.talk()
  }

  private tryHitBridgePedestrian() {
    // The first half of the swing can connect with one approaching pedestrian.
    if (!this.bridgeSwingPending || this.swingTimer <= .25) return
    const target = this.pedestrians.find(pedestrian => {
      const gap = pedestrian.z - this.distance - PLAYER_DEPTH
      return !pedestrian.defeated && gap >= -PEDESTRIAN_CONTACT_DEPTH &&
        gap <= BRIDGE_SWING_REACH && Math.abs(pedestrian.lane - this.lane) < .72
    })
    if (!target) return

    this.bridgeSwingPending = false
    target.defeated = true
    this.explosions.push({ z: target.z, lane: target.lane, timer: 0.65 })
    this.pointsEarned = target.kind === 'madrileño' ? 150 : 100
    this.score += this.pointsEarned
    if (target.kind === 'jevi') this.heavyHits++
    else if (target.kind === 'madrileño') this.fodechinchoHits++
    else if (target.kind === 'señor') this.senoresMet++
    else this.senorasMet++
    this.pointsTimer = 0.9
    this.audio.explosion()
  }

  private updateFinalApproach(time: number, dt: number) {
    const c=this.surface.context
    const box=(x:number,y:number,w:number,h:number,color:string) => {
      c.fillStyle=color
      c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
    }
    const text=(message:string,x:number,y:number,size:number,color=cream) => {
      c.fillStyle=color
      c.font='bold '+size+'px monospace'
      c.textAlign='center'
      c.fillText(message,x,y)
    }
    const winter=this.season==='winter'
    this.swingTimer=Math.max(0,this.swingTimer-dt)
    this.swingCooldown=Math.max(0,this.swingCooldown-dt)
    this.pointsTimer=Math.max(0,this.pointsTimer-dt)
    for (const enemy of this.gateEnemies) enemy.hitTimer=Math.max(0,enemy.hitTimer-dt)
    if (this.phase==='gate') {
      const forward = this.keys.up.isDown || this.mobileForward
      if (!forward) this.gateWaitForUpRelease=false
      if (this.running && this.lives>0) {
        this.moveGatePlayer(dt, forward)
        for (const vehicle of this.gateTraffic) {
          vehicle.x+=vehicle.speed*dt
          const depth=Phaser.Math.Clamp((vehicle.y-105)/75,0,1)
          const margin=vehicle.width*(.8+depth*1.6)/2+12
          if (vehicle.speed>0 && vehicle.x>480+margin) vehicle.x=-margin
          if (vehicle.speed<0 && vehicle.x< -margin) vehicle.x=480+margin
        }
      }
      this.invulnerable=Math.max(0,this.invulnerable-dt)
      // Compare the player's feet with the traffic's contact point on the street.
      const playerY=this.gatePlayerFeet()
      if (this.running && this.lives>0 && this.invulnerable===0 && playerY<GATE_CURB_Y) {
        for(const vehicle of this.gateTraffic) {
          const depth=Phaser.Math.Clamp((vehicle.y-105)/75,0,1)
          const carScale=.8+depth*1.6
          const vehicleY=190+depth*66+(winter?12.3:8.6)*carScale
          const collisionDepth=(winter?7:5)*carScale+3
          if(Math.abs(playerY-vehicleY)<collisionDepth &&
            Math.abs(this.gateX-vehicle.x)<vehicle.width*carScale/2+5) {
            this.hitVehicle(winter?'¡CHOQUE CON TRONO!':'¡ATROPELLO!',winter,2.8)
            break
          }
        }
      }
      if(this.running && this.lives>0) {
        for(const [index, enemy] of this.gateEnemies.entries()) {
          if(enemy.defeated) continue
          enemy.x = GATE_ARCH_CENTER + GATE_GUARD_OFFSETS[index] + 3 * Math.sin(time * .004 + index)
          enemy.photoTimer+=dt
          if(enemy.photoTimer>1.8) enemy.photoTimer=-.4
        }
      }
      if(this.running && this.gateEnemies.every(enemy=>enemy.defeated) &&
          this.gateY<GATE_BLOCK_Y && Math.abs(this.gateX-GATE_ARCH_CENTER)<=GATE_ARCH_HALF_WIDTH && this.lives>0) {
        this.plazaArrivalTime = time
        this.phase='complete'
        this.running=false
        this.audio.finish()
      }
    }
    this.audio.update(dt,this.running && this.phase!=='complete' && this.lives>0,winter)

    this.drawFinalScene(c,time,winter)
    this.drawRain(c,time)
    if (this.phase === 'gate' && this.gateShoveCooldown > 0) {
      box(173,43,134,25,'#f5ab63')
      box(175,45,130,21,ink)
      text('¡EMPUJÓN!',240,60,14,'#ffd77d')
    }
    if(this.impactTimer>0) {
      box(110,106,260,32,ink)
      text(this.impactMessage+'  -1 VIDA',240,127,15,'#ffbf6e')
    }
    if(this.pointsTimer>0) text(this.gateBonusAwarded?'+500 BONUS':'+'+this.pointsEarned,
      240,220,17,'#ffe178')
    box(0,0,480,34,ink)
    text('PUERTA DE CARLOS V',240,14,14,'#ffcf83')
    text(this.countdown,434,14,14,this.countdownColor)
    text('VIDAS '+this.lives+'   PUNTOS '+this.score+'   '+(winter?'COFRADES ':'EXCURSIÓN ')+
      this.gateEnemies.filter(enemy=>!enemy.defeated).length,240,29,11)
    box(15,295,450,22,ink)
    const defeat = this.defeatMessage
    text(this.phase==='complete'?'¡HAS LLEGADO! · ESPACIO PARA REPETIR':
      defeat?`${defeat} · ESPACIO O TOCA PARA REINTENTAR`:
      this.gateWaitForUpRelease?'SUELTA ↑ Y PÚLSALA CUANDO PUEDAS CRUZAR':
      this.gateEnemies.every(enemy=>enemy.defeated)?
        'PASA BAJO LA PUERTA · BONUS +500':
        (winter?'CRUZA · X PARAGUAS · DERROTA A LOS 4':
          'CRUZA · X BATE · DERROTA A LOS 4'),240,310,11)
    this.surface.refresh()
  }
  private drawFinalScene(c: CanvasRenderingContext2D, time: number, winter: boolean) {
    const box=(x:number,y:number,w:number,h:number,color:string) => {
      c.fillStyle=color
      c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
    }
    const poly=(points: number[][], color: string) => {
      c.fillStyle=color
      c.beginPath()
      c.moveTo(points[0][0],points[0][1])
      for(let i=1;i<points.length;i++) c.lineTo(points[i][0],points[i][1])
      c.closePath()
      c.fill()
    }
    const sky=winter?['#6d8795','#7f979f','#a2afb0']:
      ['#559cce','#76b9d8','#a7d5da']
    sky.forEach((color,i)=>box(0,34+i*22,480,23,color))
    poly([[0,94],[0,78],[24,70],[45,76],[67,61],[91,70],[111,56],
      [137,70],[166,63],[185,77],[226,57],[253,70],[281,61],[318,73],
      [344,57],[367,66],[394,55],[422,67],[447,57],[480,70],[480,94]],
      winter?'#425d62':'#426857')
    poly([[0,106],[0,91],[29,82],[55,91],[80,78],[114,88],[143,76],
      [176,91],[213,75],[242,83],[277,74],[307,88],[338,78],[367,87],
      [405,74],[442,88],[480,76],[480,106]],winter?'#55736c':'#59805a')
    for(let i=0;i<36;i++) {
      const x=(i*67+11)%480
      const y=79+(i*19)%23
      box(x,y,3,7,winter?'#385857':'#345d48')
      box(x-3,y+1,9,3,winter?'#42675f':'#42734f')
    }

    // Galerías acristaladas, tejados de pizarra y fachadas estrechas del paseo.
    const facades=[
      {x:0,w:37,top:101,tint:'#ddd8c9',roof:'#354657',gallery:false},
      {x:37,w:45,top:84,tint:'#eee8d8',roof:'#39495b',gallery:true},
      {x:82,w:50,top:73,tint:'#e6e5db',roof:'#364353',gallery:true},
      {x:132,w:49,top:91,tint:'#ddd5ca',roof:'#4b4951',gallery:true},
      {x:299,w:45,top:89,tint:'#efede2',roof:'#3f4a58',gallery:true},
      {x:344,w:51,top:74,tint:'#e8e7df',roof:'#3b4552',gallery:true},
      {x:395,w:47,top:88,tint:'#ded9ca',roof:'#424551',gallery:true},
      {x:442,w:38,top:80,tint:'#e7e4d8',roof:'#3c4652',gallery:true},
    ]
    for(const building of facades) {
      const {x,w,top,tint,roof,gallery}=building
      box(x+1,top,w-2,180-top,tint)
      box(x+w-4,top+2,3,178-top,'#b4b5ad')
      box(x,top-5,w,5,roof)
      poly([[x+2,top-5],[x+10,top-14],[x+w-11,top-14],[x+w-2,top-5]],roof)
      box(x+7,top-11,w-14,2,'#778087')
      for(let row=0;row<3;row++) {
        const wy=top+8+row*24
        if(wy>152) break
        box(x+3,wy-3,w-7,1,'#b5b4ac')
        const columns=gallery?3:2
        const width=(w-8)/columns
        for(let col=0;col<columns;col++) {
          const wx=x+4+col*width
          box(wx,wy,width-2,17,'#7c9eac')
          box(wx+1,wy+1,width-4,6,winter?'#b8cac8':'#d6e5d7')
          box(wx+1,wy+8,width-4,8,'#607e89')
          box(wx+1,wy+10,Math.max(1,width/3),5,'#9fb5b4')
          box(wx+Math.floor(width/2),wy,1,17,'#f8f3e8')
          box(wx,wy+8,width-2,1,'#f7f1e4')
          box(wx-1,wy+17,width,2,'#faf4e5')
        }
      }
      box(x+2,163,w-5,2,'#aaa9a1')
      for(let col=0;col<2;col++) {
        const wx=x+5+col*(w-8)/2
        box(wx,166,(w-12)/2,12,'#586b6c')
        box(wx+1,167,(w-14)/2,4,'#a4babc')
      }
      box(x,177,w,3,'#8e928c')
    }

    // Sillería, pináculos y escudo de la Puerta de Carlos V.
    box(179,75,122,107,'#454e50')
    box(182,73,116,108,'#a5a598')
    box(184,75,112,105,'#b9b8a8')
    box(187,79,106,98,'#aead9f')
    for(let row=0;row<9;row++) {
      const by=80+row*11
      box(184,by,112,1,row%2?'#8f9189':'#d0cdbb')
      for(let col=0;col<7;col++) {
        const bx=187+col*17+(row%2)*8
        if(bx<294) box(bx,by+2,1,7,'#8e918a')
      }
    }
    for(let i=0;i<115;i++) {
      const x=185+(i*73+Math.floor(i/7)*11)%109
      const y=82+(i*37+Math.floor(i/9)*7)%94
      if(x>214 && x<266 && y>127) continue
      box(x,y,i%5===0?3:1,1,i%3===0?'#d5d0bd':'#8c9088')
    }
    box(176,69,128,5,'#777e78')
    box(178,72,124,3,'#d7d2bd')
    box(184,64,112,6,'#a5a79a')
    box(181,59,118,5,'#bcbbaa')
    for(const x of [190,218,263,289]) {
      box(x-5,57,10,9,'#92978e')
      box(x-3,51,6,8,'#aaa99a')
      poly([[x-3,51],[x,43],[x+3,51]],'#838b84')
      box(x-7,64,14,3,'#d1cbb8')
    }
    for(const x of [204,278]) {
      box(x-3,83,6,13,'#898d84')
      box(x-1,83,2,10,'#4e5a56')
      box(x-4,81,8,2,'#d0cab7')
    }
    box(228,87,24,3,'#777f76')
    poly([[224,94],[240,87],[256,94]],'#d0cabb')
    box(227,95,26,2,'#8b8e84')
    box(232,99,16,19,'#777f78')
    box(234,100,12,16,'#c4c0ac')
    box(239,101,2,12,'#787f75')
    box(236,106,8,2,'#858d82')
    box(229,118,22,3,'#d5d0bc')
    box(222,123,36,2,'#8f9289')

    // Arco con jambas iluminadas y un segundo vano al fondo del paso.
    for(let x=213;x<=267;x++) {
      const nx=(x-240)/27
      const archTop=150-25*Math.sqrt(Math.max(0,1-nx*nx))
      box(x,archTop,1,183-archTop,'#62675f')
    }
    for(let x=217;x<=263;x++) {
      const nx=(x-240)/23
      const archTop=153-23*Math.sqrt(Math.max(0,1-nx*nx))
      box(x,archTop,1,183-archTop,'#343f3e')
    }
    for(let x=222;x<=258;x++) {
      const nx=(x-240)/18
      const archTop=154-18*Math.sqrt(Math.max(0,1-nx*nx))
      box(x,archTop,1,182-archTop,'#1d3036')
    }
    box(231,153,18,29,'#53696a')
    box(234,153,12,22,'#708783')
    box(237,155,6,17,'#b5b9aa')
    poly([[234,183],[246,183],[251,178],[229,178]],'#8f8e7f')
    box(213,148,5,32,'#d1cbbb')
    box(262,148,5,32,'#8b9088')
    for(const x of [210,268]) {
      box(x-5,173,10,7,'#ddd7c3')
      box(x-3,166,6,8,'#a8a99a')
    }

    // Acera opuesta, calzada transversal y acera del jugador.
    box(0,180,480,5,'#8d948c')
    box(0,184,480,7,winter?'#aab0ab':'#c6bba7')
    for(let x=0;x<480;x+=24) box(x,184,1,7,'#8e9189')
    box(0,191,480,2,'#e7d9bb')
    box(0,193,480,74,winter?'#45545e':'#535a60')
    for(let i=0;i<85;i++) {
      const x=(i*79+19)%480
      const y=195+(i*43)%70
      box(x,y,2+(i%3),1,winter?'#56646c':'#666b6b')
    }
    box(0,223,480,2,'#7a7772')
    for(let x=10;x<480;x+=69) box(x,224,38,2,'#e5d9bb')
    box(0,263,480,3,'#3b454c')
    box(0,266,480,5,'#d7c7a8')
    box(0,GATE_CURB_Y,480,6,winter?'#aaaead':'#b9b4a4')
    box(0,277,480,43,winter?'#858f8e':'#c3b9a2')
    for(let x=-15;x<500;x+=43) {
      box(x,287,38,1,winter?'#707f81':'#a39c8b')
      box(x+19,277,1,10,winter?'#747f7e':'#ada593')
    }
    box(0,294,480,1,winter?'#707b7e':'#a39b89')
    for(let x=0;x<480;x+=54) box(x+10,295,1,26,winter?'#747f7e':'#ada593')

    // Los coches usan la misma proyección de profundidad que sus colisiones.
    for(const vehicle of this.gateTraffic) {
      const depth=Phaser.Math.Clamp((vehicle.y-105)/75,0,1)
      const scale=.8+depth*1.6
      const cx=vehicle.x
      const cy=190+depth*66
      const w=vehicle.width*scale
      const h=20*scale
      if(winter) {
        this.drawTrono(c,cx,cy,w,h,time)
        continue
      }
      const x=cx-w/2
      const y=cy-h/2
      const right=vehicle.speed>0
      box(x-3,cy+h*.51,w+6,3,'#343e42')
      box(x+1,y+h*.35,w-2,h*.45,'#1e2b38')
      box(x+2,y+h*.38,w-4,h*.37,vehicle.color)
      poly([[x+w*.19,y+h*.39],[x+w*.28,y+h*.06],
        [x+w*.68,y+h*.06],[x+w*.83,y+h*.39]],'#25384a')
      poly([[x+w*.29,y+h*.12],[x+w*.46,y+h*.12],
        [x+w*.46,y+h*.37],[x+w*.22,y+h*.37]],'#8db3ba')
      poly([[x+w*.51,y+h*.12],[x+w*.67,y+h*.12],
        [x+w*.79,y+h*.37],[x+w*.51,y+h*.37]],'#b8d5d0')
      box(x+w*.48,y+h*.12,Math.max(1,scale),h*.29,'#263848')
      box(x+w*.24,y+h*.45,w*.48,Math.max(1,scale),'#b2d8d1')
      box(x+w*.5,y+h*.49,1,h*.22,'#41484b')
      box(x+w*.72,y+h*.48,2,1,'#e6d6ad')
      const lampX=right?x+w-4:x+1
      const tailX=right?x+1:x+w-4
      box(lampX,y+h*.46,3,3,'#fff0bd')
      box(tailX,y+h*.47,3,3,'#b8444c')
      box(x+w*.16,cy+h*.18,5*scale,5*scale,'#172436')
      box(x+w*.72,cy+h*.18,5*scale,5*scale,'#172436')
      box(x+w*.19,cy+h*.24,2*scale,2*scale,'#98a2a3')
      box(x+w*.75,cy+h*.24,2*scale,2*scale,'#98a2a3')
    }

    const companionX=this.gateX>56?this.gateX-29:this.gateX+29
    const companionScale=Phaser.Math.Clamp(.55+(this.gateY-170)*.25/110,.55,.8)
    this.drawCollie(c,companionX,this.gateY+19*companionScale,companionScale,time)

    // Los cuatro personajes custodian el vano del arco.
    for(let index=0;index<this.gateEnemies.length;index++) {
      const enemy=this.gateEnemies[index]
      if(enemy.defeated) {
        if(enemy.hitTimer>0) {
          const radius=25*(1-enemy.hitTimer/.6)
          for(let i=0;i<10;i++) {
            const angle=i*Math.PI/5
            box(enemy.x+Math.cos(angle)*radius,159+Math.sin(angle)*radius,4,4,
              ['#ffdb68','#f47f55','#f9f0c2'][i%3])
          }
        }
        continue
      }
      const x=enemy.x
      const bob=Math.round(Math.sin(time*.006+index*2)*2)
      const y=GATE_GUARD_Y+bob
      c.save()
      c.translate(x,y)
      c.scale(.75,.75)
      c.translate(-x,-y)
      const jacket=['#bc8f76','#aab0b5','#b4a181','#9ab0a5'][index]
      if(winter) {
        const robe=index%2?'#3d3049':'#503542'
        box(x-11,y+2,22,2,'#616d68')
        box(x-8,y-18,16,24,robe)
        box(x-10,y-10,20,3,'#c7af78')
        box(x-6,y+5,4,5,'#272b38')
        box(x+2,y+5,4,5,'#272b38')
        poly([[x-8,y-18],[x,y-42],[x+8,y-18]],robe)
        box(x-7,y-21,14,6,robe)
        box(x-5,y-23,3,2,'#f1e7d0')
        box(x+2,y-23,3,2,'#f1e7d0')
        box(x+9,y-20,2,28,'#bca065')
        box(x+8,y-22,4,4,'#f5d894')
        c.restore()
        continue
      }
      box(x-10,y+2,20,2,'#616d68')
      box(x-7,y-1,5,10,'#353f4a')
      box(x+2,y-1,5,10,'#353f4a')
      box(x-9,y-20,18,20,jacket)
      box(x-10,y-19,3,13,'#dcba96')
      box(x+7,y-19,3,13,'#dcba96')
      box(x-7,y-31,14,12,'#dcb596')
      box(x-8,y-33,16,4,index%2?'#c3c4bd':'#e3ddd0')
      box(x-4,y-27,2,2,'#353c45')
      box(x+3,y-27,2,2,'#353c45')
      box(x-3,y-4,6,2,'#d6d3c4')
      if(enemy.photoTimer<0) {
        box(x+9,y-25,12,8,'#263b4a')
        box(x+13,y-23,4,4,'#9cb9bf')
        box(x+20,y-25,2,2,'#f6df92')
      }
      c.restore()
    }
    if(this.invulnerable===0 || Math.floor(time/90)%2===0) {
      const x=this.gateX
      const y=this.gateY
      const scale=this.gatePlayerScale()
      c.save()
      c.translate(x,y)
      c.scale(scale,scale)
      c.translate(-x,-y)
      box(x-13,y+29,27,3,'#3b4347')
      if (winter) {
        box(x-9,y+8,7,18,'#315477')
        box(x+3,y+8,7,18,'#315477')
        box(x-12,y+25,10,4,'#1a2636')
        box(x+2,y+25,10,4,'#1a2636')
        box(x-13,y-17,26,27,'#111720')
        box(x-10,y-14,20,18,'#272c34')
        box(x-9,y-9,18,2,'#454952')
        box(x-9,y+4,18,3,'#14191f')
        box(x-15,y-14,4,22,'#dbaa87')
        box(x+11,y-14,4,22,'#dbaa87')
      } else {
        this.drawSummerOutfit(c,x,y+29)
      }
      box(x-4,y-20,8,7,'#e3b18d')
      box(x-10,y-34,20,18,'#edc662')
      box(x-11,y-39,22,10,'#d7ad49')
      for(const curlX of [-11,-5,2,8]) box(x+curlX,y-40,6,6,'#f4cf67')
      box(x-12,y-34,5,16,'#e8bc5c')
      box(x+7,y-34,5,16,'#e8bc5c')
      box(x-3,y-33,5,14,'#f3d37d')
      box(x+3,y-26,3,9,'#d7ad49')
      if(this.swingTimer>0) {
        c.strokeStyle='#ffdb75'
        c.lineWidth=5
        c.beginPath()
        c.arc(x+14,y-17,36,-2.1,.55)
        c.stroke()
        box(x+17,y-47,4,43,winter?'#758597':'#c59962')
        if(winter) box(x+11,y-49,17,5,'#485c71')
      } else {
        box(x+18,y-37,winter?4:6,48,winter?'#758597':'#c59962')
        box(x+17,y-39,winter?8:7,5,winter?'#485c71':'#e9c88b')
      }
      c.restore()
    }
  }

  private drawPlaza(time: number) {
    const c=this.surface.context
    const winter = this.season === 'winter'
    const box=(x:number,y:number,w:number,h:number,color:string) => {
      c.fillStyle=color
      c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
    }
    const text=(message:string,x:number,y:number,size:number,color=cream) => {
      c.fillStyle=color
      c.font='bold '+size+'px monospace'
      c.textAlign='center'
      c.fillText(message,x,y)
    }
    // Atardecer de fiesta sobre las galerías de la Plaza Mayor.
    box(0,0,480,320,winter?'#253747':'#263751')
    box(0,31,480,36,winter?'#374d5a':'#374968')
    box(0,67,480,29,winter?'#59717d':'#776979')
    const houses=[
      {x:0,w:57,top:69,wall:'#d7d0b9',gallery:true},
      {x:57,w:51,top:82,wall:'#b7a89d',gallery:false},
      {x:108,w:58,top:70,wall:'#e5d7bd',gallery:true},
      {x:166,w:53,top:86,wall:'#c8b49f',gallery:false},
      {x:219,w:65,top:61,wall:'#e3ddd1',gallery:true},
      {x:284,w:59,top:75,wall:'#d0b9a2',gallery:true},
      {x:343,w:77,top:42,wall:'#dedfdb',gallery:true},
      {x:420,w:60,top:76,wall:'#b39b89',gallery:false},
    ]
    for(const house of houses) {
      const {x,w,top,wall,gallery}=house
      box(x+1,top,w-2,174-top,wall)
      box(x+w-4,top+3,3,171-top,'#786d72')
      box(x,top-5,w,5,'#3c3e4e')
      box(x+7,top-10,w-14,5,'#424658')
      for(let row=0;row<3;row++) {
        const y=top+10+row*24
        if(y>145) break
        const cols=gallery?4:2
        const cell=(w-8)/cols
        box(x+3,y-3,w-6,2,'#efe5d2')
        for(let col=0;col<cols;col++) {
          const wx=x+4+col*cell
          box(wx,y,cell-2,17,'#485e6b')
          box(wx+1,y+1,cell-4,6,(row+col)%3?'#d8c897':'#a9c5c4')
          box(wx+1,y+9,cell-4,7,'#6a858d')
          box(wx+cell/2,y,1,16,'#f3ead9')
          box(wx-1,y+17,cell,2,'#f2eadc')
        }
      }
      box(x+3,153,w-6,18,'#394854')
      box(x+5,156,w-10,7,'#b99f77')
      box(x,172,w,3,'#68666a')
    }
    // Pavimento en perspectiva y estatua sobre su pedestal escalonado.
    box(0,175,480,145,winter?'#737f86':'#a99d8d')
    for(let row=0;row<8;row++) {
      const y=181+row*row*2.7
      box(0,y,480,1,winter?'#536672':'#817d77')
      const step=18+row*8
      for(let x=(row%2)*step/2;x<480;x+=step) box(x,y,1,step*.42,winter?'#60717a':'#8e8980')
    }
    box(207,200,67,6,'#666764')
    box(212,190,57,12,'#8e8d80')
    box(217,180,47,11,'#aba899')
    box(221,156,39,25,'#9b998d')
    box(225,160,31,15,'#bbb6a4')
    box(229,164,23,1,'#71776f')
    box(225,153,31,4,'#d0c9b5')
    box(233,135,13,19,'#303a3e')
    box(232,127,7,13,'#303a3e')
    box(241,127,7,15,'#303a3e')
    box(234,117,11,12,'#3c4143')
    box(235,112,9,7,'#3c4143')
    box(226,134,8,4,'#394143')
    box(245,134,8,4,'#394143')

    // Vecinos y visitantes llenan la plaza sin tapar la estatua.
    const umbrellaColors = ['#385a78','#a55164','#416b68','#79629a','#a98350']
    for(let i=0;i<42;i++) {
      const x=12+(i*79)%460
      const row=Math.floor(i/14)
      const y=194+row*21+Math.sin(time*.002+i)*2
      if(x>201 && x<279 && y<210) continue
      const scale=.62+row*.16
      const color=['#c95b55','#e9ba68','#5a8b98','#7c7294','#d6d3bc'][i%5]
      box(x-4*scale,y+11*scale,3*scale,8*scale,'#2a3848')
      box(x+1*scale,y+11*scale,3*scale,8*scale,'#2a3848')
      box(x-6*scale,y-4*scale,12*scale,15*scale,color)
      box(x-4*scale,y-13*scale,8*scale,9*scale,'#d9ac8c')
      box(x-5*scale,y-14*scale,10*scale,3*scale,i%4?'#54464b':'#d0d0c4')
      if(winter) {
        const canopy = umbrellaColors[i%umbrellaColors.length]
        box(x+2*scale,y-19*scale,2*scale,23*scale,'#273745')
        box(x-6*scale,y-27*scale,12*scale,3*scale,canopy)
        box(x-11*scale,y-24*scale,22*scale,4*scale,canopy)
        box(x-15*scale,y-20*scale,30*scale,5*scale,canopy)
        box(x-10*scale,y-23*scale,5*scale,2*scale,'#d7e3e1')
        box(x-15*scale,y-16*scale,30*scale,2*scale,'#253544')
        box(x+2*scale,y+2*scale,4*scale,3*scale,'#d9ac8c')
      } else if(i%6===0) {
        box(x+6*scale,y-9*scale,3*scale,8*scale,'#f4cb82')
      }
    }
    const elapsed = time - this.plazaArrivalTime
    const playerHop = celebrationHop(elapsed, 10)
    const dogHop = celebrationHop(Math.max(0, elapsed - 100), 7)
    box(230,283,32,3,'#5b5e5a')
    c.save()
    c.translate(0,-playerHop)
    if (winter) {
      box(236,265,14,19,'#315477')
      box(244,265,13,19,'#315477')
      box(231,241,30,27,'#161b23')
      box(235,243,22,22,'#30343b')
      box(245,245,2,18,'#9b9d9a')
    } else {
      this.drawSummerOutfit(c,246,282)
    }
    box(235,227,22,17,'#edc662')
    box(232,220,27,8,'#e8bc5c')
    for(const curlX of [233,240,247,254]) box(curlX,218,6,5,'#f5d477')
    box(260,228,5,39,winter?'#687c8b':'#c69a66')
    c.restore()
    this.drawCollie(c,279,280,.9,time,dogHop)
    // Ráfagas de fuegos artificiales escalonadas para mantener la animación.
    for(let burst=0;burst<4;burst++) {
      const cycle=((time*.00055+burst*.27)%1+1)%1
      const radius=7+cycle*37
      const cx=[70,171,326,411][burst]
      const cy=[49,58,43,64][burst]
      const colors=['#ffd86b','#f17e8e','#8fd6e4','#f4be71']
      for(let ray=0;ray<12;ray++) {
        const angle=ray*Math.PI/6+burst*.21
        const x=cx+Math.cos(angle)*radius
        const y=cy+Math.sin(angle)*radius*.68
        box(x,y,cycle>.72?2:3,cycle>.72?2:3,colors[burst])
      }
      box(cx,cy,3,3,'#fff5ce')
    }
    this.drawRain(c,time)
    box(0,0,480,31,ink)
    text('¡HAS LLEGADO A LA PLAZA MAYOR!',240,20,16,'#ffd77d')
    text(this.countdown,434,20,14,this.countdownColor)
    box(28,289,424,23,ink)
    text('VICTORIA  ·  PUNTOS '+this.score+'  ·  ESPACIO PARA REPETIR',240,305,11)
    this.surface.refresh()
  }

  private drawTrono(c: CanvasRenderingContext2D, cx: number, cy: number,
      width: number, height: number, time: number) {
    const box=(x:number,y:number,w:number,h:number,color:string) => {
      c.fillStyle=color
      c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
    }
    const x=cx-width/2
    const y=cy-height/2
    const unit=height/30
    const sway=Math.sin(time*.005+cx*.02)*unit
    box(x-3,cy+height*.48,width+6,3,'#374047')
    for(let i=0;i<4;i++) {
      const bearerX=x+width*(.13+i*.24)
      box(bearerX,cy+height*.13,5*unit,11*unit,'#39333f')
      box(bearerX+1*unit,cy+height*.45,2*unit,5*unit,'#242b36')
    }
    box(x,y+height*.28,width,height*.42,'#513a37')
    box(x,y+height*.25,width,height*.12,'#c7a35f')
    box(x+3,y+height*.38,width-6,height*.12,'#a97d4e')
    box(x,y+height*.63,width,height*.12,'#c8a05a')
    for(let i=0;i<7;i++) {
      const ornamentX=x+4+i*(width-8)/6
      box(ornamentX,y+height*.28,2*unit,height*.4,'#e2bf76')
      box(ornamentX-1*unit,y+height*.19,4*unit,4*unit,'#b5a56d')
    }
    const center=cx+sway
    box(center-7*unit,y-7*unit,14*unit,15*unit,'#482f47')
    box(center-5*unit,y-11*unit,10*unit,8*unit,'#c9b9a2')
    box(center-7*unit,y-14*unit,14*unit,3*unit,'#dbbb6d')
    box(center-1*unit,y-19*unit,2*unit,8*unit,'#e1c47b')
    box(center-5*unit,y-16*unit,10*unit,2*unit,'#e1c47b')
    for(const side of [-1,1]) {
      const candleX=center+side*width*.32
      box(candleX,y-5*unit,2*unit,14*unit,'#e8dec7')
      box(candleX-1*unit,y-8*unit,4*unit,4*unit,'#f8d475')
    }
    box(x+width*.13,y+height*.18,8*unit,4*unit,'#815c74')
    box(x+width*.73,y+height*.18,8*unit,4*unit,'#815c74')
  }

  private drawSummerOutfit(c: CanvasRenderingContext2D, x: number, feet: number, stride = 0) {
    const box = (dx: number, dy: number, w: number, h: number, color: string) => {
      c.fillStyle = color
      c.fillRect(Math.round(x + dx), Math.round(feet + dy), w, h)
    }
    const skin = '#efb38c'
    for (const side of [-1, 1]) {
      const lift = Math.round(Math.max(0, stride * side) * 8)
      const armY = Math.round(side * stride * 5)
      box(side * 6 - 3, -15 - lift, 6, 14, skin)
      box(side * 6 - 4, -4 - lift, 8, 2, '#fff3ce')
      box(side * 6 - 4, -2 - lift, 9, 4, '#263348')
      box(side * 6 - 4, -23, 8, 10 - lift, '#355779')
      box(side * 6 - 4, -15 - lift, 8, 2, '#7090a4')
      box(side * 12 - 2, -40 + armY, 5, 21, skin)
    }
    box(-10, -43, 20, 13, skin)
    box(-8, -42, 3, 10, '#a44359')
    box(5, -42, 3, 10, '#a44359')
    box(-9, -34, 18, 13, '#a44359')
    box(-9, -25, 18, 4, '#783749')
    box(-10, -21, 20, 5, '#355779')
  }

  private drawCollie(c: CanvasRenderingContext2D, x: number, feet: number,
      scale: number, time: number, hop = 0) {
    const box=(dx:number,dy:number,w:number,h:number,color:string) => {
      c.fillStyle=color
      c.fillRect(Math.round(dx),Math.round(dy),Math.round(w),Math.round(h))
    }
    const step=Math.sin(time*.018)
    c.save()
    c.translate(x,feet)
    c.scale(scale,scale)
    box(-18,-1,36,3,'#33414b')
    if (hop) c.translate(0,-hop/scale)
    box(-10,-11,6,12-Math.max(0,step)*4,'#f4eee3')
    box(3,-11,6,12-Math.max(0,-step)*4,'#f4eee3')
    box(-14,-18,28,12,'#f5f2e7')
    box(-8,-20,17,9,'#242b32')
    box(-3,-16,8,7,'#f8f6ec')
    box(11,-15,6,4,'#f5f2e7')
    box(15,-20,5,6,'#242b32')
    box(-18,-22,13,13,'#f8f5e9')
    box(-18,-21,6,8,'#252d34')
    box(-18,-28,5,9,'#252d34')
    box(-10,-27,4,8,'#ddd8ce')
    box(-10,-27,3,7,'#fffaf0')
    box(-19,-18,3,2,'#192631')
    box(-21,-14,4,3,'#202930')
    box(17,-22-step*3,5,6,'#f8f5e9')
    c.restore()
  }

  private drawRain(c: CanvasRenderingContext2D, time: number) {
    if (this.season !== 'winter') return
    c.strokeStyle='rgba(202,226,239,0.65)'
    c.lineWidth=1
    c.beginPath()
    for(let i=0;i<155;i++) {
      const x=((i*79-time*.19)%540+540)%540-20
      const y=(i*53+time*.34)%340-12
      c.moveTo(x,y)
      c.lineTo(x-9,y+15)
    }
    c.stroke()
    c.strokeStyle='rgba(215,232,240,0.4)'
    for(let i=0;i<7;i++) {
      const x=((i*143-time*.11)%560+560)%560-20
      const y=79+(i*29)%164
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x-24,y-5,x-64,y-1)
      c.stroke()
    }
  }

  private drawMenuBackdrop() {
    const c = this.surface.context
    const bridgeArt = this.textures.get('intro-bridge').getSourceImage() as HTMLImageElement
    c.save()
    c.imageSmoothingEnabled = false
    c.drawImage(bridgeArt, 0, 0, 480, 320)
    c.restore()
  }

  private drawSeasonMenu() {
    const c = this.surface.context
    const box = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    const text = (label: string, x: number, y: number, size: number, color = cream) => {
      c.font = `bold ${size}px monospace`
      c.textAlign = 'center'
      c.fillStyle = color
      c.fillText(label, x, y)
    }

    this.drawMenuBackdrop()

    const shade = c.createLinearGradient(0, 0, 0, 320)
    shade.addColorStop(0, 'rgba(16, 23, 44, .96)')
    shade.addColorStop(.24, 'rgba(16, 23, 44, .68)')
    shade.addColorStop(.36, 'rgba(16, 23, 44, .08)')
    shade.addColorStop(.59, 'rgba(16, 23, 44, .04)')
    shade.addColorStop(.75, 'rgba(16, 23, 44, .72)')
    shade.addColorStop(1, 'rgba(16, 23, 44, .98)')
    c.fillStyle = shade
    c.fillRect(0, 0, 480, 320)

    text('MERCY BRIDGE', 240, 47, 31, '#10172c')
    text('MERCY BRIDGE', 240, 44, 31, '#ffb956')
    text('ELIGE UNA ESTACIÓN', 240, 68, 13)

    box(menuSound.x, menuSound.y, menuSound.width, menuSound.height, '#ffb956')
    box(menuSound.x + 1, menuSound.y + 1, menuSound.width - 2, menuSound.height - 2, '#202d49')
    const soundLabel = this.audio.muted ? 'M · SILENCIO' : this.audio.musicActive ? 'M · SONIDO' : 'M · ACTIVAR MÚSICA'
    text(soundLabel, menuSound.centerX, menuSound.y + 14, 10)

    const seasonButton = (bounds: Phaser.Geom.Rectangle, name: string, detail: string, border: string, panel: string, title: string) => {
      const {x, y, width, height} = bounds
      box(x + 2, y + 2, width, height, '#10172c')
      box(x, y, width, height, border)
      box(x + 3, y + 3, width - 6, height - 6, panel)
      text(name, bounds.centerX, y + 24, 21, title)
      text(detail, bounds.centerX, y + 43, 12)
    }
    seasonButton(summerChoice, 'VERANO', 'SOL Y RÍA', '#edaa6c', '#384568', '#ffce87')
    seasonButton(winterChoice, 'INVIERNO', 'LLUVIA Y NORDÉS', '#b9dbe5', '#273b59', '#d8f6ff')
    text('TOCA UNA OPCIÓN O PULSA 1 / 2', 240, 307, 11)
    this.surface.refresh()
  }

  private drawSeasonIntro(winter: boolean) {
    const c = this.surface.context
    const box = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    const text = (label: string, x: number, y: number, size: number, color = cream,
        align: CanvasTextAlign = 'left') => {
      c.font = `bold ${size}px monospace`
      c.textAlign = align
      c.fillStyle = color
      c.fillText(label, x, y)
    }
    const accent = winter ? '#b5dce7' : '#f4bd73'
    const button = (bounds: Phaser.Geom.Rectangle, label: string, primary: boolean) => {
      const {x, y, width, height} = bounds
      box(x + 2, y + 3, width, height, '#10172c')
      box(x, y, width, height, accent)
      if (!primary) box(x + 2, y + 2, width - 4, height - 4, ink)
      text(label, bounds.centerX, y + 23, 14, primary ? ink : cream, 'center')
    }

    this.drawMenuBackdrop()
    box(0, 0, 480, 320, 'rgba(16, 23, 44, .68)')
    text(winter ? 'INVIERNO EN VIVEIRO' : 'VERANO EN VIVEIRO', 240, 34, 26,
      winter ? accent : '#ffb956', 'center')
    text('Cruza el puente de la Misericordia y llega a la', 240, 54, 13, cream, 'center')
    text('Plaza Mayor con tu perrita en menos de un minuto.', 240, 70, 13, cream, 'center')

    box(22, 80, 436, 155, ink)
    box(22, 80, 3, 155, accent)
    text('EN EL PUENTE', 34, 96, 12, winter ? accent : '#ffcf83')
    const bridgeLines = winter ? [
      'El Nordés te frena y te empuja a la derecha.',
      'Los señores te paran para hablar del tiempo.',
      'Las señoras con carrito traen chuches para',
      'la perrita. Ella se apunta. El reloj va con prisa.',
      'Esquívalos o perderás dos segundos por charla.',
    ] : [
      'Los fodechinchos buscan tapas gratis. Los heavys',
      'preguntan por el Resu. Tú no eres la oficina',
      'de turismo. Cada pregunta te para dos segundos.',
      'Esquívalos y cambia de acera cuando haya obras.',
      'Un atropello te quita una vida, pero sigues ahí.',
    ]
    bridgeLines.forEach((line, index) => text(line, 34, 112 + index * 16, 13))
    text('PUERTA DE CARLOS V', 34, 195, 12, winter ? accent : '#ffcf83')
    text(winter ? 'Cuatro cofrades bloquean el arco. Derríbalos' :
      'Cuatro turistas bloquean el arco. Derríbalos', 34, 211, 13)
    text(winter ? 'con el paraguas. Ojo con los tronos al cruzar.' :
      'con el bate. Si te empujan, vuelve a la acera.', 34, 227, 13)

    box(22, 240, 436, 33, ink)
    text(winter ? '↑ Acelera   ↓ Frena   ← → Cruza   X Paraguas' :
      '↑ Acelera   ↓ Frena   ← → Cruza   X Bate', 34, 253, 13)
    text('Espacio para pausar. En móvil, usa los botones.', 34, 267, 12)

    button(introBack, 'VOLVER · ESC', false)
    button(introPlay, 'JUGAR · ESPACIO', true)
    this.surface.refresh()
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    if (!this.season) {
      this.audio.update(dt, true)
      this.drawSeasonMenu()
      return
    }
    if (this.phase === 'intro') {
      this.audio.update(dt, true)
      this.drawSeasonIntro(this.season === 'winter')
      return
    }
    if (this.phase === 'complete') {
      this.drawPlaza(time)
      return
    }
    if (this.running) {
      const elapsedMs = this.game.loop.rawDelta
      this.remainingMs = Math.max(0, this.remainingMs - elapsedMs)
      this.pedestrianStopMs = Math.max(0, this.pedestrianStopMs - elapsedMs)
      if (this.pedestrianStopMs === 0) this.pedestrianDialogue = null
      if (this.remainingMs === 0) this.running = false
    }
    this.impactTimer = Math.max(0, this.impactTimer - dt)
    if (this.phase === 'gate') {
      this.updateFinalApproach(time, dt)
      return
    }
    const winter = this.season === 'winter'
    const bridgeSpeedFactor = winter ? .75 : 1
    this.swingTimer = Math.max(0, this.swingTimer - dt)
    this.swingCooldown = Math.max(0, this.swingCooldown - dt)
    this.pointsTimer = Math.max(0, this.pointsTimer - dt)
    for (const explosion of this.explosions) explosion.timer -= dt
    this.explosions = this.explosions.filter(explosion => explosion.timer > 0)
    const accelerating = this.keys.up.isDown || this.mobileForward
    const slowing = this.keys.down.isDown || this.mobileBack
    const moving = this.running && this.lives > 0 && !this.pedestrianDialogue
    const previousDistance = this.distance
    const previousLane = this.lane
    if (moving) {
      const touch = this.input.activePointer
      const dir = this.mobileLeft || this.mobileRight
        ? Number(this.mobileRight) - Number(this.mobileLeft)
        : touch.isDown ? Phaser.Math.Clamp((touch.x - 240) / 95, -1, 1)
        : Number(this.keys.right.isDown) - Number(this.keys.left.isDown)
      const wind = winter ? .02 + .015 * Math.sin(time * .0015) : 0
      this.lane = Phaser.Math.Clamp(this.lane + (dir * 2.8 + wind) * dt, -2.25, 2.25)

      const baseSpeed = Math.abs(this.lane) < ROAD_EDGE ? 3 : 4
      const speed = Phaser.Math.Clamp((baseSpeed + (accelerating ? 12 : 0) -
        (slowing ? 2 : 0))*bridgeSpeedFactor, 1.5, 16)
      const crossing = BRIDGE_CROSSINGS[this.nextCrossing]
      const onOpenSide = crossing && this.lane * -crossing.closedSide >= ROAD_EDGE + .16
      const limit = crossing && !onOpenSide ? Math.max(this.distance, crossing.z) : BRIDGE_LENGTH
      this.distance = Math.min(limit, this.distance + dt * speed)
      this.travel += this.distance - previousDistance + Math.abs(this.lane - previousLane)
      if (crossing && onOpenSide && this.distance >= crossing.z + CROSSING_CLEARANCE) this.nextCrossing++
      if (this.distance === BRIDGE_LENGTH) {
        this.phase = 'gate'
        this.gateX = 380
        this.gateY = GATE_SIDEWALK_Y
        this.gateTargetX = this.gateTargetY = null
        this.gateWaitForUpRelease = accelerating
        this.invulnerable = 0
        this.updateFinalApproach(time, 0)
        return
      }
    }
    if (this.running) {
      const trafficDt = dt * bridgeSpeedFactor
      this.moveBridgeCars(trafficDt)
      for (let index=this.cars.length-1;index>=0;index--) {
        const car=this.cars[index]
        if (car.z >= this.distance - 8) continue
        const preferredZ=this.distance + 44 + Math.random() * 82
        const respawnZ=this.bridgeCarRespawnZ(preferredZ)
        if (respawnZ===null) this.cars.splice(index,1)
        else car.z=respawnZ
      }
      this.spawnBridgeExitCar()
      this.updateBridgePedestrians(trafficDt)
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    if (this.running && this.invulnerable === 0) {
      for (const car of this.cars) {
        if (Math.abs(car.z - this.distance - PLAYER_DEPTH) < (car.kind === 'truck' ? 4.5 : 3.2) &&
            Math.abs(car.lane - this.lane) < (car.kind === 'truck' ? 0.67 : 0.5)) {
          const truck = car.kind === 'truck'
          this.hitVehicle(truck ? '¡IMPACTO DE CAMIÓN!' : '¡CHOQUE CON COCHE!', truck, truck ? 2 : 1.5)
          break
        }
      }
    }
    if (this.running && !this.pedestrianDialogue) {
      this.tryHitBridgePedestrian()
      for (const pedestrian of this.pedestrians) {
        if (!pedestrian.bumped && !pedestrian.defeated &&
            Math.abs(pedestrian.z-this.distance-PLAYER_DEPTH)<PEDESTRIAN_CONTACT_DEPTH &&
            Math.abs(pedestrian.lane-this.lane)<PEDESTRIAN_CONTACT_WIDTH) {
          this.bumpIntoPedestrian(pedestrian)
          break
        }
      }
    }
    this.audio.update(dt, this.running, winter)
    const c = this.surface.context
    const box = (x:number,y:number,w:number,h:number,color:string) => {
      c.fillStyle = color
      c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    }
    const text = (s:string,x:number,y:number,size:number,color=cream) => {
      c.font = 'bold ' + size + 'px monospace'
      c.textAlign = 'center'
      c.fillStyle = color
      c.fillText(s,x,y)
    }
    const d = this.distance
    const left = BRIDGE_LENGTH - d
    const progress = Phaser.Math.Clamp(d / BRIDGE_LENGTH, 0, 1)
    const shift = this.lane * 55 * Math.min(1,left/18)
    const sky = winter
      ? ['#263e55','#40586a','#536b79','#718692','#80939b','#9faeb0']
      : ['#4979ba','#609acd','#81bad9','#a4d5e0','#ffd6ab','#ffb18e']
    sky.forEach((v,i)=>box(0,i*21,480,22,v))
    if (!winter) {
      for(let i=-22;i<=22;i++){
        const r = Math.sqrt(484-i*i)
        if(i<6 || i%4) box(359-r,77+i,2*r,1,'#fff6bb')
      }
    } else {
      for(let i=0;i<14;i++) {
        const x=(i*111+time*.012)%550-30
        const y=43+i*17%47
        box(x,y,62,7,'#465b6b')
        box(x+9,y-4,38,5,'#465b6b')
      }
    }
    for(let i=0;i<16;i++){
      const x = (i*137+time*.003)%560-60
      const y = 31+i*31%49
      if(!winter) {
        box(x,y,38,2,'#ffecce')
        box(x+9,y-3,15,3,'#ffecce')
      }
    }
    for(let layer=0;layer<3;layer++){
      for(let x=0;x<480;x+=2){
        const a=x+shift*.07+layer*80
        const y=91+layer*15+14*Math.sin(a*.019)+5*Math.cos(a*.05)+3*Math.sin(a*7)
        box(x,y,2,70,(winter?['#89949d','#617982','#435e65']:['#818daf','#517d92','#31696f'])[layer])
      }
    }
    box(0,155,480,165,winter?'#294f6b':'#246787')
    for(let i=0;i<430;i++){
      box((i*179+time*.009)%500-20,157+i*41%161,3+i%19,1,
        (winter?['#7fa6b6','#658a9f','#bad3d6']:['#4b98aa','#377f9d','#86c4c0'])[i%3])
    }

    // The waterfront grows slowly at first, then fills the view.
    const zoom = 300/(left+60)
    const end = 145+540/(left+5)
    c.save()
    c.translate(240-shift*zoom*.55,end)
    c.scale(zoom,zoom)
    box(-310,-2,620,6,'#635766')
    // Viveiro's continuous white wooden galleries, with closely spaced glass panes.
    const facades = [
      {width: 29, height: 45, floors: 3, panes: 5, inset: 2, roof: 'slate'},
      {width: 37, height: 54, floors: 4, panes: 7, inset: 1, roof: 'slate'},
      {width: 24, height: 39, floors: 3, panes: 4, inset: 2, roof: 'tile'},
      {width: 33, height: 48, floors: 4, panes: 6, inset: 1, roof: 'flat'},
      {width: 27, height: 43, floors: 3, panes: 4, inset: 5, roof: 'slate'},
      {width: 40, height: 52, floors: 4, panes: 8, inset: 2, roof: 'slate'},
      {width: 22, height: 34, floors: 2, panes: 4, inset: 2, roof: 'tile'},
      {width: 32, height: 50, floors: 4, panes: 6, inset: 1, roof: 'flat'},
      {width: 26, height: 42, floors: 3, panes: 5, inset: 2, roof: 'slate'},
      {width: 35, height: 55, floors: 4, panes: 7, inset: 2, roof: 'slate'},
    ]
    const frame = winter ? '#e1e9e6' : '#fffaf0'
    const galleryShadow = winter ? '#9aafaf' : '#b4c3bd'
    const glass = winter ? ['#7994a1','#9aafb3','#67828e'] : ['#9bc0c6','#b6d2d0','#759eaf']
    for (const side of [-1, 1]) {
      let offset=15
      for (let i=0;offset<370;i++) {
        const facade=facades[(i+(side===1?4:0))%facades.length]
        const {width:w, height:h, floors, panes, inset, roof}=facade
        const x=side===-1?-offset-w:offset
        const top=-h
        const body=inset>2 ? (winter?'#c5c8c1':'#d7cdbb') : (winter?'#d8dfdc':'#f1ede0')
        const roofColor=roof==='tile' ? (winter?'#74676a':'#95756a') : (winter?'#465760':'#505f6c')
        box(x,top,w,h,body)
        box(x+w-2,top,2,h,galleryShadow)

        if (roof==='flat') {
          box(x-1,top-3,w+2,4,roofColor)
          box(x,top-3,w,1,frame)
        } else {
          for(let row=0;row<5;row++) {
            box(x+row-1,top-row-1,w+2-row*2,1,roofColor)
          }
          box(x+Math.floor(w*.7),top-6,3,4,body)
        }
        box(x-1,top,w+2,2,frame)

        const galleryX=x+inset
        const galleryWidth=w-inset*2
        const upperHeight=h-10
        for(let floor=0;floor<floors;floor++) {
          const galleryY=top+2+Math.floor(floor*upperHeight/floors)
          const nextY=top+2+Math.floor((floor+1)*upperHeight/floors)
          const galleryHeight=nextY-galleryY-1
          const glassHeight=Math.max(2,galleryHeight-3)
          // Projecting gallery frames span the facade almost from side to side.
          box(galleryX-1,galleryY+1,galleryWidth+2,galleryHeight,galleryShadow)
          box(galleryX,galleryY,galleryWidth,galleryHeight,frame)
          for(let pane=0;pane<panes;pane++) {
            const paneLeft=galleryX+1+Math.round(pane*(galleryWidth-2)/panes)
            const paneRight=galleryX+1+Math.round((pane+1)*(galleryWidth-2)/panes)
            box(paneLeft,galleryY+1,paneRight-paneLeft-1,glassHeight,glass[(pane+floor+i)%glass.length])
          }
          box(galleryX+1,galleryY+1+Math.floor(glassHeight/2),galleryWidth-2,1,frame)
          box(galleryX-1,galleryY+galleryHeight-1,galleryWidth+2,1,frame)
        }

        // A stone ground floor with narrow shop fronts and entrance doors.
        box(x,-8,w,8,winter?'#aab5b4':'#c6bba8')
        box(x,-9,w,1,frame)
        const bayWidth=Math.floor((w-4)/3)
        for(let bay=0;bay<3;bay++) {
          const bayX=x+2+bay*bayWidth
          box(bayX,-7,bayWidth-2,7,'#4d626b')
          box(bayX+1,-6,Math.max(1,bayWidth-4),2,glass[(i+bay)%glass.length])
        }
        box(x+w-1,-8,1,8,'#918f84')
        offset+=w+1
      }
    }
    // Granite gateway with towers, cornice and coat of arms.
    box(-16,-32,32,33,'#b88d71')
    for(let j=0;j<8;j++){
      for(let k=0;k<4;k++) box(-16+k*8,-32+j*4,7,3,(k+j)%3?'#d5af86':'#e6c399')
    }
    for(const s of [-1,1]){
      box(s*14-3,-38,6,39,'#997567')
      box(s*14-4,-39,8,3,'#edc79b')
      box(s*14-1,-43,2,4,ink)
    }
    box(-18,-34,36,3,'#f1ce9f')
    box(-4,-31,8,8,'#805856')
    box(-2,-30,4,5,'#ffce70')
    for(let j=-9;j<=9;j++){
      const h=11+Math.sqrt(81-j*j)
      box(j,-h,1,h+1,ink)
    }
    c.restore()

    // At the Misericordia end, a paved riverside approach leads onto the bridge.
    const entranceDepth = d < 5 ? 540 / (5 - d) : Infinity
    const entranceY = 145 + entranceDepth
    if (entranceY < 320) {
      const paving = winter ? '#839196' : '#b5ada0'
      const joint = winter ? '#687780' : '#9a9186'
      const stone = winter ? '#8a999b' : '#cbbba2'
      box(0,entranceY,480,320-entranceY,paving)

      // The quay's low stone wall runs across the bank, leaving the bridge opening clear.
      box(0,entranceY-entranceDepth*.17,480,entranceDepth*.17,stone)
      box(0,entranceY-entranceDepth*.18,480,Math.max(1,entranceDepth*.045),winter?'#b3c0c1':'#e0d1b5')
      box(0,entranceY-entranceDepth*.035,480,Math.max(1,entranceDepth*.035),winter?'#566c76':'#8d8275')
      for (let x=0;x<480;x+=Math.max(5,entranceDepth*.36)) {
        box(x,entranceY-entranceDepth*.13,1,entranceDepth*.095,joint)
      }

      // Perspective-projected granite paving slabs on the landward promenade.
      for (let y=Math.ceil(entranceY);y<320;y++) {
        const p=y-145
        const z=d+540/p-5
        const previousZ=d+540/(p-1)-5
        const row=Math.floor(z/.6)
        const mid=240-shift*p/108
        if (row!==Math.floor(previousZ/.6)) box(0,y,480,1,joint)
        for (let slab=-12;slab<=12;slab++) {
          const x=mid+(slab*.75+(Math.abs(row)%2)*.375)*p
          if (x>=0 && x<480) box(x,y,1,1,joint)
        }
      }
    }

    // Project the road one horizontal scanline at a time.
    for(let y=Math.ceil(end);y<320;y++){
      const p=y-145
      const z=d+540/p-5
      const mid=240-shift*p/108
      const strip=(w:number,color:string)=>box(mid-w*p,y,w*p*2,1,color)
      strip(PAVEMENT_EDGE,winter?'#414d59':'#443e53')
      strip(2.68,winter?'#869296':'#c5b9a5')
      strip(2.3,winter?'#77858b':'#b7ac9a')
      strip(1.61,winter?'#9ca8a9':'#d7c6aa')
      strip(ROAD_EDGE,winter?'#485a68':Math.floor(z/6)%2?'#666680':'#60617b')
      if(((z%6)+6)%6<3) strip(.026,cream)
      const previousZ=d+540/(p-1)-5
      if (Math.floor(z/.65)!==Math.floor(previousZ/.65)) {
        for (const side of [-1,1]) {
          const x=mid+side*2.15*p
          box(x-.49*p,y,.98*p,1,winter?'#62747b':'#a09382')
        }
      }
      for(const side of [-1,1]) box(mid+side*2.15*p,y,1,1,winter?'#6c7d84':'#a49888')
      if (winter && Math.floor(z*2)%17===0) {
        for(const side of [-1,1]) box(mid+side*(1.9+(Math.floor(z)%5)*.11)*p,y,Math.max(1,p*.025),1,'#b1c2c8')
      }
      for (const crossing of BRIDGE_CROSSINGS) {
        const offset = z - crossing.z
        if (Math.abs(offset) <= 1.8) {
          for (const lane of [-1.25, -.63, 0, .63, 1.25]) {
            box(mid+(lane-.2)*p,y,.4*p,1,winter?'#dce4df':'#fff0ce')
          }
        } else if (offset > 1.8 && offset < CROSSING_CLEARANCE) {
          const x = mid + crossing.closedSide * 2.15 * p
          const halfWidth = winter ? (.34 + .17 * Math.sin((offset - 1.8) / 6.2 * Math.PI)) : .51
          box(x-halfWidth*p,y,halfWidth*p*2,1,winter?'#395d75':'#ba956b')
          if (winter && Math.floor(z * 3) % 4 === 0) box(x-.32*p,y,.64*p,1,'#658999')
        }
      }
    }
    for(const s of [-1,1]){
      const slope=s*PAVEMENT_EDGE-shift/108
      const nearDepth=Math.min(168,entranceDepth)
      for(let p=end-145;p<=nearDepth;p+=.25){
        const x=240+slope*p
        const wallWidth=Math.max(2,p*.13)
        // Solid granite parapets with a lighter coping, below the iron rails.
        box(x-wallWidth*.5,145+p*.78,wallWidth,p*.23,winter?'#77868b':'#a99880')
        box(x-wallWidth*.5,145+p*.76,wallWidth,Math.max(1,p*.035),winter?'#b0bfc0':'#dfcfb3')
      }
      for(let z=BRIDGE_LENGTH;z>=Math.max(0,d-2);z-=.75){
        const p=540/(z-d+5)
        const x=240+slope*p
        box(x-p*.014,145+p*.56,Math.max(1,p*.028),p*.21,ink)
        if(z%15===0){
          box(x-p*.033,145-p*.97,Math.max(1,p*.066),p*1.98,ink)
          box(x-p*.08,145+p*.54,p*.16,p*.46,ink)
          box(x-p*.15,145-p*1.32,p*.3,p*.39,ink)
          box(x-p*.105,145-p*1.28,p*.21,p*.28,'#ffda82')
          box(x-p*.02,145-p*1.31,p*.04,p*.34,ink)
          box(x-p*.19,145-p*1.37,p*.38,p*.07,ink)
          box(x-p*.05,145-p*1.46,p*.1,p*.1,ink)
        }
      }
      for(let p=end-145;p<=nearDepth;p+=.35){
        box(240+slope*p,145+p*.55,2,1+p*.04,ink)
        box(240+slope*p,145+p*.73,2,1+p*.025,ink)
        if(winter) box(240+slope*p,145+p*.53,2,1,'#a4b9bf')
      }
      if (entranceY<320) {
        // The large granite end posts mark the beginning of the bridge.
        const x=240+slope*entranceDepth
        const p=entranceDepth
        box(x-p*.15,entranceY-p*.31,p*.30,p*.33,winter?'#71848a':'#b3a28b')
        box(x-p*.15,entranceY-p*.31,p*.07,p*.33,winter?'#526773':'#8e7c68')
        box(x-p*.17,entranceY-p*.35,p*.34,p*.06,winter?'#adbbbf':'#e1d3b9')
        box(x-p*.09,entranceY-p*.19,p*.24,1,winter?'#566f76':'#8e7c68')
      }
    }

    for (const crossing of BRIDGE_CROSSINGS) {
      const depth = crossing.z + 1.9 - d + 5
      if (depth < 3.1) continue
      const p = 540 / depth
      const x = 240 + (crossing.closedSide * 2.15 - shift / 108) * p
      const y = 145 + p
      if (winter) {
        // A warning board beside the flooded pavement.
        box(x-.37*p,y-.46*p,.08*p,.46*p,ink)
        box(x-.52*p,y-.51*p,.38*p,.21*p,'#ffcc6c')
        box(x-.35*p,y-.48*p,.05*p,.09*p,ink)
        box(x-.35*p,y-.37*p,.05*p,.03*p,ink)
      } else {
        box(x-.47*p,y-.34*p,.08*p,.34*p,ink)
        box(x+.39*p,y-.34*p,.08*p,.34*p,ink)
        box(x-.51*p,y-.33*p,1.02*p,.15*p,'#f4ab55')
        for (const stripe of [-.42, -.14, .14, .42]) {
          box(x+(stripe-.055)*p,y-.33*p,.11*p,.15*p,'#fff3ce')
        }
      }
    }

    for (const car of [...this.cars].sort((a,b)=>b.z-a.z)) {
      const relative=car.z-d
      if(relative>0 && relative<left+5) {
        const p=540/(relative+5)
        if(p>2 && p<110) {
          const x=240+(car.lane-shift/108)*p
          const groundY=145+p
          if (car.kind === 'truck') {
            box(x-p*.52,groundY-p*1.23,p*1.04,p*1.27,'#273148')
            box(x-p*.47,groundY-p*1.18,p*.94,p*.8,car.color)
            box(x-p*.39,groundY-p*.34,p*.78,p*.3,'#f1bd76')
            box(x-p*.31,groundY-p*.31,p*.62,p*.16,'#a8c9cd')
            box(x-p*.43,groundY-p*.08,p*.22,p*.12,'#ffe9a8')
            box(x+p*.21,groundY-p*.08,p*.22,p*.12,'#ffe9a8')
            box(x-p*.45,groundY+p*.02,p*.23,p*.13,ink)
            box(x+p*.22,groundY+p*.02,p*.23,p*.13,ink)
          } else {
            box(x-p*.42,groundY-p*.48,p*.84,p*.54,'#273148')
            box(x-p*.36,groundY-p*.74,p*.72,p*.3,car.color)
            box(x-p*.28,groundY-p*.68,p*.56,p*.14,'#b8d7d0')
            for(const side of [-1,1]) box(x+side*p*.28-p*.09,groundY-p*.22,p*.18,p*.11,'#ffe9a8')
            box(x-p*.33,groundY+p*.02,p*.2,p*.12,ink)
            box(x+p*.13,groundY+p*.02,p*.2,p*.12,ink)
          }
        }
      }
    }
    for (const pedestrian of [...this.pedestrians].sort((a,b)=>b.z-a.z)) {
      const relative=pedestrian.z-d
      if (pedestrian.defeated || relative < 0 || relative > left+5) continue
      const p=540/(relative+5)
      if (p<2 || p>110) continue
      const px=240+(pedestrian.lane-shift/108)*p
      const groundY=145+p
      const dark=pedestrian.kind==='jevi'
      const senor=pedestrian.kind==='señor'
      const senora=pedestrian.kind==='señora'
      const step=Math.sin(time*.008+pedestrian.z)*p*.08
      box(px-p*.13,groundY-p*.23,p*.1,p*.25+step,ink)
      box(px+p*.03,groundY-p*.23,p*.1,p*.25-step,ink)
      box(px-p*.18,groundY-p*.61,p*.36,p*.39,senor?'#536375':senora?'#81506c':dark?'#161722':'#f2eee2')
      box(px-p*.12,groundY-p*.84,p*.24,p*.24,'#edb08b')
      box(px-p*.14,groundY-p*.87,p*.28,p*.1,senor?'#44495a':senora?'#c5bfbd':dark?'#11121d':'#6d4142')
      box(px-p*.25,groundY-p*.56,p*.08,p*.27,'#edb08b')
      if (!dark) box(px+p*.17,groundY-p*.56,p*.08,p*.27,'#edb08b')
      if (senor) {
        box(px-p*.19,groundY-p*.64,p*.38,p*.08,'#28495b')
        box(px-p*.09,groundY-p*.61,p*.18,p*.17,'#c7a582')
        box(px+p*.1,groundY-p*.56,p*.06,p*.3,'#c7a582')
        box(px-p*.18,groundY-p*.26,p*.36,p*.06,'#364c58')
        box(px-p*.19,groundY-p*.03,p*.16,p*.07,'#263746')
        box(px+p*.03,groundY-p*.03,p*.16,p*.07,'#263746')
      } else if (senora) {
        box(px-p*.16,groundY-p*.91,p*.13,p*.1,'#c5bfbd')
        box(px-p*.17,groundY-p*.64,p*.34,p*.08,'#b486a5')
        box(px-p*.03,groundY-p*.56,p*.06,p*.32,'#633950')
        const cartX = px + Math.sign(pedestrian.lane) * p * .37
        box(cartX-p*.16,groundY-p*.4,p*.32,p*.05,'#bbc7c9')
        box(cartX-p*.025,groundY-p*.4,p*.05,p*.4,'#707e89')
        box(cartX-p*.145,groundY-p*.29,p*.29,p*.28,'#50353e')
        box(cartX-p*.12,groundY-p*.26,p*.24,p*.21,'#bd7957')
        box(cartX-p*.12,groundY-p*.21,p*.24,p*.04,'#f0b37b')
        box(cartX-p*.025,groundY-p*.26,p*.05,p*.21,'#e3a06b')
        box(cartX-p*.145,groundY-p*.035,p*.09,p*.09,ink)
        box(cartX+p*.055,groundY-p*.035,p*.09,p*.09,ink)
      } else if (dark) {
        // Long hair, black clothes, metal band print and studded belt.
        box(px-p*.16,groundY-p*.82,p*.08,p*.37,'#11121d')
        box(px+p*.08,groundY-p*.82,p*.08,p*.37,'#11121d')
        box(px-p*.08,groundY-p*.52,p*.16,p*.06,'#d7d4ca')
        box(px-p*.025,groundY-p*.49,p*.05,p*.12,'#e84c5f')
        box(px-p*.16,groundY-p*.27,p*.32,p*.045,'#bbc3c8')
        box(px-p*.14,groundY-p*.025,p*.13,p*.07,'#20202d')
        box(px+p*.02,groundY-p*.025,p*.13,p*.07,'#20202d')

        // Bent arm with index and little finger extended beside the head.
        const skin = '#edb08b'
        const armX = Math.round(px + p * .235)
        const armWidth = Math.max(1, Math.round(p * .065))
        const palmWidth = Math.max(1, Math.round(p * .11))
        const palmHeight = Math.max(1, Math.round(p * .065))
        const fingerWidth = Math.max(1, Math.round(p * .03))
        const fingerHeight = Math.max(1, Math.round(p * .07))
        const palmX = armX + Math.round((armWidth - palmWidth) / 2)
        const palmY = Math.round(groundY - p * .76)
        const elbowY = Math.round(groundY - p * .54)
        box(px+p*.16,groundY-p*.61,p*.14,Math.max(1,p*.09),'#161722')
        box(armX,palmY+palmHeight-1,armWidth,Math.max(1,elbowY-palmY-palmHeight+1),skin)
        box(armX,palmY+palmHeight,armWidth,Math.max(1,p*.035),'#161722')
        box(palmX,palmY,palmWidth,palmHeight,skin)
        // Individual fingers become visible as the pedestrian gets closer.
        if (palmWidth > fingerWidth * 2) {
          box(palmX,palmY-fingerHeight,fingerWidth,fingerHeight,skin)
          box(palmX+palmWidth-fingerWidth,palmY-fingerHeight,fingerWidth,fingerHeight,skin)
          box(palmX+fingerWidth,palmY+Math.floor(palmHeight/2),palmWidth-fingerWidth*2,1,'#b87963')
        }
      } else {
        // The small red-yellow-red wristband replaces the carried flag.
        box(px-p*.2,groundY-p*.38,p*.09,p*.045,'#c92f43')
        box(px-p*.2,groundY-p*.335,p*.09,p*.045,'#f8d148')
        box(px-p*.2,groundY-p*.29,p*.09,p*.045,'#c92f43')
        box(px-p*.08,groundY-p*.55,p*.16,p*.12,'#4682ae')
      }
    }
    for (const explosion of this.explosions) {
      const relative=Math.max(PLAYER_DEPTH, explosion.z-d)
      if (relative > left+5) continue
      const p=540/(relative+5)
      if (p<2 || p>110) continue
      const px=240+(explosion.lane-shift/108)*p
      const py=145+p-p*.55
      const progress=1-explosion.timer/.65
      const radius=p*(.13+progress*.62)
      const palette=['#fff5b4','#ffd64f','#ff8d43','#f24b48']
      for (let i=0;i<16;i++) {
        const angle=i*Math.PI/8
        const r=radius*(.45+(i%3)*.28)
        const size=Math.max(2,p*(.075-progress*.04))
        box(px+Math.cos(angle)*r-size/2,py+Math.sin(angle)*r-size/2,
          size,size,palette[i%palette.length])
      }
      if (progress < .45) {
        box(px-p*.12,py-p*.12,p*.24,p*.24,'#fff8cd')
        text('¡PUM!',px,py-radius*.72,Math.max(9,Math.min(18,p*.2)),'#fff1a1')
      }
    }
    const x=240+(this.lane-shift/108)*105
    const stride=d!==previousDistance || this.lane!==previousLane ? Math.sin(this.travel*1.85) : 0
    const y=250-Math.abs(stride)*4
    this.drawCollie(c,x>62?x-32:x+32,253,.95,time)
    if(this.invulnerable===0 || Math.floor(time/100)%2===0) {
    box(x-18,251,36,5,'#393953')
    if (winter) {
      for(const s of [-1,1]){
        const lift=Math.max(0,stride*s)*12
        box(x+s*6-4,y-22,8,23-lift,'#315477')
        box(x+s*6-4,y-4-lift,9,6,'#293b53')
        box(x+s*6-4,y-lift,9,3,'#191e27')
        box(x+s*14-4,y-38+s*stride*6,8,16,'#151a22')
        box(x+s*14-3,y-23+s*stride*6,6,6,'#ffb180')
      }
      box(x-11,y-42,22,25,'#10151d')
      box(x-10,y-42,20,20,'#292d34')
      box(x-1,y-39,2,18,'#8f959a')
      box(x-10,y-39,20,2,'#141a22')
      box(x-9,y-27,18,3,'#161b23')
    } else {
      this.drawSummerOutfit(c,x,y,stride)
    }
    box(x-10,y-58,20,18,'#d7ad49')
    box(x-8,y-56,16,13,'#edc662')
    for(const curlX of [-11,-6,0,6]) box(x+curlX,y-60,6,6,'#f5d477')
    box(x-11,y-49,5,14,'#e6b751')
    box(x+7,y-49,5,14,'#e6b751')
    box(x-4,y-53,8,2,'#f7e1a3')
    if (winter && this.swingTimer>0) {
      c.strokeStyle='#c9e6f0'
      c.lineWidth=5
      c.beginPath()
      c.arc(x+19,y-32,49,-2.05,.36)
      c.stroke()
      c.save()
      c.translate(x+17,y-34)
      c.rotate(-.9+this.swingTimer*9)
      box(-3,-48,6,55,'#566b7a')
      box(-8,-49,16,6,'#a2bbc5')
      c.restore()
    } else if (winter) {
      box(x+17,y-49,3,44,'#4e5867')
      c.fillStyle='#445969'
      c.beginPath()
      c.moveTo(x-25,y-48)
      c.quadraticCurveTo(x+18,y-78,x+43,y-49)
      c.closePath()
      c.fill()
      box(x-24,y-49,67,3,'#a1bac3')
    } else if (this.swingTimer > 0) {
      c.strokeStyle = '#ffdb69'
      c.lineWidth = 5
      c.beginPath()
      c.arc(x+19,y-32,49,-2.05,0.36)
      c.stroke()
      c.strokeStyle = '#fff6cf'
      c.lineWidth = 2
      c.beginPath()
      c.arc(x+19,y-32,54,-1.7,0.18)
      c.stroke()
      c.save()
      c.translate(x+17,y-34)
      c.rotate(-0.9 + this.swingTimer*9)
      box(-4,-44,8,52,'#714953')
      box(-7,-47,14,32,'#f2c87e')
      c.restore()
    } else {
      box(x+18,y-53,5,45,'#714953')
      box(x+16,y-55,9,25,'#d7ad72')
    }
    }

    this.drawRain(c,time)
    box(0,0,480,25,ink)
    text('MISERICORDIA',57,16,11)
    text(this.countdown,218,14,14,this.countdownColor)
    text('PUERTA DE CARLOS V',406,16,11)
    box(0,25,480,32,'#111a31')
    box(0,55,480,2,'#ffb956')
    text('VIDAS  '+this.lives,64,46,15,'#ffdb70')
    text('PUNTOS  '+this.score,178,46,15,'#ffffff')
    if (winter) {
      text('SEÑORES  '+this.senoresMet,305,46,13,'#a9eeef')
      text('SEÑORAS  '+this.senorasMet,421,46,13,'#e3bbd5')
    } else {
      text('HEAVYS  '+this.heavyHits,305,46,13,'#ff9b9f')
      text('FODECHINCHOS  '+this.fodechinchoHits,421,46,11,'#a9eeef')
    }
    box(385,57,95,17,ink)
    text(this.audio.muted?'M SILENCIO':'M SONIDO',431,69,9,'#fff3ce')
    if (this.season) {
      box(0,57,160,17,ink)
      text(this.season==='winter'?'INVIERNO  ·  ESC MENÚ':'VERANO  ·  ESC MENÚ',80,69,9,'#fff3ce')
    }
    if (this.pointsTimer > 0) text('+'+this.pointsEarned,240,105,22,'#ffdb5b')
    box(115,19,205,2,'#526384')
    box(115,19,205*progress,2,'#ffbd56')
    box(113+205*progress,17,6,6,cream)
    if (this.impactTimer > 0) {
      c.fillStyle = 'rgba(255, 40, 35, 0.22)'
      c.fillRect(0,25,480,295)
      box(93,115,294,34,ink)
      text(this.impactMessage+'  -1 VIDA',240,137,15,'#ffb35a')
    }
    const defeat = this.defeatMessage
    if (defeat) {
      box(65,270,350,39,ink)
      text(defeat,240,286,13,'#ffcc6c')
      text('ESPACIO O TOCA PARA REINTENTAR',240,301,11)
    } else {
      box(28,275,424,35,ink)
      text('↑ ACELERAR   ↓ FRENAR   ← → CRUZAR',240,289,11,'#ffcc6c')
      text(winter?'X PARAGUAS  ·  ESPACIO PAUSA  ·  '+Math.floor(progress*100)+'%':
        'X BATE   ESPACIO PAUSA   ·   '+Math.floor(progress*100)+'%',240,304,11)
    }
    if (this.pedestrianDialogue && !defeat) {
      const {speaker, lines} = this.pedestrianDialogue
      box(36,209,408,62,ink)
      box(40,213,400,54,'#34485b')
      text(speaker,240,229,13,'#ffcf83')
      lines.forEach((line,index)=>text(line,240,lines.length===1 ? 252 : 247+index*14,12))
    } else if (!defeat) {
      const crossing = BRIDGE_CROSSINGS[this.nextCrossing]
      if (crossing && d >= crossing.z - 14 && this.lane * -crossing.closedSide < ROAD_EDGE + .16) {
        box(86,83,308,26,ink)
        const direction = crossing.closedSide === -1 ? 'A LA DERECHA →' : 'A LA IZQUIERDA ←'
        text((winter ? 'CHARCO' : 'OBRAS') + ' · CRUZA ' + direction,240,100,12,'#ffcf83')
      }
    }
    this.surface.refresh()
  }
}
