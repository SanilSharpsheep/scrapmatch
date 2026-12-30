import { Route } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { checkProfile, NAME_MAX, type ProfileInput, type ProfileState } from '../data/profile'
import { focusInView, focusSoon, useIsNarrow } from '../lib/hooks'
import { HeroStage } from '../stage/HeroStage'
import { TextField } from './Field'
import './login.css'

export const PIN_HINT = '4 to 8 digits. It stops a casual tap, but it is not real security.'

export function PinField({ id, label, value, error, hint, onChange }: {
  id: string
  label: string
  value: string
  error?: string
  hint?: string
  onChange: (value: string) => void
}) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="control">
        <input
          id={id}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={[error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
      {hint && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}

interface Props {
  profile: ProfileState
  /** Pieces already saved in this browser, so people know they are safe. */
  savedPieces: number
  onCreate: (input: ProfileInput) => void
  onSignIn: (pin: string) => boolean
  onForget: () => void
  onSample: () => void
  onTour: () => void
}

/** The front door: who is at the rack. The sample stays open to anyone. */
export function LoginPage({ profile, savedPieces, onCreate, onSignIn, onForget, onSample, onTour }: Props) {
  // On one column the sample goes first, so nobody thinks a profile is required.
  const sampleFirst = useIsNarrow(860)
  const sample = (
    <div className={`login-sample${sampleFirst ? ' first' : ''}`}>
      <button type="button" className="button large full" onClick={onSample}>
        Try sample project
      </button>
      <p className="quiet">No profile needed. Fictional pieces, nothing saved.</p>
    </div>
  )
  return (
    <div className="login">
      <section className="login-intro">
        <h1 id="view-title" tabIndex={-1}>
          Which offcut <em>fits?</em>
        </h1>
        <p>Enter the rectangle you need. ScrapMatch finds the offcut it fits on and the bin it is in.</p>
        <button type="button" className="button tour-button" onClick={onTour}>
          <Route size={18} aria-hidden="true" /> Take the 30-second tour
        </button>
      </section>
      <section className="panel login-card" aria-labelledby="login-title">
        {sampleFirst && sample}
        {profile.status === 'none' ? (
          <NewProfile savedPieces={savedPieces} onCreate={onCreate} />
        ) : (
          <Returning key={profile.name} profile={profile} onSignIn={onSignIn} onForget={onForget} />
        )}
        {!sampleFirst && sample}
      </section>
      <div className="login-demo">
        <HeroStage />
      </div>
    </div>
  )
}

function NewProfile({ savedPieces, onCreate }: Pick<Props, 'savedPieces' | 'onCreate'>) {
  const [input, setInput] = useState<ProfileInput>({ name: '', team: '', pin: '' })
  const [tried, setTried] = useState(false)
  const errors = tried ? checkProfile(input) : {}
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTried(true)
    const found = Object.keys(checkProfile(input))
    if (found.length === 0) onCreate(input)
    else focusInView(document.getElementById(`profile-${found[0]}`))
  }
  return (
    <form onSubmit={submit} noValidate>
      <h2 id="login-title" tabIndex={-1}>Set up your name tag</h2>
      {savedPieces > 0 && (
        <p className="notice notice-ok">
          {savedPieces === 1 ? '1 piece is' : `${savedPieces} pieces are`} already saved in this browser. Setting up a profile
          keeps {savedPieces === 1 ? 'it' : 'them'}.
        </p>
      )}
      <TextField id="profile-name" label="Your name" value={input.name} error={errors.name} maxLength={NAME_MAX}
        onChange={(name) => setInput({ ...input, name })} />
      <TextField id="profile-team" label="Team" value={input.team} error={errors.team} maxLength={NAME_MAX}
        onChange={(team) => setInput({ ...input, team })} />
      <PinField id="profile-pin" label="PIN (optional)" value={input.pin} error={errors.pin} hint={PIN_HINT}
        onChange={(pin) => setInput({ ...input, pin })} />
      <button type="submit" className="button primary large full">
        Start
      </button>
      <p className="login-fine">
        Your profile and pieces are saved only in this browser. Nothing is sent anywhere, and lists do not sync between devices.
      </p>
    </form>
  )
}

function Returning({ profile, onSignIn, onForget }: {
  profile: Exclude<ProfileState, { status: 'none' }>
  onSignIn: Props['onSignIn']
  onForget: () => void
}) {
  const [pin, setPin] = useState('')
  const [wrong, setWrong] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (onSignIn(pin)) return
    setWrong(true)
    setPin('')
    focusInView(document.getElementById('signin-pin'))
  }
  return (
    <form onSubmit={submit} noValidate>
      <h2 id="login-title" tabIndex={-1}>Welcome back, {profile.name}</h2>
      <p className="quiet">{profile.team}</p>
      {profile.hasPin && (
        <PinField id="signin-pin" label="PIN" value={pin} error={wrong ? 'That PIN does not match.' : undefined}
          onChange={(value) => {
            setPin(value)
            setWrong(false)
          }} />
      )}
      <button type="submit" className="button primary large full">
        Sign in
      </button>
      {replacing ? (
        <div className="notice notice-warning" id="login-replace" tabIndex={-1}>
          <p>
            This removes the name, team and PIN, and anything typed into the part form. Your saved pieces and history stay, and whoever sets up the new profile can
            see them.
          </p>
          <div className="button-row">
            <button type="button" className="button small" onClick={onForget}>
              Remove this profile
            </button>
            <button type="button" className="button small" onClick={() => {
              setReplacing(false)
              focusSoon('login-other')
            }}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button type="button" id="login-other" className="nudge-button login-other" onClick={() => {
          setReplacing(true)
          focusSoon('login-replace')
        }}>
          {profile.hasPin ? 'Not you, or forgot the PIN?' : 'Not you?'}
        </button>
      )}
    </form>
  )
}
