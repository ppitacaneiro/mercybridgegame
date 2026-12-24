export class ArcadeAudio {
  private context?: AudioContext
  private noise?: AudioBuffer
  private readonly music = new Audio(new URL('./assets/foliada-marinera.wav', import.meta.url).href)
  private playing = false
  private windElapsed = 0
  muted = false

  constructor() {
    this.music.loop = true
    this.music.volume = .24
    this.music.preload = 'auto'
  }

  unlock() {
    if (!this.context) {
      this.context = new AudioContext()
      const buffer = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i=0;i<data.length;i++) data[i] = Math.random()*2-1
      this.noise = buffer
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }

  toggleMute() {
    this.muted = !this.muted
    if (!this.muted) this.unlock()
    this.syncMusic()
  }

  get musicActive() {
    return !this.muted && !this.music.paused
  }

  playMusic() {
    this.playing = true
    this.syncMusic()
  }

  toggleMenuMusic() {
    if (!this.muted && this.music.paused) {
      // An explicit gesture also unlocks playback when autoplay was denied.
      this.playMusic()
    } else {
      this.toggleMute()
    }
  }

  private syncMusic() {
    if (this.playing && !this.muted) {
      // Start on the user's input and resume from the same point after a pause.
      void this.music.play().catch(() => undefined)
    } else {
      this.music.pause()
    }
  }

  private tone(frequency: number, duration: number, volume: number,
    wave: OscillatorType = 'square', delay = 0, slide = 0) {
    const ctx = this.context
    if (!ctx || this.muted) return
    const at = ctx.currentTime + delay
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(frequency, at)
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30,frequency+slide),at+duration)
    gain.gain.setValueAtTime(0.0001,at)
    gain.gain.exponentialRampToValueAtTime(volume,at+.008)
    gain.gain.exponentialRampToValueAtTime(0.0001,at+duration)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(at)
    oscillator.stop(at+duration+.01)
  }

  private burst(duration: number, volume: number, highpass: number, delay = 0) {
    const ctx = this.context
    if (!ctx || !this.noise || this.muted) return
    const at=ctx.currentTime+delay
    const source=ctx.createBufferSource()
    const filter=ctx.createBiquadFilter()
    const gain=ctx.createGain()
    source.buffer=this.noise
    filter.type='highpass'
    filter.frequency.value=highpass
    gain.gain.setValueAtTime(volume,at)
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration)
    source.connect(filter).connect(gain).connect(ctx.destination)
    source.start(at)
    source.stop(at+duration)
  }

  update(dt: number, playing: boolean, windy = false) {
    if (playing !== this.playing) {
      this.playing = playing
      this.syncMusic()
    }
    if (!playing || !this.context || this.muted) return
    if (windy) {
      this.windElapsed += dt
      if (this.windElapsed >= 2.7) {
        this.windElapsed = 0
        this.burst(.8,.021,130)
      }
    }
  }

  start() {
    this.unlock()
    this.playMusic()
    this.tone(392,.09,.07,'square')
    this.tone(523.25,.16,.07,'square',.1)
  }

  swing() {
    this.tone(360,.12,.065,'sawtooth',0,-230)
    this.burst(.09,.035,1800)
  }

  explosion() {
    this.burst(.42,.2,180)
    this.tone(110,.35,.13,'sawtooth',0,-75)
    this.tone(660,.1,.07,'square',.04,-400)
  }

  talk() {
    this.tone(294,.11,.055,'triangle')
    this.tone(349,.11,.055,'triangle',.13)
    this.tone(330,.16,.055,'triangle',.26)
  }

  collision(truck: boolean) {
    this.burst(truck?.6:.3,.23,truck?80:280)
    this.tone(truck?75:150,truck?.5:.23,.15,'sawtooth',0,truck?-40:-95)
  }

  finish() {
    for (const [i,note] of [392,493.88,587.33,783.99].entries())
      this.tone(note,.32,.09,'square',i*.15)
  }
}
