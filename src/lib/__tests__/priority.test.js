import { describe, expect, it } from 'vitest'
import { priorityScore } from '@/lib/priority'
import { spreadSubtasks } from '@/lib/goalPlanning'

const now = new Date('2026-12-28T09:00')

describe('priorityScore', () => {
  it('monte avec l’urgence et reste entre 0 et 100', () => {
    const soon = priorityScore({ priority: 'haute', deadline: '2026-12-29T09:00' }, now)
    const later = priorityScore({ priority: 'haute', deadline: '2027-01-20T09:00' }, now)
    expect(soon).toBeGreaterThan(later)
    expect(priorityScore({ importance: 5, deadline: '2026-12-01T09:00', postponedCount: 9 }, now)).toBe(100)
    expect(priorityScore({ status: 'terminee' }, now)).toBe(0)
  })
})

describe('spreadSubtasks', () => {
  it('répartit les sous-tâches sur des jours différents', () => {
    const task = (id) => ({ id, goalId: 'g', type: 'flexible', status: 'a_faire', start: null, durationMin: 60, priority: 'haute', deadline: '2027-01-01T18:00' })
    const res = spreadSubtasks({ id: 'g', deadline: '2027-01-01T18:00' }, [task('a'), task('b')], {}, now)
    expect(res).toHaveLength(2)
    expect(res[0].start.slice(0, 10)).not.toBe(res[1].start.slice(0, 10))
  })
})
