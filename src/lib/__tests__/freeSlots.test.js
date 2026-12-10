import { describe, expect, it } from 'vitest'
import { findFreeIntervals, findFreeSlots, suggestSlotsForTask } from '../freeSlots'
import { NOW, SETTINGS, act, iso, ms } from './planningHelpers'

const opts = { now: NOW }

describe('findFreeSlots', () => {
  it('propose plusieurs creneaux realistes tries par pertinence', () => {
    const slots = findFreeSlots([], SETTINGS, 90, iso(3, '18:00'), opts)
    expect(slots.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < slots.length; i++) expect(slots[i - 1].score).toBeGreaterThanOrEqual(slots[i].score)
    for (const s of slots) {
      expect(ms(s.end) - ms(s.start)).toBe(90 * 60000)
      expect(ms(s.end)).toBeLessThanOrEqual(ms(iso(3, '18:00')))
      expect(ms(s.start)).toBeGreaterThanOrEqual(NOW.getTime())
      expect(s.reasons.length).toBeGreaterThan(0)
    }
  })

  it('ne chevauche ni les fixes ni les flexibles deja placees', () => {
    const acts = [
      act({ type: 'fixe', start: iso(0, '09:00'), durationMin: 180 }),
      act({ start: iso(0, '14:00'), durationMin: 120, deadline: iso(2, '18:00') }),
    ]
    const slots = findFreeSlots(acts, SETTINGS, 60, iso(1, '18:00'), { ...opts, maxResults: 20 })
    expect(slots.length).toBeGreaterThan(0)
    for (const s of slots) {
      for (const a of acts) {
        const aS = ms(a.start)
        const aE = aS + a.durationMin * 60000
        expect(s.startMs < aE && aS < s.endMs).toBe(false)
      }
    }
  })

  it('garde la pause apres une activite quand c\'est possible', () => {
    const acts = [act({ type: 'fixe', start: iso(0, '09:00'), durationMin: 60 })]
    const slots = findFreeSlots(acts, SETTINGS, 60, iso(0, '20:00'), { ...opts, maxResults: 20 })
    expect(slots.every((s) => s.startMs >= ms(iso(0, '10:15')))).toBe(true)
  })

  it('respecte les jours et les heures de disponibilite', () => {
    const cfg = { ...SETTINGS, availability: { days: [2, 4], startTime: '10:00', endTime: '16:00' } }
    const slots = findFreeSlots([], cfg, 60, iso(7, '18:00'), { ...opts, maxResults: 30 })
    expect(slots.length).toBeGreaterThan(0)
    for (const s of slots) {
      const d = new Date(s.startMs)
      expect([2, 4]).toContain(d.getDay())
      expect(d.getHours()).toBeGreaterThanOrEqual(10)
      expect(new Date(s.endMs).getHours() * 60 + new Date(s.endMs).getMinutes()).toBeLessThanOrEqual(16 * 60)
    }
  })

  it('repartit les propositions sur plusieurs jours', () => {
    const slots = findFreeSlots([], SETTINGS, 60, iso(4, '18:00'), { ...opts, maxResults: 6 })
    const days = new Set(slots.map((s) => s.date))
    expect(days.size).toBeGreaterThanOrEqual(3)
  })

  it('renvoie une liste vide si le planning est rempli avant l\'echeance', () => {
    const acts = [act({ type: 'fixe', start: iso(0, '08:00'), durationMin: 720 })]
    expect(findFreeSlots(acts, SETTINGS, 60, iso(0, '19:00'), opts)).toEqual([])
  })

  it('renvoie une liste vide si la duree est trop longue pour la journee', () => {
    expect(findFreeSlots([], SETTINGS, 13 * 60, iso(5, '18:00'), opts)).toEqual([])
    expect(findFreeSlots([], SETTINGS, 0, null, opts)).toEqual([])
  })

  it('un creneau juste assez long est accepte, un creneau trop court est refuse', () => {
    const cfg = { ...SETTINGS, availability: { days: [1], startTime: '09:00', endTime: '10:00' } }
    const o = { now: new Date(2026, 11, 14, 8, 0), horizonDays: 1 }
    expect(findFreeSlots([], cfg, 60, null, o).length).toBeGreaterThan(0)
    expect(findFreeSlots([], cfg, 65, null, o)).toEqual([])
  })

  it('les creneaux qui se suivent sont possibles en dernier recours (pause 0)', () => {
    const cfg = { ...SETTINGS, availability: { days: [1], startTime: '09:00', endTime: '11:00' } }
    const acts = [act({ type: 'fixe', start: iso(0, '09:00'), durationMin: 60 })]
    const slots = findFreeSlots(acts, cfg, 60, iso(0, '11:00'), { now: new Date(2026, 11, 14, 8, 0) })
    expect(slots).toHaveLength(1)
    expect(slots[0].start).toBe(iso(0, '10:00'))
    expect(slots[0].margin).toBe('none')
  })

  it('passe au jour suivant quand la fin de journee est atteinte', () => {
    const late = new Date(2026, 11, 14, 19, 30)
    const slots = findFreeSlots([], SETTINGS, 60, null, { now: late })
    expect(slots[0].start.slice(0, 10)).toBe(iso(1, '').slice(0, 10))
  })

  it('suggestSlotsForTask renvoie le format attendu par l\'assistant', () => {
    const r = suggestSlotsForTask({ durationMin: 60, deadline: iso(3, '18:00') }, [], SETTINGS, NOW, 3)
    expect(r.length).toBeLessThanOrEqual(3)
    expect(r[0]).toEqual({ start: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), reason: expect.any(String) })
  })
})

describe('findFreeIntervals', () => {
  it('decrit les periodes libres entre les activites', () => {
    const acts = [act({ type: 'fixe', start: iso(0, '10:00'), durationMin: 60 })]
    const iv = findFreeIntervals(acts, SETTINGS, { now: NOW, horizonDays: 1 })
    expect(iv[0].start).toBe(iso(0, '09:00'))
    expect(iv[0].end).toBe(iso(0, '10:00'))
    expect(iv[1].start).toBe(iso(0, '11:15'))
    expect(iv[1].end).toBe(iso(0, '20:00'))
  })
})
