import Phaser from 'phaser'

import { ArcadeAudio } from '../ArcadeAudio'

const length = 240
const ink = '#18243e'
const cream = '#fff3ce'
const ROAD_EDGE = 1.56
const PAVEMENT_EDGE = 2.75
const PLAYER_DEPTH = 0.15
type Vehicle = { z: number; lane: number; speed: number; color: string; kind: 'car' | 'truck' }
type Pedestrian = { z: number; lane: number; speed: number; kind: 'jevi' | 'madrileño' | 'selor'; defeated: boolean }
type Explosion = { z: number; lane: number; timer: number }
type Season = 'summer' | 'winter'
type Phase = 'bridge' | 'gate' | 'complete'
type GateEnemy = { x: number; defeated: boolean; hitTimer: number }

export class BootScene extends Phaser.Scene {
  private audio = new ArcadeAudio()
  private season: Season | null = null
  private phase: Phase = 'bridge'
  private gateX = 380
  private gateY = 258
  private gateTargetX: number | null = null
  private gateTargetY: number | null = null
  private gateEnemies: GateEnemy[] = [
    { x: 195, defeated: false, hitTimer: 0 },
    { x: 225, defeated: false, hitTimer: 0 },
    { x: 255, defeated: false, hitTimer: 0 },
    { x: 285, defeated: false, hitTimer: 0 },
  ]
  private gateBonusAwarded = false
  private gateFlagFlash = 0
  private gateTraffic = [
    { x: 30, y: 126, speed: 115, width: 36, color: '#e85b49' },
    { x: 165, y: 159, speed: -155, width: 54, color: '#e8a65a' },
    { x: 325, y: 126, speed: 140, width: 38, color: '#73b5bd' },
    { x: 455, y: 159, speed: -125, width: 36, color: '#e4d7b6' },
    { x: 520, y: 126, speed: 165, width: 42, color: '#c95e66' },
    { x: -55, y: 159, speed: -145, width: 38, color: '#90a9cc' },
  ]
  private surface!: Phaser.Textures.CanvasTexture
  private keys!: Phaser.Types.Input.Keyboard.CursorKeys
  private mobileLeft = false
  private mobileRight = false
  private mobileBack = false
  private distance = 0
  private lane = -2.25
  private running = false
  private travel = 0
  private started = false
  private lives = 5
  private invulnerable = 0
  private impactTimer = 0
  private score = 0
  private heavyHits = 0
  private fodechinchoHits = 0
  private seloresMet = 0
  private dialogueIndex = -1
  private swingTimer = 0
  private swingCooldown = 0
  private pointsTimer = 0
  private pointsEarned = 0
  private explosions: Explosion[] = []
  private pedestrians: Pedestrian[] = [
    { z: 22, lane: -2.16, speed: 3, kind: 'jevi', defeated: false },
    { z: 48, lane: 2.16, speed: 4, kind: 'madrileño', defeated: false },
    { z: 77, lane: -2.16, speed: 3.5, kind: 'madrileño', defeated: false },
    { z: 119, lane: 2.16, speed: 3, kind: 'jevi', defeated: false },
  ]
  private cars: Vehicle[] = [
    { z: 42, lane: -0.78, speed: -6, color: '#e85b49', kind: 'car' },
    { z: 65, lane: 0.78, speed: -5, color: '#ed8b48', kind: 'truck' },
    { z: 100, lane: 0.78, speed: -8, color: '#f7ca70', kind: 'car' },
    { z: 137, lane: -0.78, speed: -7, color: '#7ac1c4', kind: 'car' },
    { z: 194, lane: 0.78, speed: -9, color: '#e85b49', kind: 'car' },
  ]

  create() {
    this.surface = this.textures.createCanvas('view', 480, 320)!
    this.add.image(0, 0, 'view').setOrigin(0)
    this.keys = this.input.keyboard!.createCursorKeys()
    const chooseSeason = (season: Season) => {
      this.season = season
      this.resetRun()
      this.started = this.running = true
      this.audio.start()
    }
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.season) {
        chooseSeason(pointer.x < 240 ? 'summer' : 'winter')
        return
      }
      if (this.dialogueIndex >= 0) {
        this.dialogueIndex = -1
        this.running = true
        return
      }
      if (this.phase === 'gate') {
        this.gateTargetX = pointer.x
        this.gateTargetY = pointer.y
        return
      }
      if (this.phase === 'complete') {
        this.resetRun()
        this.started = this.running = true
        this.audio.start()
        return
      }
      if (this.impactTimer > 0) return
      if (this.lives === 0) this.resetRun()
      this.started = this.running = true
      this.audio.start()
    })
    const togglePause = () => {
      if (!this.season || this.impactTimer > 0) return
      if (this.dialogueIndex >= 0) {
        this.dialogueIndex = -1
        this.running = true
        return
      }
      if (this.phase === 'complete' || this.lives === 0) this.resetRun()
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
      } else if (!this.season && event.key === '1') chooseSeason('summer')
      else if (!this.season && event.key === '2') chooseSeason('winter')
    })
    this.input.keyboard!.on('keydown-M', (e: KeyboardEvent) => {
      if (!e.repeat) this.audio.toggleMute()
    })
    const swingBat = () => {
      if (!this.season || this.season === 'winter' && this.phase === 'bridge' ||
          !this.started || !this.running || this.lives === 0 ||
          this.swingCooldown > 0 || this.impactTimer > 0) return
      this.swingTimer = 0.5
      this.swingCooldown = this.phase === 'gate' ? 0.48 : 0.65
      this.audio.swing()
      if (this.phase === 'gate') {
        const target = this.gateEnemies.find(enemy =>
          !enemy.defeated && Math.hypot(enemy.x-this.gateX,103-this.gateY)<52)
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
      for (const pedestrian of this.pedestrians) {
        if (!pedestrian.defeated &&
            Math.abs(pedestrian.z - this.distance - PLAYER_DEPTH) < 3.5 &&
            Math.abs(pedestrian.lane - this.lane) < 0.72) {
          pedestrian.defeated = true
          this.explosions.push({ z: pedestrian.z, lane: pedestrian.lane, timer: 0.65 })
          this.pointsEarned = pedestrian.kind === 'jevi' ? 100 : 150
          this.score += this.pointsEarned
          if (pedestrian.kind === 'jevi') this.heavyHits++
          else this.fodechinchoHits++
          this.pointsTimer = 0.9
          this.audio.explosion()
          break
        }
      }
    }
    this.input.keyboard!.on('keydown-X', (e: KeyboardEvent) => {
      if (!e.repeat) swingBat()
    })
    document.querySelectorAll<HTMLButtonElement>('#touch-controls button').forEach(button => {
      const action = button.dataset.action
      button.addEventListener('pointerdown', event => {
        event.preventDefault()
        if (action === 'left' || action === 'right' || action === 'back') {
          button.setPointerCapture(event.pointerId)
          if (action === 'left') this.mobileLeft = true
          if (action === 'right') this.mobileRight = true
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
        if (action === 'back') this.mobileBack = false
      }
      button.addEventListener('pointerup', release)
      button.addEventListener('pointercancel', release)
      button.addEventListener('lostpointercapture', release)
    })
  }

  private resetRun() {
    this.phase = 'bridge'
    this.distance = 0
    this.lane = -2.25
    this.lives = 5
    this.invulnerable = 0
    this.impactTimer = 0
    this.score = 0
    this.heavyHits = 0
    this.fodechinchoHits = 0
    this.seloresMet = 0
    this.dialogueIndex = -1
    this.swingTimer = 0
    this.swingCooldown = 0
    this.pointsTimer = 0
    this.explosions = []
    this.gateX = 380
    this.gateY = 258
    this.gateTargetX = this.gateTargetY = null
    this.gateEnemies = [
      { x: 195, defeated: false, hitTimer: 0 },
      { x: 225, defeated: false, hitTimer: 0 },
      { x: 255, defeated: false, hitTimer: 0 },
      { x: 285, defeated: false, hitTimer: 0 },
    ]
    this.gateBonusAwarded = false
    this.gateFlagFlash = 0
    this.gateTraffic = [
      { x: 30, y: 126, speed: 115, width: 36, color: '#e85b49' },
      { x: 165, y: 159, speed: -155, width: 54, color: '#e8a65a' },
      { x: 325, y: 126, speed: 140, width: 38, color: '#73b5bd' },
      { x: 455, y: 159, speed: -125, width: 36, color: '#e4d7b6' },
      { x: 520, y: 126, speed: 165, width: 42, color: '#c95e66' },
      { x: -55, y: 159, speed: -145, width: 38, color: '#90a9cc' },
    ]
    this.pedestrians = this.season === 'winter' ? [
      { z: 22, lane: -2.16, speed: 2, kind: 'selor', defeated: false },
      { z: 55, lane: 2.16, speed: 2.5, kind: 'selor', defeated: false },
      { z: 91, lane: -2.16, speed: 2, kind: 'selor', defeated: false },
      { z: 135, lane: 2.16, speed: 2.5, kind: 'selor', defeated: false },
    ] : [
      { z: 22, lane: -2.16, speed: 3, kind: 'jevi', defeated: false },
      { z: 48, lane: 2.16, speed: 4, kind: 'madrileño', defeated: false },
      { z: 77, lane: -2.16, speed: 3.5, kind: 'madrileño', defeated: false },
      { z: 119, lane: 2.16, speed: 3, kind: 'jevi', defeated: false },
    ]
    this.cars = [
      { z: 42, lane: -0.78, speed: -6, color: '#e85b49', kind: 'car' },
      { z: 65, lane: 0.78, speed: -5, color: '#ed8b48', kind: 'truck' },
      { z: 100, lane: 0.78, speed: -8, color: '#f7ca70', kind: 'car' },
      { z: 137, lane: -0.78, speed: -7, color: '#7ac1c4', kind: 'car' },
      { z: 194, lane: 0.78, speed: -9, color: '#e85b49', kind: 'car' },
    ]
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
    this.gateFlagFlash=Math.max(0,this.gateFlagFlash-dt)
    for (const enemy of this.gateEnemies) enemy.hitTimer=Math.max(0,enemy.hitTimer-dt)
    if (this.phase==='gate') {
      if (this.running && this.lives>0) {
        const minimumY=this.gateEnemies.every(enemy=>enemy.defeated)?78:100
        const keyboardX=Number(this.keys.right.isDown || this.mobileRight)-
          Number(this.keys.left.isDown || this.mobileLeft)
        const keyboardY=Number(this.keys.down.isDown || this.mobileBack)-
          Number(this.keys.up.isDown)
        if (keyboardX || keyboardY) {
          this.gateTargetX=this.gateTargetY=null
          this.gateX=Phaser.Math.Clamp(this.gateX+keyboardX*95*dt,15,465)
          this.gateY=Phaser.Math.Clamp(this.gateY+keyboardY*95*dt,minimumY,290)
        } else if (this.gateTargetX!==null && this.gateTargetY!==null) {
          const dx=this.gateTargetX-this.gateX
          const dy=this.gateTargetY-this.gateY
          const distance=Math.hypot(dx,dy)
          if (distance>3) {
            this.gateX+=dx/distance*Math.min(95*dt,distance)
            this.gateY+=dy/distance*Math.min(95*dt,distance)
            this.gateY=Math.max(minimumY,this.gateY)
          }
        }
        for (const vehicle of this.gateTraffic) {
          vehicle.x+=vehicle.speed*dt
          if (vehicle.speed>0 && vehicle.x>540) vehicle.x=-70
          if (vehicle.speed<0 && vehicle.x< -70) vehicle.x=540
        }
      }
      this.invulnerable=Math.max(0,this.invulnerable-dt)
      this.impactTimer=Math.max(0,this.impactTimer-dt)
      if (this.running && this.lives>0 && this.invulnerable===0) {
        for(const vehicle of this.gateTraffic) {
          if(Math.abs(this.gateY-vehicle.y)<15 &&
            Math.abs(this.gateX-vehicle.x)<vehicle.width/2+9) {
            this.lives--
            this.gateX=380
            this.gateY=258
            this.gateTargetX=this.gateTargetY=null
            this.invulnerable=1.6
            this.impactTimer=1
            this.audio.collision(vehicle.width>45)
            if(this.lives===0) this.running=false
            break
          }
        }
      }
      if (this.running && this.lives>0 && this.invulnerable===0) {
        const attacker=this.gateEnemies.find(enemy=>!enemy.defeated &&
          Math.hypot(enemy.x-this.gateX,103-this.gateY)<22)
        if(attacker) {
          this.lives--
          this.invulnerable=4
          this.gateFlagFlash=.65
          this.gateX=240
          this.gateY=100
          this.gateTargetX=this.gateTargetY=null
          this.audio.collision(false)
          if(this.lives===0) this.running=false
        }
      }
      if(this.gateEnemies.every(enemy=>enemy.defeated) &&
          this.gateY<93 && Math.abs(this.gateX-240)<30 && this.lives>0) {
        this.phase='complete'
        this.running=false
        this.audio.finish()
      }
    }
    this.audio.update(dt,this.running && this.phase!=='complete' && this.lives>0,winter)

    box(0,0,480,320,winter?'#657d8a':'#88bbcc')
    box(0,76,480,34,winter?'#8f9fa1':'#9ab6a7')
    for(let i=0;i<16;i++) {
      const x=i*31
      box(x,45+(i%3)*8,29,55,winter?'#c3cdd0':'#e5c4a4')
      box(x+5,57+(i%3)*8,5,8,'#38566c')
      box(x+17,57+(i%3)*8,5,8,'#38566c')
      if(winter) box(x,44+(i%3)*8,29,3,'#4b5964')
    }
    box(192,45,95,67,'#b99578')
    box(188,41,103,7,'#e6c6a0')
    box(202,48,13,60,'#866f68')
    box(264,48,13,60,'#866f68')
    for(let i=-16;i<=16;i++) {
      const roof=16+Math.sqrt(256-i*i)
      box(240+i,112-roof,1,roof,ink)
    }
    box(0,110,480,82,'#e3ccaa')
    box(0,117,480,67,'#555a69')
    for(let i=0;i<8;i++) {
      const x=i*69+(time*.08)%69
      box(x,149,32,3,'#f5e9c7')
    }
    box(0,185,480,135,winter?'#858d90':'#b8a18e')
    box(0,190,480,4,'#eee0c4')
    box(0,286,480,34,winter?'#a2b9c3':'#547e84')
    box(0,281,480,7,ink)
    for(let i=0;i<17;i++) box(i*30,274,3,14,ink)
    for(const vehicle of this.gateTraffic) {
      box(vehicle.x-vehicle.width/2,vehicle.y-10,vehicle.width,20,ink)
      box(vehicle.x-vehicle.width/2+3,vehicle.y-15,vehicle.width-6,19,vehicle.color)
      box(vehicle.x-vehicle.width/3,vehicle.y-12,vehicle.width/2,6,'#a9d0d5')
      box(vehicle.x-vehicle.width/2+3,vehicle.y+8,8,3,'#ffe9b0')
      box(vehicle.x+vehicle.width/2-11,vehicle.y+8,8,3,'#ffe9b0')
    }
    for (const enemy of this.gateEnemies) {
      if (enemy.defeated) {
        if (enemy.hitTimer>0) {
          const radius=27*(1-enemy.hitTimer/.6)
          for(let i=0;i<10;i++) {
            const angle=i*Math.PI/5
            box(enemy.x+Math.cos(angle)*radius,85+Math.sin(angle)*radius,4,4,
              ['#ffdb68','#f47f55','#f9f0c2'][i%3])
          }
        }
        continue
      }
      const ex=enemy.x
      box(ex-8,98,6,13,'#414858')
      box(ex+2,98,6,13,'#414858')
      box(ex-11,80,22,20,'#b3a896')
      box(ex-8,68,16,14,'#e1b493')
      box(ex-10,65,20,5,'#c7c5c0')
      box(ex-5,75,3,2,ink)
      box(ex+3,75,3,2,ink)
      const waving=this.gateY<132 && Math.floor(time/150)%2===0
      box(ex+11,58+(waving?7:0),2,41,ink)
      box(ex+13,59+(waving?7:0),20,6,'#c53445')
      box(ex+13,65+(waving?7:0),20,6,'#f2ca49')
      box(ex+13,71+(waving?7:0),20,6,'#c53445')
    }
    if(this.gateEnemies.some(enemy=>!enemy.defeated) && this.gateY>145) {
      box(173,38,134,20,ink)
      text('¡TAPAS GRATIS!',240,52,10,'#ffdf95')
    }
    box(this.gateX-10,this.gateY-23,20,24,'#ed4d48')
    box(this.gateX-7,this.gateY-34,14,13,'#edb08b')
    box(this.gateX-9,this.gateY-38,18,6,'#383047')
    box(this.gateX-9,this.gateY,7,9,ink)
    box(this.gateX+2,this.gateY,7,9,ink)
    if(this.swingTimer>0 && this.phase==='gate') {
      c.strokeStyle='#ffdc6b'
      c.lineWidth=4
      c.beginPath()
      c.arc(this.gateX+10,this.gateY-18,27,-2.1,.55)
      c.stroke()
      box(this.gateX+15,this.gateY-45,5,37,'#d6aa73')
    }
    this.drawRain(c,time)
    if(this.impactTimer>0) {
      box(110,106,260,57,ink)
      text('¡ATROPELLO!  -1 VIDA',240,130,17,'#ffbf6e')
      text('VUELVES A LA ACERA',240,151,12)
    }
    if(this.gateFlagFlash>0) {
      c.fillStyle='rgba(255,60,55,0.2)'
      c.fillRect(0,35,480,250)
      text('¡GOLPE DE BANDERA!  -1 VIDA',240,205,15,'#fff0bf')
    }
    if(this.pointsTimer>0) text(this.gateBonusAwarded?'+500 BONUS':'+'+this.pointsEarned,
      240,220,17,'#ffe178')
    box(0,0,480,34,ink)
    text('PUERTA DE CARLOS V',240,14,14,'#ffcf83')
    text('VIDAS '+this.lives+'   PUNTOS '+this.score+'   EXCURSIÓN '+
      this.gateEnemies.filter(enemy=>!enemy.defeated).length,240,29,11)
    box(15,295,450,22,ink)
    text(this.phase==='complete'?'¡HAS LLEGADO! · ESPACIO PARA REPETIR':
      this.lives===0?'SIN VIDAS · ESPACIO PARA REINICIAR':
      this.gateEnemies.every(enemy=>enemy.defeated)?
        'PASA BAJO LA PUERTA · BONUS +500':
        'CRUZA · X BATE · DERROTA A LOS 4',240,310,11)
    this.surface.refresh()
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

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    if (this.season && this.phase !== 'bridge') {
      this.updateFinalApproach(time, dt)
      return
    }
    this.swingTimer = Math.max(0, this.swingTimer - dt)
    this.swingCooldown = Math.max(0, this.swingCooldown - dt)
    this.pointsTimer = Math.max(0, this.pointsTimer - dt)
    for (const explosion of this.explosions) explosion.timer -= dt
    this.explosions = this.explosions.filter(explosion => explosion.timer > 0)
    this.impactTimer = Math.max(0, this.impactTimer - dt)
    if (this.season && this.dialogueIndex < 0 && this.impactTimer === 0 &&
        this.lives > 0 && this.distance < length &&
        (this.keys.up.isDown || this.keys.down.isDown)) {
      if (!this.started) this.audio.start()
      this.started = this.running = true
    }
    const accelerating = this.keys.up.isDown
    const slowing = this.keys.down.isDown || this.mobileBack
    const direction = this.running || accelerating || slowing ? 1 : 0
    const moving = Boolean(this.season && this.running && this.dialogueIndex < 0 &&
      this.lives > 0 && this.impactTimer === 0 && direction !== 0)
    if (moving) {
      const baseSpeed = Math.abs(this.lane) < ROAD_EDGE ? 5 : 8
      const speed = Phaser.Math.Clamp(baseSpeed + (accelerating ? 3 : 0) - (slowing ? 2 : 0), 2, 11)
      this.distance = Phaser.Math.Clamp(this.distance + direction * dt * speed, 0, length)
      this.travel += dt * speed
      if (this.distance === length) {
        this.phase = 'gate'
        this.gateX = 380
        this.gateY = 258
        this.gateTargetX = this.gateTargetY = null
        this.invulnerable = 1
      }
    }
    const touch = this.input.activePointer
    const dir = this.mobileLeft || this.mobileRight
      ? Number(this.mobileRight) - Number(this.mobileLeft)
      : touch.isDown ? Phaser.Math.Clamp((touch.x - 240) / 95, -1, 1)
      : Number(this.keys.right.isDown) - Number(this.keys.left.isDown)
    if (this.started && this.lives > 0 && this.impactTimer === 0) this.lane = Phaser.Math.Clamp(this.lane + dir * dt * 2.8, -2.25, 2.25)
    if (this.running) {
      for (const car of this.cars) {
        car.z += car.speed * dt
        if (car.z < this.distance - 8) car.z = Math.min(length, this.distance + 48 + Math.random() * 85)
      }
      for (const pedestrian of this.pedestrians) {
        pedestrian.z -= pedestrian.speed * dt
        if (pedestrian.z < this.distance - 6) {
          pedestrian.z = Math.min(length, this.distance + 38 + Math.random() * 75)
          pedestrian.defeated = false
        }
      }
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    if (this.running && this.invulnerable === 0) {
      for (const car of this.cars) {
        if (Math.abs(car.z - this.distance - PLAYER_DEPTH) < (car.kind === 'truck' ? 4.5 : 3.2) &&
            Math.abs(car.lane - this.lane) < (car.kind === 'truck' ? 0.67 : 0.5)) {
          this.lives--
          this.audio.collision(car.kind === 'truck')
          if (car.kind === 'truck') {
            this.distance = 0
            this.lane = -2.25
            this.running = false
            this.impactTimer = 1.8
            this.invulnerable = 2
            car.z = 90
          } else {
            this.invulnerable = 1.5
            if (this.lives === 0) this.running = false
          }
          break
        }
      }
    }
    if (this.season === 'winter' && this.phase === 'bridge' &&
        this.running && this.dialogueIndex < 0) {
      for (const pedestrian of this.pedestrians) {
        if (pedestrian.kind === 'selor' && !pedestrian.defeated &&
            Math.abs(pedestrian.z-this.distance-PLAYER_DEPTH)<2.7 &&
            Math.abs(pedestrian.lane-this.lane)<0.48) {
          pedestrian.defeated=true
          this.dialogueIndex=this.seloresMet%3
          this.seloresMet++
          this.running=false
          this.audio.talk()
          break
        }
      }
    }
    this.audio.update(dt, this.running && this.impactTimer === 0 &&
      this.lives > 0 && this.dialogueIndex < 0,this.season==='winter')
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
    const left = length - d
    const shift = this.lane * 55 * Math.min(1,left/18)
    const winter=this.season === 'winter'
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
    for(let i=-10;i<=10;i++){
      if(!i) continue
      const x=i*27-13
      const h=28+Math.abs(i*17)%19
      box(x,-h,27,h,winter
        ? ['#b2b7bc','#d5d8d0','#a2adb8','#d4c7bc','#b8c5c6'][Math.abs(i+3)%5]
        : ['#edbd91','#fff0d6','#cc7462','#ebdcd0','#e6a862'][Math.abs(i+3)%5])
      for(let j=0;j<6;j++) box(x+j-1,-h-j,29-j*2,1,winter?'#465563':j===0?ink:'#834654')
      box(x+17,-h-8,4,6,'#c78567')
      for(let y=-h+3;y<-9;y+=9){
        box(x+2,y-1,23,9,'#fff4d9')
        for(let k=0;k<5;k++) {
          box(x+3+k*4,y,3,6,'#47607a')
          box(x+3+k*4,y,3,2,'#91bac6')
        }
        box(x+1,y+7,25,1,'#946d65')
      }
      box(x+10,-8,7,8,ink)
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

    // Project the road one horizontal scanline at a time.
    for(let y=Math.ceil(end);y<320;y++){
      const p=y-145
      const z=d+540/p-5
      const mid=240-shift*p/108
      const strip=(w:number,color:string)=>box(mid-w*p,y,w*p*2,1,color)
      strip(PAVEMENT_EDGE,winter?'#414d59':'#443e53')
      strip(2.68,winter?'#7b858b':z%2<.12?'#937e80':'#dfb796')
      strip(2.3,winter?'#65737a':'#b39a8b')
      strip(1.61,winter?'#9ca8a9':'#d7c6aa')
      strip(ROAD_EDGE,winter?'#485a68':Math.floor(z/6)%2?'#666680':'#60617b')
      if(z%6<3) strip(.026,cream)
      if (winter && Math.floor(z*2)%17===0) {
        for(const side of [-1,1]) box(mid+side*(1.9+(Math.floor(z)%5)*.11)*p,y,Math.max(1,p*.025),1,'#b1c2c8')
      }
    }
    for(const s of [-1,1]){
      const slope=s*PAVEMENT_EDGE-shift/108
      for(let z=length;z>=d-2;z-=.75){
        const p=540/(z-d+5)
        const x=240+slope*p
        box(x-p*.014,145+p*.56,Math.max(1,p*.028),p*.45,ink)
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
      for(let p=end-145;p<168;p+=.35){
        box(240+slope*p,145+p*.55,2,1+p*.04,ink)
        box(240+slope*p,145+p*.87,2,1+p*.025,ink)
        if(winter) box(240+slope*p,145+p*.53,2,1,'#a4b9bf')
      }
    }

    for (const car of [...this.cars].sort((a,b)=>b.z-a.z)) {
      const relative=car.z-d
      if(relative>0 && relative<length-d+5) {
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
      if (pedestrian.defeated || relative < 0 || relative > length-d+5) continue
      const p=540/(relative+5)
      if (p<2 || p>110) continue
      const px=240+(pedestrian.lane-shift/108)*p
      const groundY=145+p
      const dark=pedestrian.kind==='jevi'
      const selor=pedestrian.kind==='selor'
      const step=Math.sin(time*.008+pedestrian.z)*p*.08
      box(px-p*.13,groundY-p*.23,p*.1,p*.25+step,ink)
      box(px+p*.03,groundY-p*.23,p*.1,p*.25-step,ink)
      box(px-p*.18,groundY-p*.61,p*.36,p*.39,selor?'#536375':dark?'#161722':'#f2eee2')
      box(px-p*.12,groundY-p*.84,p*.24,p*.24,'#edb08b')
      box(px-p*.14,groundY-p*.87,p*.28,p*.1,selor?'#44495a':dark?'#11121d':'#6d4142')
      box(px-p*.25,groundY-p*.56,p*.08,p*.27,'#edb08b')
      box(px+p*.17,groundY-p*.56,p*.08,p*.27,'#edb08b')
      if (selor) {
        box(px-p*.19,groundY-p*.64,p*.38,p*.08,'#28495b')
        box(px-p*.09,groundY-p*.61,p*.18,p*.17,'#c7a582')
        box(px+p*.1,groundY-p*.56,p*.06,p*.3,'#c7a582')
        box(px-p*.18,groundY-p*.26,p*.36,p*.06,'#364c58')
        box(px-p*.19,groundY-p*.03,p*.16,p*.07,'#263746')
        box(px+p*.03,groundY-p*.03,p*.16,p*.07,'#263746')
      } else if (dark) {
        // Long hair, black clothes, metal band print and studded belt.
        box(px-p*.16,groundY-p*.82,p*.08,p*.37,'#11121d')
        box(px+p*.08,groundY-p*.82,p*.08,p*.37,'#11121d')
        box(px-p*.08,groundY-p*.52,p*.16,p*.06,'#d7d4ca')
        box(px-p*.025,groundY-p*.49,p*.05,p*.12,'#e84c5f')
        box(px-p*.16,groundY-p*.27,p*.32,p*.045,'#bbc3c8')
        box(px-p*.14,groundY-p*.025,p*.13,p*.07,'#20202d')
        box(px+p*.02,groundY-p*.025,p*.13,p*.07,'#20202d')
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
      if (relative > length-d+5) continue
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
    const stride=moving?Math.sin(this.travel*1.85):0
    const y=250-Math.abs(stride)*4
    if(this.invulnerable===0 || Math.floor(time/100)%2===0) {
    box(x-18,251,36,5,'#393953')
    for(const s of [-1,1]){
      const lift=Math.max(0,stride*s)*12
      box(x+s*6-4,y-22,8,23-lift,ink)
      box(x+s*6-4,y-4-lift,9,6,cream)
      box(x+s*6-4,y-lift,9,3,'#f54b43')
      box(x+s*14-4,y-38+s*stride*6,8,16,'#a32143')
      box(x+s*14-3,y-23+s*stride*6,6,6,'#ffb180')
    }
    box(x-11,y-42,22,25,'#b72140')
    box(x-10,y-42,20,20,'#ff493c')
    box(x-11,y-39,22,3,cream)
    text('7',x,y-24,13)
    box(x-8,y-57,16,16,'#402339')
    box(x-10,y-55,20,5,'#ff443c')
    box(x-7,y-59,14,5,'#ff6542')
    box(x-4,y-53,8,2,cream)
    if (winter) {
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
    text('PUERTA DE CARLOS V',406,16,11)
    box(0,25,480,32,'#111a31')
    box(0,55,480,2,'#ffb956')
    text('VIDAS  '+this.lives,64,46,15,'#ffdb70')
    text('PUNTOS  '+this.score,178,46,15,'#ffffff')
    if (winter) {
      text('SELORES  '+this.seloresMet,369,46,15,'#a9eeef')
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
    box(115,11,205,3,'#526384')
    box(115,11,205*d/length,3,'#ffbd56')
    box(113+205*d/length,8,6,9,cream)
    if (this.impactTimer > 0) {
      c.fillStyle = 'rgba(255, 40, 35, 0.22)'
      c.fillRect(0,25,480,295)
      box(78,115,324,74,ink)
      text('¡IMPACTO DE CAMIÓN!',240,142,19,'#ffb35a')
      text('-1 VIDA  ·  VUELVES AL INICIO',240,166,13,cream)
    }
    if(!this.started || d===length || this.lives===0){
      box(65,270,350,39,ink)
      text(this.lives===0?'SIN VIDAS':d?'¡META!  ·  PUERTA DE CARLOS V':'VIVEIRO  ·  PUENTE DE LA MISERICORDIA',240,286,13,'#ffcc6c')
      text('ESPACIO O TOCA PARA '+(d || this.lives===0?'REPETIR':'CORRER'),240,301,11)
    } else if (this.impactTimer === 0) {
      box(28,275,424,35,ink)
      text('↑ ACELERAR   ↓ FRENAR   ← → CRUZAR',240,289,11,'#ffcc6c')
      text(winter?'NORDÉS  ·  ESPACIO PAUSA  ·  '+Math.floor(d/length*100)+'%':
        'X BATE   ESPACIO PAUSA   ·   '+Math.floor(d/length*100)+'%',240,304,11)
    }
    if (this.dialogueIndex >= 0 && winter) {
      const lines = [
        ['¡Ollo co Nordés!', 'Hoxe sopra que leva ata os pensamentos.'],
        ['Este vento vén do nordeste.', 'Agarra ben o paraugas, rapaz.'],
        ['Co Nordés, ata a ría se encrespa.', 'Vai amodo pola ponte.'],
      ]
      box(36,209,408,75,ink)
      box(40,213,400,67,'#34485b')
      text('SELOR',240,231,13,'#ffcf83')
      text(lines[this.dialogueIndex][0],240,251,12)
      text(lines[this.dialogueIndex][1],240,266,10)
      box(87,283,306,25,ink)
      text('ESPACIO O TOCA PARA CONTINUAR',240,300,11,'#ffcf83')
    }
    if (!this.season) {
      box(0,0,480,320,'#10172c')
      text('MERCYBRIDGE',240,60,28,'#ffb956')
      text('ELIGE UNA ESTACIÓN',240,89,13,'#fff3ce')
      box(28,112,202,144,'#edaa6c')
      box(250,112,202,144,'#b9dbe5')
      box(34,118,190,132,'#384568')
      box(256,118,190,132,'#273b59')
      box(53,132,147,32,'#e98276')
      box(278,132,147,32,'#edf5e9')
      text('VERANO',129,188,22,'#ffce87')
      text('INVIERNO',350,188,22,'#d8f6ff')
      text('SOL Y RÍA',129,221,12,'#fff3ce')
      text('LLUVIA Y NORDÉS',350,221,12,'#fff3ce')
      text('TOCA UNA OPCIÓN O PULSA 1 / 2',240,285,12,'#fff3ce')
    }
    this.surface.refresh()
  }
}

