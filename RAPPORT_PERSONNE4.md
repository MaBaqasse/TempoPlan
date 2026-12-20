# Rapport Personne 4 : moteur de planification

## Fichiers créés
| Fichier | Rôle |
|---|---|
| `src/lib/planningCore.js` | Noyau commun : dates, disponibilités, obstacles (fixes, récurrences), recherche de trous, pauses/marges (3 niveaux), adaptateur de priorité |
| `src/lib/__tests__/planningHelpers.js` | Utilitaires de test |
| `src/lib/__tests__/scheduler.test.js`, `freeSlots.test.js`, `rescheduler.test.js` | 38 tests Vitest |
| `src/services/planningService.js` | Pont vers le projet : lit via activitiesService/settingsService, écrit seulement via `updateActivity` |
| `src/pages/FreeSlots.jsx` | Page « Créneaux libres » |

## Fichiers complétés (squelettes P4)
`src/lib/scheduler.js`, `src/lib/freeSlots.js`, `src/lib/rescheduler.js`, `src/features/freeSlots/SlotSuggestions.jsx`

## Fichiers existants modifiés (changements minimaux)
- `src/routes/index.jsx` : +1 import et +1 route `/app/free-slots`.
- `src/components/common/Sidebar.jsx` : +1 lien « Créneaux libres » (+ import d'icône).
- `src/features/assistant/mockSlots.js` : `flexibleSlots` appelle désormais `suggestSlotsForTask` (vrai moteur) à la place de la version provisoire. Le cas des activités fixes reste inchangé.

## Fonctionnement
- **generateSchedule(activities, settings, options)** : fixes intactes (récurrences `daily`/`weekly` développées), flexibles placées au plus tôt avant l'échéance, dans les jours/heures de disponibilité, avec pause + marge (`breakMinutes`, `bufferPercent`), sinon pause seule, sinon aucune marge (jamais de chevauchement). 3 stratégies d'ordre (priorité, échéance, mixte) : la meilleure est retenue. Retourne `{ schedule, placements, unscheduled, changes, stats, strategy, warnings }`.
- **findFreeSlots(activities, settings, duration, deadline, options)** : propose jusqu'à 6 créneaux triés par pertinence (0-100) avec raisons, max 2 par jour. `findFreeIntervals` donne les périodes libres brutes.
- **reschedule(schedule, incident, settings)** : incidents `cancelled`, `postponed`, `overrun`, `blocked`. Retourne `{ ok, schedule, changes (avant/après + patch), unplaced, fixedConflicts, summary, message }`. Ne modifie jamais le planning d'entrée. P5 affiche `changes` et appelle `applyChanges(changes)` du service.
- **Priorité** : `priorityScore` (P3) renvoie encore 0 ; le moteur utilise alors une estimation locale (priorité + urgence de l'échéance) et bascule automatiquement sur le score de P3 dès qu'il renvoie une valeur > 0.

## Points d'intégration à connaître
- P3 (`GenerateButton`, `Planning`) et P5 (`RescheduleModal`, `ChangesPreview`) sont encore des squelettes : je n'y ai pas touché. Ils appellent `previewGeneratedSchedule()` / `applyPlacements()` et `previewReschedule(incident)` / `applyChanges(changes)` de `planningService.js`.
- Une tâche flexible dont l'échéance est dépassée est signalée (`overdue`), pas placée.

## Commandes
```
npm install
npm run dev     # puis ouvrir http://localhost:5173
npm test
npm run build
```
