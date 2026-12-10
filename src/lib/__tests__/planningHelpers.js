// Utilitaires de test pour le moteur de planification (P4).
export const NOW = new Date(2026, 11, 14, 9, 0) // lundi 14 decembre 2026, 09:00
export const SETTINGS = {
  availability: { days: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '20:00' },
  breakMinutes: 15,
  bufferPercent: 15,
}
const pad = (n) => String(n).padStart(2, '0')
// iso(dayOffset, 'HH:mm') -> "YYYY-MM-DDTHH:mm" a partir de NOW
export function iso(dayOffset, hm) {
  const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + dayOffset)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${hm}`
}
let n = 0
export function act(fields) {
  n++
  return { id: `t${n}`, userId: 'u', title: `T${n}`, notes: '', type: 'flexible', category: 'revision', priority: 'moyenne', start: null, durationMin: 60, deadline: null, status: 'a_faire', postponedCount: 0, recurrence: null, ...fields }
}
export const ms = (v) => new Date(v).getTime()
export const endOf = (a) => ms(a.start) + a.durationMin * 60000
export function assertNoOverlap(list) {
  const items = list.filter((a) => a.start && a.status !== 'annulee' && a.status !== 'terminee').map((a) => [ms(a.start), endOf(a), a.title]).sort((x, y) => x[0] - y[0])
  const bad = []
  for (let i = 1; i < items.length; i++) if (items[i][0] < items[i - 1][1]) bad.push([items[i - 1][2], items[i][2]])
  return bad
}
