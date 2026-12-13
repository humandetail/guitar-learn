import { useEffect, useRef, useState } from 'react'
import ChordDiagram from './ChordDiagram'
import { builtinChords } from './chords'
import { Button } from './components/ui/button'
import { MetronomeClock } from './metronome-clock'
import type { Settings } from './model'

const patterns = ['Em Am', 'Am C', 'G C', 'Am C G Em']
const resultKey = 'guitar-learn.transitions.v1'

export default function ChordTransitions({ settings, active }: { settings: Settings; active: boolean }) {
  const [pattern, setPattern] = useState(patterns[0])
  const [bpm, setBpm] = useState(60)
  const [phase, setPhase] = useState<'idle' | 'running' | 'finished'>('idle')
  const [beat, setBeat] = useState(0)
  const [message, setMessage] = useState('')
  const [last, setLast] = useState(() => {
    try { return localStorage.getItem(resultKey) }
    catch { return null }
  })
  const clock = useRef<MetronomeClock | null>(null)
  const sequence = pattern.split(' ')
  const bar = Math.floor(beat / 4)
  const running = phase === 'running'
  const changes = bpm / 4 - 1

  function stop() {
    clock.current?.stop()
    clock.current = null
    setPhase('idle')
    setBeat(0)
  }

  useEffect(() => {
    function pause() {
      if (clock.current) stop()
    }
    function hide() {
      if (document.hidden) pause()
    }
    if (!active && phase === 'running') stop()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', pause)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', pause)
      clock.current?.stop()
      clock.current = null
    }
  }, [active])

  async function start() {
    let first: number | undefined
    const timer = new MetronomeClock({ bpm, beats: 4, subdivision: 1 }, (_, rhythm, time) => {
      first ??= time
      const position = Math.round((time - first) * rhythm.bpm / 60)
      if (position >= bpm) {
        stop()
        setPhase('finished')
      } else setBeat(position)
    }, () => {
      stop()
      setMessage('声音已中断，请重新开始。')
    })
    timer.sound(settings.sound)
    clock.current = timer
    setMessage('')
    setPhase('running')
    try { await timer.start() }
    catch {
      if (clock.current !== timer) return
      stop()
      setMessage('节拍器无法启动，请检查浏览器声音设置。')
    }
  }

  return <div className="flex flex-col gap-4">
    <h2 className="text-xl font-semibold">和弦转换</h2>
    <p className="learning-intro">每拍向下扫一次，每 4 拍换和弦。记下准时换好、声音清楚的次数。{!settings.sound && '节拍器已静音。'}</p>
    <div className="flex flex-wrap gap-3">
      <select className="min-h-11 rounded-lg border px-3" aria-label="和弦组合" disabled={running} value={pattern} onChange={event => {
        stop()
        setPattern(event.target.value)
      }}>
        {patterns.map(value => <option key={value} value={value}>{value.split(' ').join(' → ')}</option>)}
      </select>
      <select className="min-h-11 rounded-lg border px-3" aria-label="转换速度" disabled={running} value={bpm} onChange={event => {
        stop()
        setBpm(Number(event.target.value))
      }}>
        {[40, 60, 80, 100, 120].map(value => <option key={value} value={value}>{value} BPM</option>)}
      </select>
    </div>
    {phase === 'finished' ? <form className="flex flex-col gap-3" onSubmit={event => {
      event.preventDefault()
      const count = Number(new FormData(event.currentTarget).get('success'))
      const result = `${pattern.split(' ').join(' → ')} · ${bpm} BPM · 成功 ${count} / ${changes} 次（${Math.round(count / changes * 100)}%）`
      try {
        localStorage.setItem(resultKey, result)
        setLast(result)
        setMessage('')
        stop()
      } catch { setMessage('成绩未保存，请重试。') }
    }}>
      <label>成功转换次数（共 {changes} 次）
        <input className="mt-2 block min-h-11 w-full rounded-lg border px-3" name="success" type="number" min="0" max={changes} required />
      </label>
      <Button>保存本轮成绩</Button>
      <Button type="button" variant="outline" onClick={stop}>放弃本轮</Button>
    </form> : <>
      <div className="grid grid-cols-2 gap-2 text-center">
        {[0, 1].map(offset => {
          const name = sequence[(bar + offset) % sequence.length]
          const chord = builtinChords.find(item => item.name === name)!
          return <div key={offset} className={offset ? 'min-w-0 text-slate-600' : 'min-w-0 rounded-xl bg-blue-50 text-[#254dff]'}>
            <div className="py-2">{offset ? '下一个' : '当前'} <strong className="text-2xl">{name}</strong></div>
            <ChordDiagram chord={chord} settings={settings} compact showStringButtons={false} />
          </div>
        })}
      </div>
      <div className="flex items-center justify-between tabular-nums">
        {[0, 1, 2, 3].map(index => <span key={index} className={running && beat % 4 === index ? 'rounded-full bg-[#254dff] px-3 py-1 text-white' : 'px-3 py-1'}>{index + 1}</span>)}
        <span>{60 - Math.floor(beat * 60 / bpm)} 秒</span>
      </div>
      <Button onClick={running ? stop : start}>{running ? '停止训练' : '开始 1 分钟训练'}</Button>
    </>}
    {message && <p role="alert">{message}</p>}
    {last && <p className="learning-local-note">上次自评 · {last}</p>}
  </div>
}
