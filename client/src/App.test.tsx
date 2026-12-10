import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows the API as online when the health check succeeds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: () =>
          Promise.resolve({ status: 'ok', uptimeSeconds: 1, timestamp: new Date().toISOString() }),
      }),
    )
    render(<App />)
    expect(screen.getByRole('heading', { name: /kognitive auction/i })).toBeInTheDocument()
    expect(await screen.findByText('online')).toBeInTheDocument()
  })

  it('shows the API as unreachable when the health check fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    render(<App />)
    expect(await screen.findByText('unreachable')).toBeInTheDocument()
  })
})
