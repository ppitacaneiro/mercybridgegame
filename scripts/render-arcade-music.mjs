import fs from 'node:fs'

const source = new URL('../src/assets/catro-vellos-marineiros.midi', import.meta.url)
const output = new URL('../src/assets/foliada-marinera.wav', import.meta.url)

// Render the licensed Folkoteca Galega MIDI score with its pitches and rhythmic proportions.
const midi = fs.readFileSync(source)
if (midi.toString('ascii', 0, 4) !== 'MThd') throw new Error('Invalid MIDI file')
const ticksPerBeat = midi.readUInt16BE(12)
if (ticksPerBeat & 0x8000) throw new Error('Unsupported MIDI timing format')

let offset = 8 + midi.readUInt32BE(4)
const tracks = []
const tempos = []
let beatsPerBar = 3

function readVariable() {
  let value = 0
  let byte
  do {
    byte = midi[offset++]
    value = (value << 7) | (byte & 127)
  } while (byte & 128)
  return value
}

while (offset < midi.length) {
  if (midi.toString('ascii', offset, offset + 4) !== 'MTrk') throw new Error('Invalid MIDI track')
  const end = offset + 8 + midi.readUInt32BE(offset + 4)
  offset += 8
  let tick = 0
  let runningStatus = 0
  const active = new Map()
  const notes = []

  while (offset < end) {
    tick += readVariable()
    let status = midi[offset]
    if (status & 128) {
      offset++
      if (status < 240) runningStatus = status
    } else {
      status = runningStatus
    }

    if (status === 255) {
      const type = midi[offset++]
      const length = readVariable()
      if (type === 0x51) tempos.push({tick, microseconds: midi.readUIntBE(offset, 3)})
      if (type === 0x58) beatsPerBar = midi[offset]
      offset += length
      continue
    }
    if (status === 240 || status === 247) {
      const length = readVariable()
      offset += length
      continue
    }

    const kind = status & 240
    const channel = status & 15
    const pitch = midi[offset++]
    const velocity = kind === 192 || kind === 208 ? 0 : midi[offset++]
    const key = `${channel}:${pitch}`
    if (kind === 144 && velocity > 0) {
      if (active.has(key)) throw new Error('Overlapping MIDI notes')
      active.set(key, {pitch, velocity, start: tick})
    } else if (kind === 128 || kind === 144) {
      const note = active.get(key)
      if (!note) throw new Error('Unmatched note release')
      notes.push({...note, end: tick})
      active.delete(key)
    }
  }
  if (active.size) throw new Error('Unclosed MIDI notes')
  if (notes.length) tracks.push(notes)
}

if (tracks.length !== 2 || tempos.length !== 1 || tempos[0].tick !== 0 || beatsPerBar !== 3) {
  throw new Error('Unexpected structure in the reference score')
}
const tempoMultiplier = 1.10
const secondsPerTick = tempos[0].microseconds / 1e6 / ticksPerBeat / tempoMultiplier
const notes = tracks.flat()
const firstTick = Math.min(...notes.map(note => note.start))
const lastTick = Math.max(...notes.map(note => note.end))
const barTicks = ticksPerBeat * beatsPerBar
const loopTicks = Math.ceil((lastTick - firstTick) / barTicks) * barTicks
const sampleRate = 32000
const sampleCount = Math.ceil(loopTicks * secondsPerTick * sampleRate)
const mix = new Float32Array(sampleCount)
const tableSize = 2048
const tables = new Map()

function instrumentTable(pitch, kind) {
  const key = `${pitch}:${kind}`
  if (tables.has(key)) return tables.get(key)
  const frequency = 440 * 2 ** ((pitch - 69) / 12)
  const table = new Float32Array(tableSize)

  if (kind === 'triangle') {
    for (let i = 0; i < tableSize; i++) {
      table[i] = 1 - 4 * Math.abs(i / tableSize - 0.5)
    }
  } else {
    const duty = kind === 'square' ? 0.5 : 0.25
    const harmonics = Math.min(64, Math.floor((sampleRate / 2 - 200) / frequency))
    let peak = 0
    for (let i = 0; i < tableSize; i++) {
      const phase = i / tableSize
      let value = 0
      for (let harmonic = 1; harmonic <= harmonics; harmonic++) {
        value += 4 * Math.sin(Math.PI * harmonic * duty) / (Math.PI * harmonic)
          * Math.cos(2 * Math.PI * harmonic * (phase - duty / 2))
      }
      table[i] = value
      peak = Math.max(peak, Math.abs(value))
    }
    for (let i = 0; i < tableSize; i++) table[i] /= peak
  }

  const instrument = {table, increment: frequency * tableSize / sampleRate}
  tables.set(key, instrument)
  return instrument
}

function renderNote(note, pitch, kind, amplitude, shortBass = false) {
  const start = Math.round((note.start - firstTick) * secondsPerTick * sampleRate)
  const naturalEnd = Math.round((note.end - firstTick) * secondsPerTick * sampleRate)
  const end = Math.min(sampleCount, shortBass
    ? Math.min(naturalEnd, start + Math.round(0.16 * sampleRate))
    : naturalEnd)
  const length = end - start
  if (length <= 0) return

  const attack = Math.max(1, Math.min(Math.round(0.005 * sampleRate), Math.floor(length / 3)))
  const release = Math.max(1, Math.min(Math.round(0.012 * sampleRate), Math.floor(length / 3)))
  const {table, increment} = instrumentTable(pitch, kind)
  const level = amplitude * note.velocity / 90
  let phase = 0

  for (let i = 0; i < length; i++) {
    const envelope = Math.min(1, i / attack, (length - 1 - i) / release)
    const index = Math.floor(phase)
    const fraction = phase - index
    const value = table[index] * (1 - fraction) + table[(index + 1) % tableSize] * fraction
    mix[start + i] += level * envelope * value
    phase = (phase + increment) % tableSize
  }
}

// The square and pulse channels play the two complete voices from the score.
// The triangle bass doubles the first voice two octaves below it.
for (const note of tracks[0]) {
  renderNote(note, note.pitch, 'square', 0.28)
  renderNote(note, note.pitch - 24, 'triangle', 0.095, true)
}
for (const note of tracks[1]) {
  renderNote(note, note.pitch, 'pulse', 0.11)
}

// A quiet noise channel marks the score's existing triple meter.
let seed = 0x1977
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 0x80000000 - 1
}

for (let tick = Math.ceil(firstTick / ticksPerBeat) * ticksPerBeat; tick < lastTick; tick += ticksPerBeat) {
  const downbeat = tick % barTicks === 0
  const start = Math.round((tick - firstTick) * secondsPerTick * sampleRate)
  const duration = Math.round((downbeat ? 0.07 : 0.032) * sampleRate)
  let state = 0
  for (let i = 0; i < duration && start + i < sampleCount; i++) {
    const noise = random()
    state = state * 0.78 + noise * 0.22
    const envelope = Math.min(1, i / (0.003 * sampleRate)) * (1 - i / duration) ** 2
    const time = i / sampleRate
    const value = downbeat
      ? 0.028 * state + 0.034 * Math.sin(2 * Math.PI * (95 * time - 220 * time ** 2))
      : 0.023 * (noise - state)
    mix[start + i] += value * envelope
  }
}

let peak = 0
for (const sample of mix) peak = Math.max(peak, Math.abs(sample))
const gain = 0.72 / peak
const pcm = Buffer.alloc(sampleCount * 2)
for (let i = 0; i < mix.length; i++) {
  pcm.writeInt16LE(Math.round(mix[i] * gain * 32767), i * 2)
}

function chunk(tag, data) {
  const header = Buffer.alloc(8)
  header.write(tag, 0, 'ascii')
  header.writeUInt32LE(data.length, 4)
  return Buffer.concat([header, data, Buffer.alloc(data.length % 2)])
}

function info(tag, value) {
  return chunk(tag, Buffer.from(value + '\0', 'utf8'))
}

const format = Buffer.alloc(16)
format.writeUInt16LE(1, 0)
format.writeUInt16LE(1, 2)
format.writeUInt32LE(sampleRate, 4)
format.writeUInt32LE(sampleRate * 2, 8)
format.writeUInt16LE(2, 12)
format.writeUInt16LE(16, 14)

const sourceUrl = 'https://folkotecagalega.gal/pezas/valses/catro-vellos-marineiros/catro-vellos-marineiros-partitura'
const metadata = Buffer.concat([
  Buffer.from('INFO'),
  info('INAM', 'Catro vellos mariñeiros — Mercy Bridge, versión 8 bits'),
  info('IART', 'Partitura: Folkoteca Galega; adaptación sonora para Mercy Bridge'),
  info('ICOP', 'Partitura: CC BY-NC 4.0 — https://folkotecagalega.gal/licenza'),
  info('ICMT', 'Fonte: Folkoteca Galega — ' + sourceUrl + ' | Adaptación de timbres e acompañamento; melodía da partitura MIDI e tempo un 10 % máis rápido.'),
])
const body = Buffer.concat([Buffer.from('WAVE'), chunk('fmt ', format), chunk('data', pcm), chunk('LIST', metadata)])
const riff = Buffer.alloc(8)
riff.write('RIFF', 0, 'ascii')
riff.writeUInt32LE(body.length, 4)
fs.writeFileSync(output, Buffer.concat([riff, body]))
console.log(`Rendered ${tracks.map(track => track.length).join(' + ')} score notes, ${sampleCount / sampleRate} s.`)
