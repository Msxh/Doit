import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import StickyTaskWindow from './components/StickyTaskWindow'
import './styles.css'
import './focus-select.css'
import './habit-scope.css'
import './calendar-print-menu.css'
import './habit-form-select.css'
import './task-schedule-select.css'
import './task-estimate-select.css'
import './batch-task-select.css'
import './quick-template-select.css'
import './search-filter-select.css'
import './tag-merge-select.css'
import './quadrant-select.css'
import './calendar-parity.css'
import './batch-schedule.css'
import './focus-common-presets.css'
import './focus-record-date-picker.css'
import './habit-list-parity.css'
import './tag-editor-parity.css'
import './calendar-view-menu-parity.css'
import './task-menu-schedule-parity.css'
import './sidebar-list-menu-parity.css'
import './settings-about-parity.css'
import './settings-connections-parity.css'
import './view-preference-menu-parity.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 }
  }
})
const stickyTaskId = new URLSearchParams(window.location.search).get('stickyTask')

function AppRoot() {
  const [ready, setReady] = React.useState(false)
  const [initialScope, setInitialScope] = React.useState<
    { kind: 'list'; listId: string } | { kind: 'tag'; tagId: string } | { kind: 'filter'; filterId: string } | undefined
  >()

  React.useEffect(() => {
    let mounted = true
    void window.doit.window.scopeContext().then((result) => {
      if (result.ok && result.data) {
        const scope = result.data.kind === 'list'
          ? { kind: 'list' as const, listId: result.data.id }
          : result.data.kind === 'tag'
            ? { kind: 'tag' as const, tagId: result.data.id }
            : { kind: 'filter' as const, filterId: result.data.id }
        if (mounted) setInitialScope(scope)
      }
    }).finally(() => { if (mounted) setReady(true) })
    return () => { mounted = false }
  }, [])

  return ready ? <App initialScope={initialScope} /> : null
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {stickyTaskId ? <StickyTaskWindow taskId={stickyTaskId} /> : <AppRoot />}
    </QueryClientProvider>
  </React.StrictMode>
)
