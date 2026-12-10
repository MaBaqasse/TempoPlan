import { describe, expect, it } from 'vitest'
import { generateSchedule } from '../scheduler'
import { NOW, SETTINGS, act, iso, ms, assertNoOverlap } from './planningHelpers'

const opts = { now: NOW }
const flat = (r) => r.schedule.map((s) => ({ ...s.activity, start: s.start }))

describe('generateSchedule', () => {
  it('ne deplace jamais une activite fixe et place les flexibles autour', () => {
    const fixe = act({ type: 'fixe', title: 'Cours', start: iso(0, '09:00'), durationMin: 120 })
    const flex = act({ title: 'Reviser', durationMin: 60, deadline: iso(1, '18:00') })
    const r = generateSchedule([fixe, flex], SETTINGS, opts)
    expect(r.placements).toHaveLength(1)
    const p = r.placements[0]
    expect(ms(p.start)).toBeGreaterThanOrEqual(ms(iso(0, '11:00')) + 15 * 60000) // apres le cours + pause
    expect(r.schedule.find((s) => s.id === fixe.id).start).toBe(fixe.start)
    expect(assertNoOverlap(flat(r))).toEqual([])
  })

  it('respecte la duree de chaque tache', () => {
    const tasks = [act({ durationMin: 45, deadline: iso(3, '18:00') }), act({ durationMin: 150, deadline: iso(3, '18:00') })]
    const r = generateSchedule(tasks, SETTINGS, opts)
    for (const p of r.placements) expect(ms(p.end) - ms(p.start)).toBe(p.durationMin * 60000)
    expect(r.placements).toHaveLength(2)
  })

  it('termine chaque tache avant son echeance', () => {
    const tasks = [
      act({ durationMin: 120, deadline: iso(0, '14:00'), priority: 'basse' }),
      act({ durationMin: 120, deadline: iso(2, '18:00'), priority: 'haute' }),
      act({ durationMin: 90, deadline: iso(1, '12:00') }),
    ]
    const r = generateSchedule(tasks, SETTINGS, opts)
    for (const p of r.placements) expect(ms(p.end)).toBeLessThanOrEqual(ms(p.activity.deadline))
    expect(r.stats.complete).toBe(true)
  })

  it('reste dans les disponibilites (jours et heures)', () => {
    const t = act({ durationMin: 60, deadline: iso(10, '18:00') })
    // vendredi 18/12 -> la tache demandee un samedi n'est pas possible : disponibilites lun-ven
    const r = generateSchedule([t], { ...SETTINGS, availability: { days: [3], startTime: '10:00', endTime: '12:00' } }, opts)
    const s = new Date(r.placements[0].start)
    expect(s.getDay()).toBe(3)
    expect(s.getHours()).toBeGreaterThanOrEqual(10)
    expect(new Date(r.placements[0].end).getHours()).toBeLessThanOrEqual(12)
  })

  it('traverse le changement de journee quand aujourd\'hui est plein', () => {
    const full = act({ type: 'fixe', start: iso(0, '09:00'), durationMin: 660 }) // 09:00-20:00
    const t = act({ durationMin: 60, deadline: iso(2, '18:00') })
    const r = generateSchedule([full, t], SETTINGS, opts)
    expect(r.placements[0].start.slice(0, 10)).toBe(iso(1, '').slice(0, 10))
  })

  it('met les pauses entre activites qui se suivent quand c\'est possible', () => {
    const a = act({ type: 'fixe', start: iso(0, '10:00'), durationMin: 60 })
    const t = act({ durationMin: 60, deadline: iso(0, '20:00') })
    const r = generateSchedule([a, t], SETTINGS, opts)
    const p = r.placements[0]
    const gapBefore = ms(p.start) - ms(iso(0, '11:00'))
    const gapAfter = ms(iso(0, '10:00')) - ms(p.end)
    expect(gapBefore >= 15 * 60000 || gapAfter >= 15 * 60000 + 9 * 60000).toBe(true)
    expect(p.margin).toBe('full')
  })

  it('reduit les pauses plutot que de laisser une tache sans place', () => {
    // Fenetre 09:00-11:00 ; deux taches de 60 min entre lesquelles une pause + marge ne tient pas
    const cfg = { ...SETTINGS, availability: { days: [1], startTime: '09:00', endTime: '11:00' } }
    const tasks = [act({ durationMin: 60, deadline: iso(0, '11:00'), priority: 'haute' }), act({ durationMin: 60, deadline: iso(0, '11:00') })]
    const r = generateSchedule(tasks, cfg, { now: new Date(2026, 11, 14, 8, 0) })
    expect(r.placements).toHaveLength(2)
    expect(r.placements.some((p) => p.margin === 'none')).toBe(true)
    expect(assertNoOverlap(flat(r))).toEqual([])
    expect(r.warnings.some((w) => w.type === 'reduced_margins')).toBe(true)
  })

  it('signale les taches impossibles a placer (planning deja rempli)', () => {
    const full = act({ type: 'fixe', start: iso(0, '09:00'), durationMin: 660 })
    const t = act({ title: 'Impossible', durationMin: 60, deadline: iso(0, '19:00') })
    const r = generateSchedule([full, t], SETTINGS, opts)
    expect(r.placements).toHaveLength(0)
    expect(r.unscheduled).toHaveLength(1)
    expect(r.unscheduled[0].reason).toBe('no_slot_before_deadline')
    expect(r.stats.complete).toBe(false)
  })

  it('refuse une duree plus longue que la journee et une echeance depassee', () => {
    const long = act({ durationMin: 13 * 60, deadline: iso(5, '18:00') })
    const late = act({ durationMin: 30, deadline: iso(-1, '18:00') })
    const r = generateSchedule([long, late], SETTINGS, opts)
    expect(r.unscheduled.map((u) => u.reason).sort()).toEqual(['overdue', 'too_long'])
  })

  it('donne la priorite a la tache la plus importante quand il manque de place', () => {
    const cfg = { ...SETTINGS, availability: { days: [1], startTime: '09:00', endTime: '10:00' } }
    const low = act({ title: 'low', priority: 'basse', durationMin: 60, deadline: iso(0, '10:00') })
    const high = act({ title: 'high', priority: 'haute', durationMin: 60, deadline: iso(0, '10:00') })
    const r = generateSchedule([low, high], cfg, { now: new Date(2026, 11, 14, 8, 0) })
    expect(r.placements.map((p) => p.activity.title)).toEqual(['high'])
    expect(r.unscheduled.map((u) => u.activity.title)).toEqual(['low'])
  })

  it('utilise le score de priorite de P3 quand il est fourni', () => {
    const cfg = { ...SETTINGS, availability: { days: [1], startTime: '09:00', endTime: '10:00' } }
    const a = act({ title: 'a', priority: 'haute', durationMin: 60, deadline: iso(0, '10:00') })
    const b = act({ title: 'b', priority: 'basse', durationMin: 60, deadline: iso(0, '10:00') })
    const priorityFn = (t) => (t.title === 'b' ? 99 : 10)
    const r = generateSchedule([a, b], cfg, { now: new Date(2026, 11, 14, 8, 0), priorityFn })
    expect(r.placements[0].activity.title).toBe('b')
  })

  it('ne programme pas dans le passe et ignore annulees et terminees', () => {
    const done = act({ status: 'terminee', start: iso(0, '10:00'), durationMin: 60 })
    const cancelled = act({ status: 'annulee', durationMin: 60, deadline: iso(2, '18:00') })
    const t = act({ durationMin: 60, deadline: iso(2, '18:00') })
    const r = generateSchedule([done, cancelled, t], SETTINGS, opts)
    expect(r.placements).toHaveLength(1)
    expect(ms(r.placements[0].start)).toBeGreaterThanOrEqual(NOW.getTime())
    expect(r.placements[0].start).toBe(iso(0, '09:00')) // la terminee ne bloque pas
  })

  it('developpe les recurrences hebdomadaires des activites fixes', () => {
    const weekly = act({ type: 'fixe', start: iso(-7, '09:00'), durationMin: 600, recurrence: 'weekly' }) // lundi 09-19 chaque semaine
    const t = act({ durationMin: 60, deadline: iso(1, '18:00') })
    const r = generateSchedule([weekly, t], SETTINGS, opts)
    expect(r.placements[0].start.slice(0, 10)).toBe(iso(1, '').slice(0, 10)) // le lundi est occupe
  })

  it('donne un resultat different quand les donnees changent', () => {
    const t = act({ durationMin: 60, deadline: iso(3, '18:00') })
    const r1 = generateSchedule([t], SETTINGS, opts)
    const blocker = act({ type: 'fixe', start: iso(0, '09:00'), durationMin: 120 })
    const r2 = generateSchedule([t, blocker], SETTINGS, opts)
    expect(r1.placements[0].start).not.toBe(r2.placements[0].start)
  })

  it('fonctionne avec une liste vide ou des parametres vides', () => {
    expect(generateSchedule([], {}, opts).placements).toEqual([])
    expect(generateSchedule(undefined, undefined, opts).stats.complete).toBe(true)
  })
})
