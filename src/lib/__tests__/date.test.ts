import { describe, expect, it } from 'vitest'
import { formatBytes, formatGermanDate, formatPlaceDate, toLocalIsoDate } from '../date'

describe('date formatting', () => {
  it('formats German dates with zero padding', () => {
    expect(formatGermanDate(new Date(2026, 0, 5))).toBe('05.01.2026')
    expect(formatGermanDate(new Date(2026, 11, 31))).toBe('31.12.2026')
  })

  it('returns an empty string for invalid dates', () => {
    expect(formatGermanDate(new Date('not a date'))).toBe('')
  })

  it('formats place and date for the letter', () => {
    const date = new Date(2026, 8, 1)
    expect(formatPlaceDate('Berlin', date)).toBe('Berlin, 01.09.2026')
    expect(formatPlaceDate('   ', date)).toBe('01.09.2026')
  })

  it('creates a local ISO date without timezone shifts', () => {
    expect(toLocalIsoDate(new Date(2026, 0, 2))).toBe('2026-01-02')
    expect(toLocalIsoDate(new Date(2026, 11, 6))).toBe('2026-12-06')
  })
})

describe('formatBytes', () => {
  it('formats byte sizes for the UI', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1,00 KB')
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2,50 MB')
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(Number.NaN)).toBe('–')
  })
})
