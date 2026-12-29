import { describe, expect, it } from 'vitest'
import { checkProfile, ProfileStore } from '../src/data/profile'

function memory(): Storage {
  const map = new Map<string, string>()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    get length() {
      return map.size
    },
  }
}
const blocked: Storage = {
  ...memory(),
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
  removeItem: () => {
    throw new Error('blocked')
  },
}
const input = { name: ' Alex ', team: ' Drive team ', pin: '' }

describe('checking what was typed', () => {
  it('needs a name and a team', () => {
    expect(Object.keys(checkProfile({ name: ' ', team: '', pin: '' }))).toEqual(['name', 'team'])
  })
  it('takes no PIN, or 4 to 8 digits', () => {
    expect(checkProfile(input)).toEqual({})
    expect(checkProfile({ ...input, pin: '1234' })).toEqual({})
    for (const pin of ['123', '123456789', '12a4']) expect(checkProfile({ ...input, pin }).pin).toBeDefined()
  })
})

describe('the profile on this device', () => {
  it('starts with none', () => {
    expect(new ProfileStore(memory(), memory()).read()).toEqual({ status: 'none' })
  })
  it('signs in on create, trims, and is remembered without a PIN', () => {
    const local = memory()
    new ProfileStore(local, memory()).create(input)
    expect(new ProfileStore(local, memory()).read()).toEqual({ status: 'in', name: 'Alex', team: 'Drive team', hasPin: false })
  })
  it('stays signed out until signed in again', () => {
    const local = memory()
    const store = new ProfileStore(local, memory())
    store.create(input)
    store.signOut()
    expect(new ProfileStore(local, memory()).read().status).toBe('out')
    expect(store.signIn('')).toBe(true)
    expect(store.read().status).toBe('in')
  })
  it('asks for the PIN again in a new browser session, and does not store it as typed', () => {
    const local = memory()
    const session = memory()
    new ProfileStore(local, session).create({ ...input, pin: '4821' })
    expect(local.getItem('scrapmatch.profile')).not.toContain('4821')
    expect(new ProfileStore(local, session).read().status).toBe('in')
    const later = new ProfileStore(local, memory())
    expect(later.read().status).toBe('out')
    expect(later.signIn('0000')).toBe(false)
    expect(later.read().status).toBe('out')
    expect(later.signIn('4821')).toBe(true)
  })
  it('can change name and team, keep the PIN, replace it or remove it', () => {
    const local = memory()
    const store = new ProfileStore(local, memory())
    store.create({ ...input, pin: '4821' })
    store.update({ name: 'Sam', team: 'Build team', pin: '' }, 'keep')
    expect(store.read()).toEqual({ status: 'in', name: 'Sam', team: 'Build team', hasPin: true })
    store.update({ name: 'Sam', team: 'Build team', pin: '9999' }, 'set')
    store.signOut()
    expect(store.signIn('4821')).toBe(false)
    expect(store.signIn('9999')).toBe(true)
    store.update({ name: 'Sam', team: 'Build team', pin: '' }, 'remove')
    expect(store.read()).toMatchObject({ status: 'in', hasPin: false })
  })
  it('can be forgotten, for a forgotten PIN', () => {
    const local = memory()
    const store = new ProfileStore(local, memory())
    store.create({ ...input, pin: '4821' })
    store.forget()
    expect(store.read()).toEqual({ status: 'none' })
  })
  it('ignores a damaged record', () => {
    const local = memory()
    local.setItem('scrapmatch.profile', '{nope')
    expect(new ProfileStore(local, memory()).read()).toEqual({ status: 'none' })
  })
  it('still works for this visit when the browser blocks storage', () => {
    const store = new ProfileStore(blocked, blocked)
    store.create(input)
    expect(store.read()).toMatchObject({ status: 'in', name: 'Alex' })
  })
})
