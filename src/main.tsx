import './i18n'
import './index.css'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { ThemeProvider } from 'next-themes'
import { Loader2 } from 'lucide-react'
import { queryClient } from '@/lib/query'
import { deriveAuth, meQueryOptions } from '@/auth/me'
import { routeTree } from './routeTree.gen'

const router = createRouter({
  routeTree,
  context: {
    auth: { isAuthenticated: false, isAdmin: false, user: null },
    queryClient,
  },
  defaultPreload: 'intent',
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  )
}

function InnerApp() {
  const { data, isLoading } = useQuery(meQueryOptions)
  const auth = deriveAuth(data)

  // Re-run route guards whenever auth state flips (login/logout).
  useEffect(() => {
    void router.invalidate()
  }, [auth.isAuthenticated, auth.isAdmin])

  if (isLoading) return <Splash />
  return <RouterProvider router={router} context={{ auth, queryClient }} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="frizz_theme">
      <QueryClientProvider client={queryClient}>
        <InnerApp />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
