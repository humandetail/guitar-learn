import { isMicrophoneActive, registerReferenceStop } from './audio-bus'
import { midiFrequency, openMidi } from './model'
import { stopReferenceAudio } from './reference-audio'
import type { TabExerciseData } from './exercises'

let stopCurrent: (() => void) | null = null
export function stopExerciseAudio() { stopCurrent?.() }
registerReferenceStop(stopExerciseAudio)

export async function playExercise({ exercise, bpm, reference, loop = false, increment = 0, onEvent, onEnd }: {
  exercise: TabExerciseData; bpm: number; reference: number; loop?: boolean; increment?: number
  onEvent: (index: number, round: number, speed: number, countIn: number) => void; onEnd: () => void
}): Promise<() => void> {
  if (isMicrophoneActive()) throw new Error('麦克风检测中，请先停止检测再播放示范。')
  if (document.hidden) throw new Error('请回到课程页面后再播放示范。')
  if (!Number.isFinite(bpm) || bpm < 30 || bpm > 120) throw new Error('请选择 30–120 BPM 的示范速度。')
  stopExerciseAudio()
  stopReferenceAudio()
  const context = new AudioContext()
  const voices = new Set<OscillatorNode>()
  let stopped = false
  let frame = 0
  const stop = () => {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('pagehide', stop)
    context.removeEventListener('statechange', interrupted)
    for (const voice of voices) { try { voice.stop() } catch { /* Already ended. */ } }
    void context.close().catch(() => {})
    if (stopCurrent === stop) stopCurrent = null
    onEnd()
  }
  const hide = () => { if (document.hidden) stop() }
  const interrupted = () => { if (context.state !== 'running') stop() }
  stopCurrent = stop
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('pagehide', stop)
  try {
    await context.resume()
    if (stopped) return stop
    if (document.hidden || isMicrophoneActive()) { stop(); return stop }
    context.addEventListener('statechange', interrupted)
    let cursor = context.currentTime + .06
    let round = 0
    const queue: { at: number; index: number; round: number; speed: number; countIn: number }[] = []
    if (loop) {
      for (let beat = 1; beat <= exercise.beatsPerBar; beat++) {
        const click = context.createOscillator()
        const gain = context.createGain()
        click.frequency.value = beat === 1 ? 1200 : 800
        gain.gain.setValueAtTime(.12, cursor)
        gain.gain.exponentialRampToValueAtTime(.001, cursor + .025)
        click.connect(gain).connect(context.destination)
        voices.add(click)
        click.onended = () => { voices.delete(click); click.disconnect(); gain.disconnect() }
        click.start(cursor)
        click.stop(cursor + .03)
        queue.push({ at: cursor, index: 0, round: 1, speed: bpm, countIn: beat })
        cursor += 60 / bpm
      }
    }
    const totalBeats = exercise.events.reduce((sum, event) => sum + event.beats, 0)
    function scheduleRound() {
      const speed = Math.min(120, bpm + round * increment)
      round++
      const secondsPerBeat = 60 / speed
      let beatCursor = 0
      for (const [eventIndex, event] of exercise.events.entries()) {
        queue.push({ at: cursor, index: eventIndex, round, speed, countIn: 0 })
        const duration = event.beats * secondsPerBeat
        for (const note of event.notes) {
          const voice = context.createOscillator()
          const envelope = context.createGain()
          const at = cursor
          // A string cannot keep its old pitch after it is plucked again. Also
          // stop at an explicit rest or the end of the selected practice range.
          let availableBeats = totalBeats - beatCursor
          let followingBeat = event.beats
          for (let next = eventIndex + 1; next < exercise.events.length; next++) {
            const following = exercise.events[next]
            if (!following.notes.length || following.notes.some(item => item.string === note.string)) {
              availableBeats = followingBeat
              break
            }
            followingBeat += following.beats
          }
          const soundingBeats = Math.min(note.sustainBeats ?? event.beats, availableBeats)
          const release = at + soundingBeats * secondsPerBeat * .94
          voice.type = 'triangle'
          voice.frequency.value = midiFrequency(openMidi[6 - note.string] + note.fret, reference)
          envelope.gain.setValueAtTime(0, at)
          const balance = note.role === 'fill' ? .55 : note.role === 'bass' ? .8 : 1
          envelope.gain.linearRampToValueAtTime(.13 * balance / Math.sqrt(event.notes.length), at + .012)
          envelope.gain.exponentialRampToValueAtTime(.0001, release)
          voice.connect(envelope).connect(context.destination)
          voice.onended = () => { voices.delete(voice); voice.disconnect(); envelope.disconnect() }
          voices.add(voice)
          voice.start(at); voice.stop(release + .01)
        }
        cursor += duration
        beatCursor += event.beats
      }
    }
    scheduleRound()
    const tick = () => {
      if (stopped) return
      const now = context.currentTime
      if (loop && now + .3 >= cursor) {
        if (now > cursor) cursor = now + .03
        scheduleRound()
      }
      if (now >= cursor) { stop(); return }
      while (queue.length && queue[0].at <= now) {
        const event = queue.shift()!
        onEvent(event.index, event.round, event.speed, event.countIn)
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return stop
  } catch {
    stop()
    throw new Error('示范声音无法启动，请检查浏览器声音设置后重试。')
  }
}
