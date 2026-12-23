import { describe, expect, it } from 'vitest'
import { changeDate, isPast, parseTask } from '@/lib/nlParser'

const now = new Date('2026-12-23T22:04')

describe('dates passées', () => {
  it("prend l'année suivante pour une date lointaine dans le passé", () => {
    expect(parseTask('réviser les réseaux 2h avant le 10 janvier', now).deadline).toBe('2027-01-10T18:00')
    expect(parseTask('réviser les réseaux 2h avant 10/01', now).deadline).toBe('2027-01-10T18:00')
  })

  it('garde une date récemment passée et la signale', () => {
    const task = parseTask('réviser les réseaux 2h avant le 22 décembre', now)
    expect(task.deadline).toBe('2026-12-22T18:00')
    expect(isPast(task, now)).toBe(true)
    expect(isPast(parseTask('réunion projet le 22 décembre à 10h', now), now)).toBe(true)
    expect(isPast(parseTask("réunion projet aujourd'hui à 10h", now), now)).toBe(true)
  })

  it('accepte une date future', () => {
    expect(isPast(parseTask('réviser les réseaux 2h avant le 28 décembre', now), now)).toBe(false)
    expect(isPast(parseTask('réunion projet demain à 10h', now), now)).toBe(false)
  })

  it('applique la nouvelle date donnée en réponse', () => {
    const flexible = parseTask('réviser les réseaux 2h avant le 22 décembre', now)
    expect(changeDate(flexible, 'le 28 décembre', now).deadline).toBe('2026-12-28T18:00')
    const fixed = parseTask('réunion projet le 22 décembre à 10h', now)
    expect(changeDate(fixed, 'demain', now).start).toBe('2026-12-24T10:00')
  })

  it('comprend « 2 h » comme une durée pour une tâche flexible', () => {
    const task = parseTask('réviser les maths avant le 22 décembre', now)
    const next = changeDate(task, '2 h', now)
    expect(next.durationMin).toBe(120)
    expect(next.deadline).toBe('2026-12-22T18:00')
  })

  it('ne prend pas une nouvelle demande pour une réponse', () => {
    const task = parseTask('réviser les réseaux 2h avant le 22 décembre', now)
    expect(changeDate(task, 'sport demain à 18h', now)).toBeNull()
  })
})
