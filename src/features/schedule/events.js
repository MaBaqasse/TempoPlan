// P3 : dates et evenements du calendrier
import { toLocalISO, toMs, MIN } from '@/lib/planningCore'

export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const weekStart = (d) => addDays(d, -((d.getDay() + 6) % 7)) // lundi
export const sameDay = (a, b) => a.toDateString() === b.toDateString()

// Activites placees d'un jour, avec repetition des activites fixes et conflits.
export function eventsOfDay(activities, day) {
  const list = activities.flatMap((a) => {
    if (!a.start || a.status === 'annulee') return []
    const start = new Date(a.start)
    const gap = Math.round((addDays(day, 0) - addDays(start, 0)) / (24 * 60 * MIN))
    const step = a.type === 'fixe' ? { daily: 1, weekly: 7 }[a.recurrence] : null
    if (gap !== 0 && !(step && gap > 0 && gap % step === 0)) return []
    const min = start.getHours() * 60 + start.getMinutes()
    return [{ activity: a, min, end: min + a.durationMin }]
  }).sort((a, b) => a.min - b.min)
  return list.map((e) => ({ ...e, conflict: list.some((o) => o !== e && o.min < e.end && e.min < o.end) }))
}

export function atMinute(day, minutes) {
  return toLocalISO(toMs(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes)))
}

export function eventStyle({ activity, conflict }) {
  if (activity.status === 'terminee') return 'border-slate-300 bg-slate-100 text-slate-500'
  if (conflict) return 'border-danger bg-red-50 text-red-800'
  if (activity.type === 'fixe') return 'border-primary-600 bg-primary-500 text-white'
  return 'border-primary-300 bg-primary-100 text-primary-900'
}
