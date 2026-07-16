import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import StickyTaskWindow from './components/StickyTaskWindow'
import './styles.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 }
  }
})
const stickyTaskId = new URLSearchParams(window.location.search).get('stickyTask')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {stickyTaskId ? <StickyTaskWindow taskId={stickyTaskId} /> : <App />}
    </QueryClientProvider>
  </React.StrictMode>
)
