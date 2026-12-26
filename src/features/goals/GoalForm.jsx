// P3 : formulaire d'objectif (creation et modification)
import { useState } from 'react'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'

// onSubmit(data) renvoie un objet d'erreurs (vide si tout va bien).
export default function GoalForm({ goal, onSubmit }) {
  const [v, setV] = useState({
    title: goal?.title ?? '',
    description: goal?.description ?? '',
    deadline: goal?.deadline?.slice(0, 10) ?? '',
    importance: goal?.importance ?? 3,
    type: goal?.type ?? 'court_terme',
  })
  const [errors, setErrors] = useState({})
  const bind = (name) => ({ value: v[name], error: errors[name], onChange: (e) => setV({ ...v, [name]: e.target.value }) })

  function submit(e) {
    e.preventDefault()
    setErrors(onSubmit({ ...v, importance: Number(v.importance) }))
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <Input label="Titre" placeholder="Réussir l’examen de réseaux" {...bind('title')} />
      <Input label="Description" {...bind('description')} />
      <Input label="Échéance" type="date" {...bind('deadline')} />
      <Select label="Importance (1 à 5)" {...bind('importance')}>
        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
      </Select>
      <Select label="Type" {...bind('type')}>
        <option value="court_terme">Court terme</option>
        <option value="long_terme">Long terme</option>
      </Select>
      <Button type="submit">Enregistrer</Button>
    </form>
  )
}
