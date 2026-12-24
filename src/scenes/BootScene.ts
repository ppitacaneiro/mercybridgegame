import Phaser from 'phaser'
import { advanceBridge, BRIDGE_CROSSINGS, BRIDGE_LENGTH, ROAD_EDGE } from '../bridgeRules'
import { ArcadeAudio } from '../ArcadeAudio'
import { GameRenderer, type GameRenderState } from './GameRenderer'
import { BridgeTraffic } from './BridgeTraffic'
import type { Season, Phase, Pedestrian, Explosion, GateEnemy, GateVehicle } from './gameTypes'
import { RUN_LIMIT_MS, PEDESTRIAN_STOP_MS, PEDESTRIAN_CONTACT_DEPTH,
  PEDESTRIAN_CONTACT_WIDTH, BRIDGE_SWING_REACH, PLAYER_DEPTH, START_DISTANCE, START_LANE,
  GATE_SIDEWALK_Y, GATE_CURB_Y, GATE_ARCH_CENTER, GATE_ARCH_HALF_WIDTH, GATE_GUARD_Y,
  GATE_BLOCK_Y, GATE_GUARD_OFFSETS, GATE_GUARD_FEET_Y, GATE_SHOVE_LANDING_Y,
  GATE_SHOVE_SPEED, GATE_SHOVE_RECOVERY_SECONDS, GATE_GUARD_CONTACT_WIDTH,
  GATE_GUARD_CONTACT_DEPTH, SENOR_LINES } from './gameConstants'
import { menuSound, summerChoice, winterChoice, introBack, introPlay } from './menuBounds'

export class BootScene extends Phaser.Scene implements GameRenderState {
  readonly audio = new ArcadeAudio()
  private gameRenderer!: GameRenderer
  season: Season | null = null
  phase: Phase = 'bridge'
  gateX = 380
  gateY = GATE_SIDEWALK_Y
  private gateTargetX: number | null = null
  private gateTargetY: number | null = null
  gateWaitForUpRelease = false
  private gateShoveRemaining = 0
  gateShoveCooldown = 0
  gateEnemies: GateEnemy[] = []
  gateBonusAwarded = false
  gateTraffic: GateVehicle[] = []
  plazaArrivalTime = 0
  surface!: Phaser.Textures.CanvasTexture
  private keys!: Phaser.Types.Input.Keyboard.CursorKeys
  private mobileLeft = false
  private mobileRight = false
  private mobileForward = false
  private mobileBack = false
  distance = START_DISTANCE
  lane = START_LANE
  nextCrossing = 0
  private running = false
  travel = 0
  private started = false
  lives = 5
  remainingMs = RUN_LIMIT_MS
  invulnerable = 0
  impactTimer = 0
  impactMessage = ''
  score = 0
  heavyHits = 0
  fodechinchoHits = 0
  senoresMet = 0
  senorasMet = 0
  private pedestrianStopMs = 0
  pedestrianDialogue: { speaker: string; lines: readonly string[] } | null = null
  swingTimer = 0
  private swingCooldown = 0
  private bridgeSwingPending = false
  pointsTimer = 0
  pointsEarned = 0
  explosions: Explosion[] = []
  private readonly traffic = new BridgeTraffic()
  get pedestrians() { return this.traffic.pedestrians }
  get cars() { return this.traffic.cars }

  preload() {
    this.load.image('intro-bridge', new URL('../assets/puente-misericordia-arcade.png', import.meta.url).href)
  }

  create() {
    this.surface = this.textures.createCanvas('view', 480, 320)!
    this.add.image(0, 0, 'view').setOrigin(0)
    this.gameRenderer = new GameRenderer(this)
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
    this.traffic.reset(this.season === 'winter')
  }

  gatePlayerScale() {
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

  get defeatMessage() {
    if (this.remainingMs === 0) return 'TIEMPO AGOTADO'
    return this.lives === 0 ? 'SIN VIDAS' : null
  }

  get countdown() {
    const seconds = Math.ceil(this.remainingMs / 1000)
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }

  get countdownColor() {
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

    this.gameRenderer.drawGate(time)
  }
  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    if (!this.season) {
      this.audio.update(dt, true)
      this.gameRenderer.drawSeasonMenu()
      return
    }
    if (this.phase === 'intro') {
      this.audio.update(dt, true)
      this.gameRenderer.drawSeasonIntro(this.season === 'winter')
      return
    }
    if (this.phase === 'complete') {
      this.gameRenderer.drawPlaza(time)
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
      const step = advanceBridge(this.distance, this.lane, speed, dt, BRIDGE_CROSSINGS[this.nextCrossing])
      this.distance = step.distance
      this.travel += this.distance - previousDistance + Math.abs(this.lane - previousLane)
      if (step.crossed) this.nextCrossing++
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
    if (this.running) this.traffic.update(dt * bridgeSpeedFactor, this.distance, this.nextCrossing)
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
    this.gameRenderer.drawBridge(time, previousDistance, previousLane)
  }
}
