import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { formatRelativeTime } from './date'

const NOW = new Date(2026, 5, 15, 12, 0)
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()

describe('formatRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    [0, 'Now'],
    [5, '5m ago'],
    [3 * 60, '3h ago'],
    [26 * 60, 'Yesterday'],
    [3 * 24 * 60, '3d ago'],
    [10 * 24 * 60, 'Jun 5'],
    [365 * 24 * 60, 'Jun 15, 2025'],
  ])('describes %s minutes ago in English', (minutes, expected) => {
    expect(formatRelativeTime(ago(minutes), 'en')).toBe(expected)
  })

  it('follows the app language', () => {
    expect(formatRelativeTime(ago(26 * 60), 'es')).toBe('Ayer')
    expect(formatRelativeTime(ago(26 * 60), 'vi')).toBe('Hôm qua')
  })

  it('shows nothing for a missing date', () => {
    expect(formatRelativeTime('', 'en')).toBe('')
  })
})
