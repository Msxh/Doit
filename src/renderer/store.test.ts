import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from './store'

describe('app module state', () => {
  beforeEach(() => useAppStore.setState({ view: 'today', listId: null, scope: { kind: 'smart', view: 'today' }, lastTaskView: 'today', lastTaskListId: null, lastTaskScope: { kind: 'smart', view: 'today' }, searchReturnView: 'today', searchReturnListId: null, selection: null, detailOpen: false }))

  it('keeps the last task location while visiting feature modules', () => {
    useAppStore.getState().setView('all', 'work')
    useAppStore.getState().setView('quadrant')
    useAppStore.getState().openTaskModule()
    expect(useAppStore.getState()).toMatchObject({ view: 'all', listId: 'work' })
  })

  it('returns search results to the module that opened them', () => {
    useAppStore.getState().setView('calendar')
    useAppStore.getState().showSearchResults({ kind: 'task', text: '复盘' })
    useAppStore.getState().closeSearchResults()
    expect(useAppStore.getState().view).toBe('calendar')
  })
})
