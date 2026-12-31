import { LogOut } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { checkProfile, NAME_MAX, type ProfileInput, type ProfileState } from '../data/profile'
import { focusFirstError } from '../lib/hooks'
import { Dialog } from './Dialog'
import { TextField } from './Field'
import { PIN_HINT, PinField } from './LoginPage'

export function ProfileDialog({ profile, onSave, onSignOut, onClose }: {
  profile: Exclude<ProfileState, { status: 'none' }>
  onSave: (input: ProfileInput, pin: 'keep' | 'set' | 'remove') => void
  onSignOut: () => void
  onClose: () => void
}) {
  const [input, setInput] = useState<ProfileInput>({ name: profile.name, team: profile.team, pin: '' })
  const [removePin, setRemovePin] = useState(false)
  const [tried, setTried] = useState(false)
  const errors = tried ? checkProfile(input) : {}
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTried(true)
    if (Object.keys(checkProfile(input)).length > 0) return focusFirstError(event.currentTarget)
    onSave(input, input.pin ? 'set' : removePin ? 'remove' : 'keep')
  }
  return (
    <Dialog title="Your profile" onClose={onClose}>
      <form className="profile-form" onSubmit={submit} noValidate>
        <TextField id="edit-name" label="Your name" value={input.name} error={errors.name} maxLength={NAME_MAX}
          onChange={(name) => setInput({ ...input, name })} />
        <TextField id="edit-team" label="Team" value={input.team} error={errors.team} maxLength={NAME_MAX}
          onChange={(team) => setInput({ ...input, team })} />
        <PinField id="edit-pin" label={profile.hasPin ? 'New PIN (empty keeps the old one)' : 'PIN (optional)'} value={input.pin}
          error={errors.pin} hint={PIN_HINT} onChange={(pin) => setInput({ ...input, pin })} />
        {profile.hasPin && !input.pin && (
          <label className="switch">
            <input type="checkbox" role="switch" checked={removePin} onChange={(e) => setRemovePin(e.target.checked)} />
            <span className="switch-track" aria-hidden="true" />
            <span>Remove the PIN</span>
          </label>
        )}
        <p className="quiet">Saved only in this browser. Signing out keeps your pieces here.</p>
        <div className="button-row">
          <button type="submit" className="button primary">
            Save
          </button>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="button" onClick={onSignOut}>
            <LogOut size={18} aria-hidden="true" /> Sign out
          </button>
        </div>
      </form>
    </Dialog>
  )
}
