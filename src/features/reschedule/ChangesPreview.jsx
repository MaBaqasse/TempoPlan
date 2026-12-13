// P5 : aperçu « Voici ce qui va changer » d'une proposition de reorganisation (rescheduler.js de P4)
import Button from '@/components/ui/Button'

const fmt = (iso) => {
  if (!iso) return 'Non placée'
  const d = new Date(iso)
  const day = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${day} · ${hm}`
}

const LABELS = {
  moved: 'Déplacée',
  placed: 'Nouveau créneau',
  postponed: 'Reportée',
  resized: 'Durée modifiée',
  cancelled: 'Annulée',
  unplaced: 'Sans créneau',
}

function Line({ change }) {
  const { kind, title, before, after, reason } = change
  return (
    <li className="rounded-lg border border-primary-100 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold text-ink">{title}</p>
        <span className="rounded-full bg-primary-100 px-2 py-0.5 text-sm text-primary-700">
          {LABELS[kind] ?? kind}
        </span>
      </div>
      {kind === 'cancelled' ? (
        <p className="mt-1 text-sm text-muted">Prévue : {fmt(before?.start)}</p>
      ) : kind === 'resized' ? (
        <p className="mt-1 text-sm text-ink">
          {before.durationMin} min → {after.durationMin} min
        </p>
      ) : (
        <p className="mt-1 text-sm text-ink">
          <span className="text-muted line-through">{fmt(before?.start)}</span>
          <span aria-hidden="true"> → </span>
          <span className="sr-only"> remplacé par </span>
          <strong>{fmt(after?.start)}</strong>
        </p>
      )}
      {reason && <p className="mt-1 text-sm text-muted">{reason}</p>}
    </li>
  )
}

export default function ChangesPreview({ proposal, onApply, onBack, onCancel, busy = false }) {
  const { changes = [], unplaced = [], fixedConflicts = [], message, ok } = proposal
  const canApply = ok && changes.length > 0

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-ink">Voici ce qui va changer</h3>
      <p role="status" className="text-base text-ink">{message}</p>

      {changes.length > 0 && (
        <ul className="space-y-2">
          {changes.map((c) => (
            <Line key={`${c.id}-${c.kind}`} change={c} />
          ))}
        </ul>
      )}

      {unplaced.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-medium">
            Certaines tâches ne peuvent pas être replacées avant leur échéance. Choisissez celle à reporter.
          </p>
          <ul className="list-disc pl-5">
            {unplaced.map((u) => (
              <li key={u.id}>{u.title} — {u.message}</li>
            ))}
          </ul>
        </div>
      )}

      {fixedConflicts.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Attention, l'imprévu chevauche une activité fixe :{' '}
          {fixedConflicts.map((f) => f.title).join(', ')}.
        </div>
      )}

      <p className="text-sm text-muted">Vos activités fixes ne sont pas modifiées.</p>

      <div className="flex flex-wrap gap-2">
        <Button onClick={onApply} disabled={!canApply || busy}>
          Appliquer les changements
        </Button>
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          Modifier
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
      </div>
    </div>
  )
}