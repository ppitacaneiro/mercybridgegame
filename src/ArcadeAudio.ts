export class ArcadeAudio {
  private context?: AudioContext
  private noise?: AudioBuffer
  private step = 0
  private elapsed = 0
  muted = false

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
    if (!playing || !this.context || this.muted) return
    this.elapsed += dt
    // Original 3/4 arcade theme, inspired by the nautical character of
    // "Catro vellos mariñeiros" without reproducing its melody or recordings.
    const beat = 60/132/2
    const roots=[110,92.5,73.42,82.41,110,73.42,82.41,110]
    const chords=[
      [220,277.18,329.63], [185,220,277.18],
      [146.83,185,220], [164.81,207.65,246.94],
      [220,277.18,329.63], [146.83,185,220],
      [164.81,207.65,246.94], [220,277.18,329.63],
    ]
    const melody=[
      440,0,554.37,659.25,0,554.37,
      493.88,0,440,554.37,0,440,
      587.33,0,739.99,659.25,0,587.33,
      554.37,0,493.88,440,0,0,
      440,0,554.37,659.25,0,739.99,
      659.25,0,587.33,554.37,0,440,
      493.88,0,659.25,587.33,0,554.37,
      440,0,0,554.37,440,0,
    ]
    while (this.elapsed >= beat) {
      this.elapsed -= beat
      const step=this.step++%48
      const bar=Math.floor(step/6)
      const pulse=step%6
      if(pulse===0) {
        this.tone(roots[bar],.38,.05,'sawtooth')
        this.tone(45,.16,.11,'sine',0,-15)
      }
      if(pulse===3) this.tone(roots[bar]*1.5,.18,.025,'sawtooth')
      if(pulse%2===1) this.tone(chords[bar][Math.floor(pulse/2)],.15,.019,'square')
      if(pulse===4) this.burst(.095,.045,1100)
      if(pulse%2===1) this.burst(.028,.012,5100)
      if(windy && step%12===0) this.burst(.8,.021,130)
      if(melody[step]) this.tone(melody[step],.28,.032,'triangle')
    }
  }

  start() {
    this.unlock()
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
