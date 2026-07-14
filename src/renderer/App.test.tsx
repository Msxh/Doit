import { describe, expect, it } from 'vitest'
import App from './App'
import { resolveEntityRoute } from './entityRouting'

describe('App calendar integration', () => {
  it('loads the calendar-aware application shell', () => {
    expect(App).toBeTypeOf('function')
  })
})

describe('entity opening routes', () => {
  it('routes active custom and inbox entities to their exact list query', () => {
    expect(resolveEntityRoute('task', { status: 'active', listId: 'work' })).toEqual({ view: 'all', listId: 'work' })
    expect(resolveEntityRoute('task', { status: 'active', listId: 'inbox' })).toEqual({ view: 'inbox', listId: null })
    expect(resolveEntityRoute('note', { status: 'active', listId: 'notes' })).toEqual({ view: 'all', listId: 'notes' })
    expect(resolveEntityRoute('note', { status: 'active', listId: 'inbox' })).toEqual({ view: 'inbox', listId: null })
  })

  it('routes completed and deleted entities to recovery views', () => {
    expect(resolveEntityRoute('task', { status: 'completed', listId: 'work' })).toEqual({ view: 'completed', listId: null })
    expect(resolveEntityRoute('task', { status: 'deleted', listId: 'work' })).toEqual({ view: 'trash', listId: null })
    expect(resolveEntityRoute('note', { status: 'deleted', listId: 'notes' })).toEqual({ view: 'trash', listId: null })
  })
})
