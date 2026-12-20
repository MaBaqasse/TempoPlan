// P4 : propositions de creneaux libres pour une nouvelle tache.
// Calcule avec lib/freeSlots.js (via planningService), affiche des cartes selectionnables.
// Props (toutes facultatives) :
//   initialTask : { title, durationMin, deadline, category } pre-remplit le formulaire
//   onSelect(slot, task) : appele quand l'utilisateur confirme un creneau (sinon la tache est ajoutee aux activites)
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarCheck, CalendarX, Clock, Search } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import { useActivities } from '@/features/activities/useActivities'
import { CATEGORY_LABELS } from '@/features/activities/activityUtils'
import { getFreeSlotsForTask } from '@/services/planningService'
import { CATEGORIES } from '@/utils/constants'

const pad = (n) => String(n).padStart(2, '0')
const toInputValue = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

const DURATIONS = [30, 45, 60, 90, 120, 180, 240]
const fmtDuration = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? pad(m % 60) : ''}` : `${m} min`)

function dayLabel(iso) {
  const d = new Date(iso)
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function scoreVariant(score) {
  if (score >= 75) return 'success'
  if (score >= 55) return 'primary'
  return 'warning'
}

export default function SlotSuggestions({ initialTask, onSelect }) {
  const { addActivity } = useActivities()
  const [form, setForm] = useState({
    title: initialTask?.title ?? '',
    durationMin: initialTask?.durationMin ?? 60,
    deadline: initialTask?.deadline ?? '',
    category: initialTask?.category ?? 'revision',
  })
  const [slots, setSlots] = useState(null) // null = pas encore cherche
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState('')
  const timer = useRef(null)
  const [minDeadline] = useState(() => toInputValue(new Date()))

  useEffect(() => () => clearTimeout(timer.current), [])

  const set = (field) => (event) => {
    setForm((f) => ({ ...f, [field]: event.target.value }))
    setSelected(null)
  }

  function search(event) {
    event?.preventDefault()
    setMessage('')
    setSelected(null)
    setLoading(true)
    clearTimeout(timer.current)
    // Petite attente pour afficher l'etat de chargement (le calcul est local et instantane).
    timer.current = setTimeout(() => {
      try {
        setSlots(
          getFreeSlotsForTask({
            durationMin: Number(form.durationMin),
            deadline: form.deadline || null,
            category: form.category,
          }),
        )
      } catch {
        setSlots([])
        setMessage('Le calcul des créneaux a échoué. Réessayez.')
      }
      setLoading(false)
    }, 250)
  }

  const groups = useMemo(() => {
    const map = new Map()
    for (const s of slots ?? []) {
      if (!map.has(s.date)) map.set(s.date, [])
      map.get(s.date).push(s)
    }
    return [...map.entries()]
  }, [slots])

  const chosen = (slots ?? []).find((s) => s.start === selected)

  function confirm() {
    if (!chosen) return
    const task = { ...form, durationMin: Number(form.durationMin) }
    if (onSelect) {
      onSelect(chosen, task)
      return
    }
    if (!task.title.trim()) {
      setMessage('Donnez un titre à la tâche pour la réserver.')
      return
    }
    const res = addActivity({
      title: task.title,
      type: 'flexible',
      category: task.category,
      priority: 'moyenne',
      start: chosen.start,
      durationMin: task.durationMin,
      deadline: task.deadline || chosen.end,
    })
    if (res.ok) {
      setMessage(`« ${task.title.trim()} » est planifiée le ${dayLabel(chosen.start).toLowerCase()}, ${chosen.label}.`)
      setSlots(null)
      setSelected(null)
    } else {
      setMessage('Impossible d’enregistrer : ' + Object.values(res.errors).join(' '))
    }
  }

  return (
    <div className="space-y-4">
      <Card title="Trouver un créneau libre" description="Indiquez la durée et l’échéance, TempoPlan propose les meilleurs moments.">
        <form onSubmit={search} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Titre de la tâche" value={form.title} onChange={set('title')} placeholder="Ex. Réviser les réseaux" className="sm:col-span-2 lg:col-span-1" />
          <Select label="Durée" value={form.durationMin} onChange={set('durationMin')}>
            {DURATIONS.map((m) => (
              <option key={m} value={m}>
                {fmtDuration(m)}
              </option>
            ))}
          </Select>
          <Input label="Échéance (facultatif)" type="datetime-local" value={form.deadline} min={minDeadline} onChange={set('deadline')} />
          <Select label="Catégorie" value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS?.[c] ?? c}
              </option>
            ))}
          </Select>
          <div className="sm:col-span-2 lg:col-span-4">
            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
              <Search className="h-5 w-5" aria-hidden="true" />
              {loading ? 'Recherche…' : 'Chercher des créneaux'}
            </Button>
          </div>
        </form>
      </Card>

      {message && (
        <p role="status" className="rounded-lg bg-green-100 px-4 py-2 text-green-900">
          {message}
        </p>
      )}

      {loading && (
        <div role="status" aria-live="polite" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <span className="sr-only">Recherche des créneaux en cours…</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-primary-100 bg-primary-50" />
          ))}
        </div>
      )}

      {!loading && slots && slots.length === 0 && (
        <div className="rounded-card border border-primary-200 bg-primary-50 p-6 text-center">
          <CalendarX className="mx-auto h-8 w-8 text-primary-500" aria-hidden="true" />
          <p className="mt-2 font-medium text-ink">Aucun créneau disponible</p>
          <p className="mt-1 text-sm text-muted">
            Rien de libre pour {fmtDuration(Number(form.durationMin))}
            {form.deadline ? ' avant cette échéance' : ' dans les 14 prochains jours'}. Essayez une durée plus courte, une échéance
            plus lointaine, ou élargissez vos disponibilités dans les paramètres.
          </p>
        </div>
      )}

      {!loading && groups.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-muted" aria-live="polite">
            {slots.length} proposition{slots.length > 1 ? 's' : ''}, de la plus pertinente à la moins pertinente.
          </p>
          {groups.map(([date, daySlots]) => (
            <section key={date} aria-label={dayLabel(daySlots[0].start)}>
              <h3 className="mb-2 text-base font-semibold text-ink">{dayLabel(daySlots[0].start)}</h3>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {daySlots.map((slot) => {
                  const active = selected === slot.start
                  return (
                    <li key={slot.start}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelected(active ? null : slot.start)}
                        className={
                          'h-full w-full rounded-2xl border p-4 text-left shadow-sm transition-all focus-visible:outline-2 focus-visible:outline-primary-500 ' +
                          (active
                            ? 'border-primary-500 bg-primary-50 ring-2 ring-primary-500/30'
                            : 'border-primary-100 bg-white hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0')
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-lg font-semibold text-ink">
                            <Clock className="h-5 w-5 text-primary-500" aria-hidden="true" />
                            {slot.label}
                          </span>
                          <Badge variant={scoreVariant(slot.score)}>{slot.score} %</Badge>
                        </div>
                        <p className="mt-2 text-sm text-muted">{slot.reason}</p>
                        {slot.margin !== 'full' && (
                          <Badge variant="warning" className="mt-2">
                            Pauses réduites
                          </Badge>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          <div className="flex flex-wrap items-center gap-3 rounded-card border border-primary-200 bg-primary-50/60 p-4">
            <p className="min-w-0 flex-1 text-sm text-ink">
              {chosen ? `Créneau choisi : ${dayLabel(chosen.start)}, ${chosen.label}` : 'Sélectionnez un créneau pour continuer.'}
            </p>
            <Button onClick={confirm} disabled={!chosen}>
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
              {onSelect ? 'Choisir ce créneau' : 'Réserver ce créneau'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
