// P3 : Calendrier jour / semaine / mois
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { formatDateTime, formatDuration } from '@/features/activities/activityUtils'
import { useActivities } from '@/features/activities/useActivities'
import RescheduleModal from '@/features/reschedule/RescheduleModal'
import DayView from '@/features/schedule/DayView'
import WeekView from '@/features/schedule/WeekView'
import MonthView from '@/features/schedule/MonthView'
import GenerateButton from '@/features/schedule/GenerateButton'
import { addDays, atMinute, weekStart } from '@/features/schedule/events'
import { findConflictsFor } from '@/lib/conflicts'
import { normalizeSettings } from '@/lib/planningCore'
import { getSettings } from '@/services/settingsService'

const VIEWS = { jour: DayView, semaine: WeekView, mois: MonthView }
const FIXED_MESSAGE = 'Cette activité est fixe, elle ne peut pas être déplacée.'

export default function Planning() {
  const { activities, load, updateActivity, postponeActivity, completeActivity } = useActivities()
  const [view, setView] = useState('semaine')
  const [date, setDate] = useState(() => new Date())
  const [selectedId, setSelectedId] = useState(null)
  const [newStart, setNewStart] = useState('')
  const [incident, setIncident] = useState(false)
  const drag = useRef(null)
  const selected = activities.find((a) => a.id === selectedId)
  const View = VIEWS[view]

  function move(step) {
    if (view === 'mois') setDate(new Date(date.getFullYear(), date.getMonth() + step, 1))
    else setDate(addDays(date, step * (view === 'semaine' ? 7 : 1)))
  }

  function reschedule(activity, start) {
    if (activity.type === 'fixe') return toast.error(FIXED_MESSAGE)
    const later = activity.start && start.slice(0, 10) > activity.start.slice(0, 10)
    const res = later ? postponeActivity(activity.id, start) : updateActivity(activity.id, { start })
    if (!res.ok) return toast.error('Déplacement impossible.')
    const end = new Date(start).getTime() + activity.durationMin * 60000
    if (activity.deadline && end > new Date(activity.deadline)) return toast.error('Déplacée, mais après son échéance.')
    if (findConflictsFor(res.activity, activities).length) return toast.error('Déplacée, mais elle chevauche une autre activité.')
    return toast.success('Activité déplacée.')
  }

  function onDragStart(e, activity, grab = 0) {
    if (activity.type === 'fixe') {
      e.preventDefault()
      return toast.error(FIXED_MESSAGE)
    }
    e.dataTransfer.setData('text/plain', activity.id) // requis par Firefox
    drag.current = { activity, grab }
  }

  function onDrop(day, minuteFor) {
    if (!drag.current) return
    const { activity, grab } = drag.current
    drag.current = null
    const old = new Date(activity.start)
    const minute = minuteFor ? minuteFor(grab) : old.getHours() * 60 + old.getMinutes()
    reschedule(activity, atMinute(day, minute))
  }

  const label = (view === 'semaine' ? weekStart(date) : date).toLocaleDateString('fr-FR', view === 'mois' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' })
  const unplaced = activities.filter((a) => !a.start && !['terminee', 'annulee'].includes(a.status))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Mon planning</h1>
        <GenerateButton onApplied={load} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs idPrefix="vue" value={view} onChange={setView}
          tabs={[{ id: 'jour', label: 'Jour' }, { id: 'semaine', label: 'Semaine' }, { id: 'mois', label: 'Mois' }]} />
        <div className="flex items-center gap-2">
          <Button variant="secondary" aria-label="Précédent" onClick={() => move(-1)}>‹</Button>
          <Button variant="secondary" onClick={() => setDate(new Date())}>Aujourd’hui</Button>
          <Button variant="secondary" aria-label="Suivant" onClick={() => move(1)}>›</Button>
        </div>
      </div>
      <p className="font-medium">{view === 'semaine' ? `Semaine du ${label}` : label}</p>
      <ul className="flex flex-wrap gap-4 text-sm">
        {[['bg-primary-500', 'Fixe'], ['bg-primary-200', 'Flexible'], ['bg-danger', 'Conflit'], ['bg-slate-300', 'Terminée']].map(([color, name]) => (
          <li key={name} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${color}`} />{name}</li>
        ))}
      </ul>
      {activities.length === 0 && (
        <p className="rounded-card bg-primary-50 p-4">
          Votre planning est vide. <Link to="/app/activities" className="text-primary-600 underline">Ajoutez une activité</Link>.
        </p>
      )}
      <TabPanel idPrefix="vue" value={view}>
        <View date={date} activities={activities} cfg={normalizeSettings(getSettings())}
          onSelect={(a) => { setSelectedId(a.id); setNewStart(a.start ?? '') }} onDragStart={onDragStart} onDrop={onDrop} />
      </TabPanel>
      {unplaced.length > 0 && (
        <p className="text-sm text-muted">À placer : {unplaced.map((a) => a.title).join(', ')}.</p>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelectedId(null)} title={selected?.title ?? ''}>
        {selected && (
          <div className="space-y-4">
            <p>
              {formatDateTime(selected.start)}, {formatDuration(selected.durationMin)}, {selected.type}
              {selected.deadline && <span className="block text-muted">Échéance : {formatDateTime(selected.deadline)}</span>}
            </p>
            {selected.type === 'fixe' ? <p className="text-muted">{FIXED_MESSAGE}</p> : (
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-sm">Nouveau début
                  <input type="datetime-local" value={newStart} onChange={(e) => setNewStart(e.target.value)} className="mt-1 block rounded-lg border border-primary-200 px-3 py-2" />
                </label>
                <Button variant="light" disabled={!newStart} onClick={() => { reschedule(selected, newStart); setSelectedId(null) }}>Reporter</Button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {selected.status !== 'terminee' && (
                <Button onClick={() => { completeActivity(selected.id); setSelectedId(null) }}>Marquer comme terminée</Button>
              )}
              <Button variant="secondary" to="/app/activities">Modifier</Button>
              <Button variant="secondary" onClick={() => { setSelectedId(null); setIncident(true) }}>Signaler un imprévu</Button>
            </div>
          </div>
        )}
      </Modal>
      <RescheduleModal open={incident} onClose={() => setIncident(false)} onApplied={(message) => { load(); toast.success(message) }} />
    </div>
  )
}
