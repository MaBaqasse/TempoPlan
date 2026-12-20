// P5 : modale « Un imprévu ? ». Formulaire -> previewReschedule (P4) -> ChangesPreview -> applyChanges.
import { useEffect, useRef, useState } from 'react'
import Button from '@/components/ui/Button'
import { listActivities } from '@/services/activitiesService'
import { previewReschedule, applyChanges } from '@/services/planningService'
import ChangesPreview from './ChangesPreview'

const CASES = [
  { value: 'cancelled', label: 'Une activité est annulée' },
  { value: 'postponed', label: 'Une activité est reportée' },
  { value: 'overrun', label: 'Une activité dure plus longtemps' },
  { value: 'blocked', label: 'Je suis indisponible à un moment' },
  { value: 'unfinished', label: 'Une activité n’est pas terminée' },
]

const field =
  'mt-1 w-full rounded-lg border border-primary-200 bg-white px-3 py-2 text-base text-ink focus-visible:outline-2 focus-visible:outline-primary-500'

// Le contenu n'existe que lorsque la modale est ouverte : l'état repart donc de zéro
// à chaque ouverture (pas besoin de le réinitialiser dans un effet).
function ModalBody({ onClose, onApplied }) {
  const [type, setType] = useState('cancelled')
  const [activityId, setActivityId] = useState('')
  const [newStart, setNewStart] = useState('')
  const [extra, setExtra] = useState(30)
  const [blockStart, setBlockStart] = useState('')
  const [blockMin, setBlockMin] = useState(60)
  const [proposal, setProposal] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [activities] = useState(() =>
    listActivities().filter((a) => a.status !== 'annulee' && a.status !== 'terminee')
  )
  const dialogRef = useRef(null)

  // onClose change à chaque rendu du parent : on le garde dans une ref mise à jour dans un effet.
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  const close = () => closeRef.current()

  useEffect(() => {
    dialogRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const needsActivity = type !== 'blocked'

  function buildIncident() {
    if (type === 'blocked') {
      return { type, start: blockStart, durationMin: Number(blockMin), title: 'Imprévu' }
    }
    if (type === 'postponed') return { type, activityId, newStart: newStart || undefined }
    if (type === 'overrun') return { type, activityId, extraMinutes: Number(extra) }
    if (type === 'unfinished') return { type: 'postponed', activityId }
    return { type, activityId }
  }

  function submit(event) {
    event.preventDefault()
    setError('')
    if (needsActivity && !activityId) return setError('Choisissez une activité.')
    if (type === 'blocked' && !blockStart) return setError('Indiquez le début du créneau bloqué.')
    const result = previewReschedule(buildIncident())
    if (!result.ok) return setError(result.message)
    setProposal(result)
  }

  function apply() {
    setBusy(true)
    const res = applyChanges(proposal.changes)
    setBusy(false)
    if (!res.ok) {
      return setError(`${res.failed.length} changement(s) refusé(s) par la validation.`)
    }
    onApplied?.(`Planning mis à jour. ${res.applied} ${res.applied > 1 ? 'activités modifiées' : 'activité modifiée'}.`)
    close()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reschedule-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card bg-white p-5 shadow-lg"
      >
        <h2 id="reschedule-title" className="text-xl font-semibold text-ink">Un imprévu ?</h2>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>
        )}

        {proposal ? (
          <div className="mt-4">
            <ChangesPreview
              proposal={proposal}
              busy={busy}
              onApply={apply}
              onBack={() => { setProposal(null); setError('') }}
              onCancel={close}
            />
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="inc-type" className="block text-base font-medium text-ink">Que se passe-t-il ?</label>
              <select id="inc-type" className={field} value={type} onChange={(e) => setType(e.target.value)}>
                {CASES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>

            {needsActivity && (
              <div>
                <label htmlFor="inc-act" className="block text-base font-medium text-ink">Quelle activité ?</label>
                <select id="inc-act" className={field} value={activityId} onChange={(e) => setActivityId(e.target.value)}>
                  <option value="">Choisir…</option>
                  {activities.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
              </div>
            )}

            {type === 'postponed' && (
              <div>
                <label htmlFor="inc-new" className="block text-base font-medium text-ink">
                  Nouvelle date (facultatif pour une tâche flexible)
                </label>
                <input id="inc-new" type="datetime-local" className={field} value={newStart} onChange={(e) => setNewStart(e.target.value)} />
              </div>
            )}

            {type === 'overrun' && (
              <div>
                <label htmlFor="inc-extra" className="block text-base font-medium text-ink">Minutes en plus</label>
                <input id="inc-extra" type="number" min="5" step="5" className={field} value={extra} onChange={(e) => setExtra(e.target.value)} />
              </div>
            )}

            {type === 'blocked' && (
              <>
                <div>
                  <label htmlFor="inc-bs" className="block text-base font-medium text-ink">Début</label>
                  <input id="inc-bs" type="datetime-local" className={field} value={blockStart} onChange={(e) => setBlockStart(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="inc-bm" className="block text-base font-medium text-ink">Durée (minutes)</label>
                  <input id="inc-bm" type="number" min="5" step="5" className={field} value={blockMin} onChange={(e) => setBlockMin(e.target.value)} />
                </div>
              </>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit">Voir les changements</Button>
              <Button type="button" variant="secondary" onClick={close}>Annuler</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default function RescheduleModal({ open, onClose, onApplied }) {
  if (!open) return null
  return <ModalBody onClose={onClose} onApplied={onApplied} />
}