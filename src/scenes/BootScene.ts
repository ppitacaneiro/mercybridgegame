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
type GateEnemy = { x: number; defeated: boolean; hitTimer: number; photoTimer: number; direction: number }

export class BootScene extends Phaser.Scene {
  private audio = new ArcadeAudio()
  private season: Season | null = null
  private phase: Phase = 'bridge'
  private gateX = 380
  private gateY = 258
  private gateTargetX: number | null = null
  private gateTargetY: number | null = null
  private gateEnemies: GateEnemy[] = [
    { x: 195, defeated: false, hitTimer: 0, photoTimer: 0, direction: 1 },
    { x: 225, defeated: false, hitTimer: 0, photoTimer: 0, direction: -1 },
    { x: 255, defeated: false, hitTimer: 0, photoTimer: 0, direction: 1 },
    { x: 285, defeated: false, hitTimer: 0, photoTimer: 0, direction: -1 },
  ]
  private gateBonusAwarded = false
  private gateTraffic = [
    { x: -90, y: 126, speed: 115, width: 36, color: '#e85b49' },
    { x: 590, y: 159, speed: -155, width: 54, color: '#e8a65a' },
    { x: -310, y: 126, speed: 140, width: 38, color: '#73b5bd' },
    { x: 810, y: 159, speed: -125, width: 36, color: '#e4d7b6' },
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
      const attackButton=document.querySelector<HTMLButtonElement>('#touch-controls button[data-action="bat"]')
      if(attackButton) {
        attackButton.textContent=season==='winter'?'PARAGUAS':'BATE'
        attackButton.setAttribute('aria-label',season==='winter'?'Golpear con el paraguas':'Golpear con el bate')
      }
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
      if (!this.season || !this.started || !this.running || this.lives === 0 ||
          this.swingCooldown > 0 || this.impactTimer > 0) return
      this.swingTimer = 0.5
      this.swingCooldown = this.phase === 'gate' ? 0.48 : 0.65
      this.audio.swing()
      if (this.phase === 'gate') {
        const target = this.gateEnemies.find(enemy =>
          !enemy.defeated && Math.hypot(enemy.x-this.gateX,180-this.gateY)<48)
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
          this.pointsEarned = pedestrian.kind === 'madrileño' ? 150 : 100
          this.score += this.pointsEarned
          if (pedestrian.kind === 'jevi') this.heavyHits++
          else if (pedestrian.kind === 'madrileño') this.fodechinchoHits++
          else this.seloresMet++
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
      { x: 195, defeated: false, hitTimer: 0, photoTimer: 0, direction: 1 },
      { x: 225, defeated: false, hitTimer: 0, photoTimer: 0, direction: -1 },
      { x: 255, defeated: false, hitTimer: 0, photoTimer: 0, direction: 1 },
      { x: 285, defeated: false, hitTimer: 0, photoTimer: 0, direction: -1 },
    ]
    this.gateBonusAwarded = false
    this.gateTraffic = this.season === 'winter' ? [
      { x: -110, y: 126, speed: 85, width: 65, color: '#b89566' },
      { x: 620, y: 159, speed: -95, width: 70, color: '#a67c56' },
      { x: -320, y: 126, speed: 100, width: 60, color: '#c4a06b' },
      { x: 830, y: 159, speed: -90, width: 68, color: '#a78862' },
    ] : [
      { x: -90, y: 126, speed: 115, width: 36, color: '#e85b49' },
      { x: 590, y: 159, speed: -155, width: 54, color: '#e8a65a' },
      { x: -310, y: 126, speed: 140, width: 38, color: '#73b5bd' },
      { x: 810, y: 159, speed: -125, width: 36, color: '#e4d7b6' },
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
    for (const enemy of this.gateEnemies) enemy.hitTimer=Math.max(0,enemy.hitTimer-dt)
    if (this.phase==='gate') {
      if (this.running && this.lives>0) {
        const minimumY=170
        const keyboardX=Number(this.keys.right.isDown || this.mobileRight)-
          Number(this.keys.left.isDown || this.mobileLeft)
        const keyboardY=Number(this.keys.down.isDown || this.mobileBack)-
          Number(this.keys.up.isDown)
        if (keyboardX || keyboardY) {
          this.gateTargetX=this.gateTargetY=null
          this.gateX=Phaser.Math.Clamp(this.gateX+keyboardX*95*dt,15,465)
          this.gateY=Phaser.Math.Clamp(this.gateY+keyboardY*95*dt,minimumY,280)
        } else if (this.gateTargetX!==null && this.gateTargetY!==null) {
          const dx=this.gateTargetX-this.gateX
          const dy=this.gateTargetY-this.gateY
          const distance=Math.hypot(dx,dy)
          if (distance>3) {
            this.gateX+=dx/distance*Math.min(95*dt,distance)
            this.gateY+=dy/distance*Math.min(95*dt,distance)
            this.gateY=Phaser.Math.Clamp(this.gateY,minimumY,280)
          }
        }
        for (const vehicle of this.gateTraffic) {
          vehicle.x+=vehicle.speed*dt
          const depth=Phaser.Math.Clamp((vehicle.y-105)/75,0,1)
          const margin=vehicle.width*(.8+depth*1.6)/2+12
          if (vehicle.speed>0 && vehicle.x>480+margin) vehicle.x=-margin
          if (vehicle.speed<0 && vehicle.x< -margin) vehicle.x=480+margin
        }
      }
      this.invulnerable=Math.max(0,this.invulnerable-dt)
      this.impactTimer=Math.max(0,this.impactTimer-dt)
      if (this.running && this.lives>0 && this.invulnerable===0) {
        for(const vehicle of this.gateTraffic) {
          const depth=Phaser.Math.Clamp((vehicle.y-105)/75,0,1)
          const vehicleX=vehicle.x
          const vehicleY=190+depth*66
          const carScale=.8+depth*1.6
          if(Math.abs(this.gateY-vehicleY)<10*carScale+5 &&
            Math.abs(this.gateX-vehicleX)<vehicle.width*carScale/2+5) {
            this.lives--
            this.gateX=240
            this.gateY=267
            this.gateTargetX=this.gateTargetY=null
            this.invulnerable=2.8
            this.impactTimer=1
            this.audio.collision(vehicle.width>45)
            if(this.lives===0) this.running=false
            break
          }
        }
      }
      if(this.running && this.lives>0) {
        for(const enemy of this.gateEnemies) {
          if(enemy.defeated) continue
          enemy.x+=enemy.direction*(20+Math.sin(time*.002+enemy.x)*15)*dt
          if(enemy.x<115 || enemy.x>365) enemy.direction*=-1
          enemy.photoTimer+=dt
          if(enemy.photoTimer>1.8) enemy.photoTimer=-.4
        }
      }
      if (this.running && this.lives>0) {
        const blocker=this.gateEnemies.find(enemy=>!enemy.defeated &&
          Math.abs(enemy.x-this.gateX)<18 && this.gateY<207)
        if(blocker) {
          this.gateY=207
          this.gateTargetX=this.gateTargetY=null
        }
      }
      if(this.gateEnemies.every(enemy=>enemy.defeated) &&
          this.gateY<185 && Math.abs(this.gateX-240)<43 && this.lives>0) {
        this.phase='complete'
        this.running=false
        this.audio.finish()
      }
    }
    this.audio.update(dt,this.running && this.phase!=='complete' && this.lives>0,winter)

    this.drawFinalScene(c,time,winter)
    this.drawRain(c,time)
    if(this.impactTimer>0) {
      box(110,106,260,57,ink)
      text(winter?'¡CHOQUE CON TRONO!  -1 VIDA':'¡ATROPELLO!  -1 VIDA',240,130,17,'#ffbf6e')
      text('VUELVES A LA ACERA',240,151,12)
    }
    if(this.pointsTimer>0) text(this.gateBonusAwarded?'+500 BONUS':'+'+this.pointsEarned,
      240,220,17,'#ffe178')
    box(0,0,480,34,ink)
    text('PUERTA DE CARLOS V',240,14,14,'#ffcf83')
    text('VIDAS '+this.lives+'   PUNTOS '+this.score+'   '+(winter?'COFRADES ':'EXCURSIÓN ')+
      this.gateEnemies.filter(enemy=>!enemy.defeated).length,240,29,11)
    box(15,295,450,22,ink)
    text(this.phase==='complete'?'¡HAS LLEGADO! · ESPACIO PARA REPETIR':
      this.lives===0?'SIN VIDAS · ESPACIO PARA REINICIAR':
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
    box(0,271,480,6,winter?'#aaaead':'#b9b4a4')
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

    // La excursión se mueve delante de la puerta, sobre la acera opuesta.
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
      const y=180+bob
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
      const scale=Phaser.Math.Clamp(.56+(y-170)*.19/110,.56,.75)
      c.save()
      c.translate(x,y)
      c.scale(scale,scale)
      c.translate(-x,-y)
      box(x-13,y+29,27,3,'#3b4347')
      box(x-9,y+8,7,18,'#315477')
      box(x+3,y+8,7,18,'#315477')
      box(x-12,y+25,10,4,'#1a2636')
      box(x+2,y+25,10,4,'#1a2636')
      box(x-13,y-17,26,27,'#111720')
      box(x-10,y-14,20,18,'#272c34')
      box(x-1,y-12,2,18,'#92969a')
      box(x-8,y-5,16,2,'#14191f')
      box(x-15,y-14,4,22,'#dbaa87')
      box(x+11,y-14,4,22,'#dbaa87')
      box(x-10,y-32,20,16,'#e3b18d')
      box(x-11,y-39,22,10,'#d7ad49')
      for(const curlX of [-11,-5,2,8]) box(x+curlX,y-40,6,6,'#f4cf67')
      box(x-12,y-34,5,16,'#e8bc5c')
      box(x+7,y-34,5,16,'#e8bc5c')
      box(x-8,y-29,3,2,'#253240')
      box(x+5,y-29,3,2,'#253240')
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
    box(0,0,480,320,'#263751')
    box(0,31,480,36,'#374968')
    box(0,67,480,29,'#776979')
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
    box(0,175,480,145,'#a99d8d')
    for(let row=0;row<8;row++) {
      const y=181+row*row*2.7
      box(0,y,480,1,'#817d77')
      const step=18+row*8
      for(let x=(row%2)*step/2;x<480;x+=step) box(x,y,1,step*.42,'#8e8980')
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
      if(i%6===0) box(x+6*scale,y-9*scale,3*scale,8*scale,'#f4cb82')
    }
    // El jugador entra por la puerta y recibe a la multitud.
    box(236,265,14,19,'#315477')
    box(244,265,13,19,'#315477')
    box(231,241,30,27,'#161b23')
    box(235,243,22,22,'#30343b')
    box(245,245,2,18,'#9b9d9a')
    box(235,227,22,17,'#e1ae8d')
    box(232,220,27,8,'#e8bc5c')
    for(const curlX of [233,240,247,254]) box(curlX,218,6,5,'#f5d477')
    box(260,228,5,39,this.season==='winter'?'#687c8b':'#c69a66')
    this.drawCollie(c,279,280,.9,time)
    box(0,0,480,31,ink)
    text('¡HAS LLEGADO A LA PLAZA MAYOR!',240,20,16,'#ffd77d')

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

  private drawCollie(c: CanvasRenderingContext2D, x: number, feet: number,
      scale: number, time: number) {
    const box=(dx:number,dy:number,w:number,h:number,color:string) => {
      c.fillStyle=color
      c.fillRect(Math.round(dx),Math.round(dy),Math.round(w),Math.round(h))
    }
    const step=Math.sin(time*.018)
    c.save()
    c.translate(x,feet)
    c.scale(scale,scale)
    box(-18,-1,36,3,'#33414b')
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
    box(-10,-27,4,8,'#252d34')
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

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    if (this.phase === 'complete') {
      this.drawPlaza(time)
      return
    }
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
      const baseSpeed = Math.abs(this.lane) < ROAD_EDGE ? 3 : 4
      const speed = Phaser.Math.Clamp((baseSpeed + (accelerating ? 12 : 0) -
        (slowing ? 2 : 0))*(this.season === 'winter' ? .75 : 1), 1.5, 16)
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
    if (this.started && this.running && this.lives > 0 && this.impactTimer === 0 &&
        this.dialogueIndex < 0) {
      const wind=this.season === 'winter' ? .02+.015*Math.sin(time*.0015) : 0
      this.lane=Phaser.Math.Clamp(this.lane+(dir*2.8+wind)*dt,-2.25,2.25)
    }
    if (this.running) {
      for (const car of this.cars) {
        car.z += car.speed * dt
        if (car.z < this.distance - 8) car.z = Math.min(length, this.distance + 48 + Math.random() * 85)
      }
      for (const pedestrian of this.pedestrians) {
        if (pedestrian.kind === 'selor' && pedestrian.defeated) continue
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
    this.drawCollie(c,x>62?x-32:x+32,253,.95,time)
    if(this.invulnerable===0 || Math.floor(time/100)%2===0) {
    box(x-18,251,36,5,'#393953')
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
      text(winter?'X PARAGUAS  ·  ESPACIO PAUSA  ·  '+Math.floor(d/length*100)+'%':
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
