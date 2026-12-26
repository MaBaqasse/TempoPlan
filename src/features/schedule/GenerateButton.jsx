// P3 : Bouton Generer mon planning (apercu du moteur de P4, puis validation)
import { useState } from 'react'
import toast from 'react-hot-toast'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import { formatDateTime } from '@/features/activities/activityUtils'
import { applyPlacements, previewGeneratedSchedule } from '@/services/planningService'

export default function GenerateButton({ onApplied }) {
  const [preview, setPreview] = useState(null)
  const [skipped, setSkipped] = useState([])
  const chosen = preview?.placements.filter((p) => !skipped.includes(p.id)) ?? []

  function apply() {
    const res = applyPlacements(chosen)
    if (res.ok) toast.success(`${res.applied} tâche(s) planifiée(s).`)
    else toast.error(`${res.failed.length} tâche(s) non enregistrée(s).`)
    setPreview(null)
    onApplied()
  }

  return (
    <>
      <Button onClick={() => { setSkipped([]); setPreview(previewGeneratedSchedule()) }}>Générer mon planning</Button>
      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title="Votre planning est prêt"
        description={preview && `${preview.placements.length} tâche(s) placée(s), ${preview.unscheduled.length} non placée(s). Décochez pour ajuster.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreview(null)}>Annuler</Button>
            <Button onClick={apply} disabled={chosen.length === 0}>Appliquer</Button>
          </>
        }
      >
        <ul className="space-y-2">
          {preview?.placements.map((p) => (
            <li key={p.id}>
              <label className="flex gap-2">
                <input type="checkbox" checked={!skipped.includes(p.id)}
                  onChange={() => setSkipped((s) => (s.includes(p.id) ? s.filter((id) => id !== p.id) : [...s, p.id]))} />
                <span>{p.activity.title} : {formatDateTime(p.start)}</span>
              </label>
            </li>
          ))}
          {preview?.unscheduled.map((u) => (
            <li key={u.id} className="text-red-700">{u.activity.title} : {u.message}</li>
          ))}
        </ul>
      </Modal>
    </>
  )
}
