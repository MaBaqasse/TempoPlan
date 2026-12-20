// P4 : page "Créneaux libres" (recherche de creneaux pour une nouvelle tache).
import SlotSuggestions from '@/features/freeSlots/SlotSuggestions'

export default function FreeSlots() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-2xl font-bold text-ink">Créneaux libres</h1>
      <SlotSuggestions />
    </div>
  )
}
