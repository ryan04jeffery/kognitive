import { describe, expect, it } from 'vitest'
import { formatAmount, formatCountdown, formatRelative, initials } from './format'

describe('formatCountdown', () => {
  it.each([
    [0, '0:00'],
    [-5000, '0:00'],
    [42_000, '0:42'],
    [12 * 60_000 + 9_000, '12:09'],
    [5 * 3_600_000 + 7 * 60_000, '5h 07m'],
    [3 * 86_400_000 + 4 * 3_600_000, '3d 4h'],
  ])('%i ms → %s', (ms, expected) => {
    expect(formatCountdown(ms)).toBe(expected)
  })
})

describe('formatRelative', () => {
  const now = Date.parse('2026-01-01T12:00:00Z')
  it('describes past and future times', () => {
    expect(formatRelative(now - 2 * 3_600_000, now)).toBe('2 hours ago')
    expect(formatRelative(now + 5 * 60_000, now)).toBe('in 5 minutes')
    expect(formatRelative(now - 10_000, now)).toBe('just now')
    expect(formatRelative(now + 2_000, now)).toBe('just now')
  })
})

describe('small formatters', () => {
  it('formats amounts and initials', () => {
    expect(formatAmount(1200)).toBe('1,200')
    expect(initials('Chloé Dubois')).toBe('CD')
    expect(initials('Morgan Reyes Smith')).toBe('MR')
  })
})
