// P1 : page « Mot de passe oublié » en 3 étapes : e-mail, code + nouveau mot de passe, confirmation.
// Simulation sans serveur : le code de vérification s’affiche à l’écran au lieu d’être envoyé par e-mail.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Info } from 'lucide-react'
import AuthSplit from '@/components/common/AuthSplit'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import { requestPasswordReset, resetPassword } from '@/services/authService'

const REQUIRED = 'Ce champ est obligatoire.'
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_RULE =
  'Le mot de passe doit contenir au moins 8 caractères, une majuscule et un chiffre.'

const texts = {
  email: {
    title: 'Mot de passe oublié\u00A0?',
    subtitle: 'Saisissez votre adresse e-mail pour le réinitialiser',
  },
  reset: {
    title: 'Choisissez un nouveau mot de passe',
    subtitle: 'Entrez le code de vérification, puis votre nouveau mot de passe',
  },
  done: { title: 'Mot de passe modifié', subtitle: 'Vous pouvez maintenant vous connecter' },
}

const linkButton =
  'text-sm font-medium text-primary-500 underline underline-offset-2 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-500'

export default function ForgotPassword() {
  const [step, setStep] = useState('email') // 'email' | 'reset' | 'done'
  const [email, setEmail] = useState('')
  const [demoCode, setDemoCode] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  function handleEmail(e) {
    e.preventDefault()
    const clean = email.trim()
    if (!clean) return setErrors({ email: REQUIRED })
    if (!EMAIL_FORMAT.test(clean))
      return setErrors({
        email: 'Saisissez une adresse e-mail valide, par exemple vous@exemple.com.',
      })

    const result = requestPasswordReset(clean)
    if (!result.ok) return setErrors({ email: result.error })

    setErrors({})
    setDemoCode(result.code)
    setStep('reset')
  }

  function handleNewCode() {
    const result = requestPasswordReset(email)
    if (!result.ok) return setErrors({ code: result.error })
    setDemoCode(result.code)
    setCode('')
    setErrors({})
    setNotice('Un nouveau code a été généré.')
  }

  function handleChangeEmail() {
    setStep('email')
    setCode('')
    setPassword('')
    setConfirm('')
    setErrors({})
    setNotice('')
  }

  async function handleReset(e) {
    e.preventDefault()
    setNotice('')
    const next = {}
    if (!code.trim()) next.code = REQUIRED
    else if (!/^\d{6}$/.test(code.trim())) next.code = 'Le code contient 6 chiffres.'
    if (!password) next.password = REQUIRED
    else if (password.length < 8 || !/[A-Z]/.test(password) || !/\d/.test(password))
      next.password = PASSWORD_RULE
    if (!confirm) next.confirm = REQUIRED
    else if (confirm !== password) next.confirm = 'Les mots de passe ne correspondent pas.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    const result = await resetPassword({ email, code, newPassword: password })
    setBusy(false)

    if (!result.ok) return setErrors({ code: result.error })
    setErrors({})
    setStep('done')
  }

  return (
    <AuthSplit title={texts[step].title} subtitle={texts[step].subtitle}>
      {step === 'email' && (
        <form onSubmit={handleEmail} noValidate className="space-y-4">
          <p className="text-sm text-muted">
            Nous vous aiderons à choisir un nouveau mot de passe pour votre compte.
          </p>
          <Input
            label={'Adresse e-mail\u00A0:'}
            type="email"
            placeholder="vous@exemple.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
          />
          <Button type="submit" className="mt-2 w-full py-3 font-semibold">
            Envoyer le code
          </Button>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleReset} noValidate className="space-y-4">
          <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p>
              <strong>Mode démonstration.</strong> TempoPlan n’a pas de serveur : aucun e-mail n’est
              envoyé. Votre code de vérification est{' '}
              <strong className="font-mono text-base tracking-widest">{demoCode}</strong>.
            </p>
          </div>

          <Input
            label={'Code de vérification\u00A0:'}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6 chiffres"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={errors.code}
          />
          <Input
            label={'Nouveau mot de passe\u00A0:'}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <Input
            label={'Confirmer le mot de passe\u00A0:'}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
          />

          {notice && (
            <p role="status" className="text-sm text-green-800">
              {notice}
            </p>
          )}

          <Button type="submit" disabled={busy} className="mt-2 w-full py-3 font-semibold">
            {busy ? 'Modification…' : 'Modifier le mot de passe'}
          </Button>

          <div className="flex flex-wrap justify-between gap-2 pt-1">
            <button type="button" onClick={handleNewCode} className={linkButton}>
              Générer un nouveau code
            </button>
            <button type="button" onClick={handleChangeEmail} className={linkButton}>
              Changer d’adresse e-mail
            </button>
          </div>
        </form>
      )}

      {step === 'done' && (
        <div className="py-4 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-green-700">
            <Check className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="mt-4 text-lg font-semibold text-ink">Votre mot de passe a été modifié.</p>
          <p className="mt-1 text-sm text-muted">Utilisez-le pour vous connecter à votre compte.</p>
          <Button to="/login" className="mt-6 w-full py-3 font-semibold">
            Se connecter
          </Button>
        </div>
      )}

      {step !== 'done' && (
        <p className="pt-5 text-center text-xs text-ink">
          <Link
            to="/login"
            className="inline-flex items-center gap-1 font-semibold text-primary-500 underline underline-offset-2 hover:text-primary-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Retour à la connexion
          </Link>
        </p>
      )}
    </AuthSplit>
  )
}
