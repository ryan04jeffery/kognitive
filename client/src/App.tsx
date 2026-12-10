import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ApiError } from '@/lib/api'
import { LandingPage } from '@/pages/landing-page'
import { NotFoundPage } from '@/pages/not-found-page'

const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  // The sandbox app is code-split from the landing page so first paint stays small.
  {
    path: '/s/:sandboxId',
    lazy: async () => ({ Component: (await import('@/pages/sandbox-layout')).SandboxLayout }),
    children: [
      {
        index: true,
        lazy: async () => ({ Component: (await import('@/pages/auctions-page')).AuctionsPage }),
      },
      {
        path: 'auctions/:auctionId',
        lazy: async () => ({
          Component: (await import('@/pages/auction-detail-page')).AuctionDetailPage,
        }),
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])

export default function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Sockets keep data fresh; avoid refetching on every focus.
            staleTime: 30_000,
            retry: (count, error) =>
              !(error instanceof ApiError && error.status < 500) && count < 2,
          },
        },
      }),
  )
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <RouterProvider router={router} />
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
