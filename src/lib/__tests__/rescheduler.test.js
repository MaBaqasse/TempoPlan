import { describe, expect, it } from 'vitest'
import { reschedule } from '../rescheduler'
import { NOW, SETTINGS, act, iso, ms, assertNoOverlap } from './planningHelpers'

const opts = { now: NOW }

function base() {
  const fixe = act({ id: 'F', title: 'Cours', type: 'fixe', start: iso(0, '10:00'), durationMin: 120 })
  const f1 = act({ id: 'A', title: 'A', start: iso(0, '13:00'), durationMin: 60, deadline: iso(3, '18:00'), priority: 'haute' })
  const f2 = act({ id: 'B', title: 'B', start: iso(0, '14:30'), durationMin: 60, deadline: iso(3, '18:00') })
  return { fixe, f1, f2, list: [fixe, f1, f2] }
}

describe('reschedule', () => {
  it('imprevu bloquant : deplace seulement les flexibles touchees, jamais les fixes', () => {
    const { list } = base()
    const r = reschedule(list, { type: 'blocked', start: iso(0, '13:00'), end: iso(0, '15:00'), title: 'Urgence' }, SETTINGS, opts)
    expect(r.ok).toBe(true)
    expect(r.schedule.find((a) => a.id === 'F').start).toBe(iso(0, '10:00'))
    const moved = r.changes.filter((c) => c.kind === 'moved').map((c) => c.id).sort()
    expect(moved).toEqual(['A', 'B'])
    for (const id of ['A', 'B']) {
      const a = r.schedule.find((x) => x.id === id)
      const s = ms(a.start)
      expect(s >= ms(iso(0, '15:00')) || s + 3600000 <= ms(iso(0, '13:00'))).toBe(true)
      expect(s + a.durationMin * 60000).toBeLessThanOrEqual(ms(a.deadline))
    }
    expect(assertNoOverlap(r.schedule)).toEqual([])
    expect(r.unplaced).toEqual([])
  })

  it('activite qui depasse sa duree : la suivante est repoussee', () => {
    const { list } = base()
    const r = reschedule(list, { type: 'overrun', activityId: 'A', extraMinutes: 60 }, SETTINGS, opts)
    expect(r.schedule.find((a) => a.id === 'A').durationMin).toBe(120)
    expect(r.schedule.find((a) => a.id === 'A').start).toBe(iso(0, '13:00')) // A ne bouge pas
    expect(r.changes.find((c) => c.id === 'A').kind).toBe('resized')
    expect(r.changes.find((c) => c.id === 'B').kind).toBe('moved')
    expect(assertNoOverlap(r.schedule)).toEqual([])
    expect(ms(r.schedule.find((a) => a.id === 'B').start)).toBeGreaterThanOrEqual(ms(iso(0, '15:00')))
  })

  it('activite reportee : replacee a la nouvelle date, les autres s\'adaptent', () => {
    const { list } = base()
    const r = reschedule(list, { type: 'postponed', activityId: 'A', newStart: iso(0, '14:30') }, SETTINGS, opts)
    const a = r.schedule.find((x) => x.id === 'A')
    expect(a.start).toBe(iso(0, '14:30'))
    expect(a.postponedCount).toBe(1)
    expect(r.schedule.find((x) => x.id === 'B').start).not.toBe(iso(0, '14:30'))
    expect(assertNoOverlap(r.schedule)).toEqual([])
  })

  it('activite flexible reportee sans date : replacee a un autre creneau libre', () => {
    const { list } = base()
    const r = reschedule(list, { type: 'postponed', activityId: 'A' }, SETTINGS, opts)
    const a = r.schedule.find((x) => x.id === 'A')
    expect(a.start).toBeTruthy()
    expect(assertNoOverlap(r.schedule)).toEqual([])
  })

  it('une activite fixe reportee exige une nouvelle date', () => {
    const { list } = base()
    expect(reschedule(list, { type: 'postponed', activityId: 'F' }, SETTINGS, opts).ok).toBe(false)
  })

  it('annulation : marque l\'activite et place les taches en attente dans le temps libere', () => {
    const { list } = base()
    const waiting = act({ id: 'W', title: 'W', start: null, durationMin: 60, deadline: iso(0, '14:00') })
    const r = reschedule([...list, waiting], { type: 'cancelled', activityId: 'F' }, SETTINGS, opts)
    expect(r.schedule.find((a) => a.id === 'F').status).toBe('annulee')
    expect(r.changes.some((c) => c.id === 'F' && c.kind === 'cancelled')).toBe(true)
    expect(r.schedule.find((a) => a.id === 'W').start).toBeTruthy()
  })

  it('signale les taches qui ne peuvent plus etre replacees', () => {
    const fixe = act({ id: 'F', type: 'fixe', start: iso(0, '10:00'), durationMin: 600 })
    const f = act({ id: 'X', title: 'X', start: iso(0, '09:00'), durationMin: 60, deadline: iso(0, '12:00') })
    const r = reschedule([fixe, f], { type: 'blocked', start: iso(0, '09:00'), end: iso(0, '10:00') }, SETTINGS, opts)
    expect(r.unplaced).toHaveLength(1)
    expect(r.unplaced[0].id).toBe('X')
    expect(r.changes.find((c) => c.id === 'X').kind).toBe('unplaced')
    expect(r.schedule.find((a) => a.id === 'X').start).toBeNull()
  })

  it('un imprevu sur une activite fixe est signale sans la deplacer', () => {
    const { list } = base()
    const r = reschedule(list, { type: 'blocked', start: iso(0, '10:30'), end: iso(0, '11:30') }, SETTINGS, opts)
    expect(r.fixedConflicts.map((c) => c.fixedId)).toEqual(['F'])
    expect(r.schedule.find((a) => a.id === 'F').start).toBe(iso(0, '10:00'))
  })

  it('ne modifie pas le planning d\'entree (fonction pure)', () => {
    const { list } = base()
    const copy = JSON.parse(JSON.stringify(list))
    reschedule(list, { type: 'blocked', start: iso(0, '13:00'), end: iso(0, '15:00') }, SETTINGS, opts)
    expect(list).toEqual(copy)
  })

  it('imprevus invalides : erreurs claires', () => {
    const { list } = base()
    expect(reschedule(list, null, SETTINGS, opts).ok).toBe(false)
    expect(reschedule(list, { type: 'cancelled', activityId: 'nope' }, SETTINGS, opts).ok).toBe(false)
    expect(reschedule(list, { type: 'blocked', start: 'x', end: 'y' }, SETTINGS, opts).ok).toBe(false)
    expect(reschedule(list, { type: 'overrun', activityId: 'A', newDurationMin: -5 }, SETTINGS, opts).ok).toBe(false)
  })

  it('aucune activite affectee : aucun changement', () => {
    const { list } = base()
    const r = reschedule(list, { type: 'blocked', start: iso(2, '09:00'), end: iso(2, '10:00') }, SETTINGS, opts)
    expect(r.changes).toEqual([])
    expect(r.message).toMatch(/Aucune/)
  })
})
