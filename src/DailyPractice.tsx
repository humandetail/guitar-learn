import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import type { Settings } from './model'
import type { LessonTool } from './lessons'
import { exercises } from './exercises'
import TabExercise from './TabExercise'
import ChordTransitions from './ChordTransitions'

type Props = {
  active: boolean
  settings: Settings
  completed: string[]
  onBack: () => void
  onTool: (tool: LessonTool) => void
  onSongs: () => void
}

const key = 'guitar-learn.daily.v1'

function loadDay(day: string) {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const stored = JSON.parse(raw)
      if (stored.day === day && Array.isArray(stored.done) && stored.done.every((id: unknown) => typeof id === 'string')) {
        return { done: stored.done as string[], error: '' }
      }
    }
    return { done: [], error: '' }
  } catch { return { done: [], error: '无法读取今日练习记录。' } }
}

export default function DailyPractice({ active, settings, completed, onBack, onTool, onSongs }: Props) {
  const [day, setDay] = useState(() => new Date().toDateString())
  const [progress, setProgress] = useState(() => loadDay(day))
  const [selected, setSelected] = useState('')
  const screen = useRef<HTMLElement>(null)
  const warmup = completed.includes('chromatic') ? 'chromatic-cross' : 'tab-reading'
  const focus = completed.includes('first-chord') ? 'changes' : 'chromatic-one'
  const song = completed.includes('first-melody') ? 'songs' : 'first-melody'
  const tasks = [
    { id: 'tuner', name: '调准六根弦', minutes: 1 },
    { id: warmup, name: exercises[warmup].title, minutes: 3 },
    { id: focus, name: focus === 'changes' ? '和弦转换' : exercises[focus].title, minutes: 5 },
    { id: 'rhythm-rest', name: '节奏 · 弹、停、延长', minutes: 3 },
    { id: song, name: song === 'songs' ? '分级曲库跟弹' : '第一段短旋律', minutes: 8 },
  ]
  const done = tasks.filter(task => progress.done.includes(task.id))
  const minutes = done.reduce((total, task) => total + task.minutes, 0)

  useEffect(() => {
    if (!active) return
    function refreshDay() {
      const today = new Date().toDateString()
      if (day !== today) {
        setDay(today)
        setProgress(loadDay(today))
      }
    }
    refreshDay()
    const interval = window.setInterval(refreshDay, 1000)
    return () => clearInterval(interval)
  }, [active, day])

  useEffect(() => {
    if (active) screen.current?.closest('.page-content')?.scrollTo(0, 0)
  }, [active, selected])

  function toggle(id: string) {
    const next = progress.done.includes(id) ? progress.done.filter(item => item !== id) : [...progress.done, id]
    try {
      localStorage.setItem(key, JSON.stringify({ day, done: next }))
      setProgress({ done: next, error: '' })
    } catch { setProgress({ done: next, error: '今日进度未保存，刷新后可能丢失。' }) }
  }

  function openTask(id: string) {
    if (id === 'tuner') onTool({ target: 'tuner', label: '调音', returnLabel: '返回今日练习' })
    else if (id === 'songs') onSongs()
    else setSelected(id)
  }

  if (selected) return <section className="learning-screen" ref={screen}>
    <button className="learning-back" onClick={() => setSelected('')}><ArrowLeft size={16} />返回今日练习</button>
    {selected === 'changes' ? <ChordTransitions active={active} settings={settings} /> :
      <TabExercise exercise={exercises[selected]} active={active} reference={settings.reference} />}
  </section>

  return <section className="learning-screen" ref={screen} aria-label="今日练习">
    <button className="learning-back" onClick={onBack}><ArrowLeft size={16} />返回学习</button>
    <h1>今日练习</h1>
    <div className="learning-course-progress"><span>{done.length === tasks.length ? '今天练完了' : `已完成 ${done.length} / 5 项`}</span><span>计划剩余 {20 - minutes} 分钟</span></div>
    <div className="learning-progress-track"><span style={{ width: `${minutes * 5}%` }} /></div>
    {progress.error && <p role="alert">{progress.error}</p>}
    <ul className="divide-y divide-[#c7d1ec]">
      {tasks.map(task => <li key={task.id} className="flex items-center">
        <label className="flex min-h-14 min-w-11 items-center">
          <input type="checkbox" className="size-5 accent-[#254dff]" checked={progress.done.includes(task.id)} onChange={() => toggle(task.id)} aria-label={`完成${task.name}`} />
        </label>
        <button className="flex min-h-16 flex-1 items-center justify-between gap-2 text-left" onClick={() => openTask(task.id)}>
          <span>{task.name}</span><span className="flex shrink-0 items-center gap-1 text-sm text-slate-600">{task.minutes} 分钟<ChevronRight size={16} /></span>
        </button>
      </li>)}
    </ul>
    <p className="learning-local-note">练完后勾选。每天按本地日期更新，勾选不会改变课程进度。</p>
    {focus !== 'changes' && <button className="learning-repertoire-entry" onClick={() => setSelected('changes')}>和弦转换训练<ChevronRight size={18} /></button>}
  </section>
}
