import { describe, expect, it } from 'vitest'
import {
  mergeCompanyResults,
  normalizedCompanyName,
  splitResearchBatches,
} from '../research'
import { emptyCompany } from '../types'

function company(name: string) {
  return { ...emptyCompany(), firma: name }
}

describe('splitResearchBatches', () => {
  it('splits companies into batches of ten by default', () => {
    const lines = Array.from({ length: 25 }, (_, index) => `Company ${index + 1}`)
    const batches = splitResearchBatches(lines)
    expect(batches).toHaveLength(3)
    expect(batches.map((batch) => batch.length)).toEqual([10, 10, 5])
  })

  it('returns no batches for an empty list or invalid batch size', () => {
    expect(splitResearchBatches([])).toEqual([])
    expect(splitResearchBatches(['A'], 0)).toEqual([])
  })
})

describe('mergeCompanyResults', () => {
  it('appends new companies and de-duplicates by normalised name', () => {
    const existing = [company('Autohaus Müller')]
    const incoming = [company(' autohaus   müller '), company('Pflegeklinik Sonnenschein')]

    const result = mergeCompanyResults(existing, incoming)

    expect(result.companies.map((entry) => entry.firma)).toEqual([
      'Autohaus Müller',
      'Pflegeklinik Sonnenschein',
    ])
    expect(result.added).toBe(1)
    expect(result.skipped).toBe(1)
  })

  it('respects the total company limit', () => {
    const existing = [company('A'), company('B')]
    const incoming = [company('C'), company('D')]

    const result = mergeCompanyResults(existing, incoming, 3)

    expect(result.companies.map((entry) => entry.firma)).toEqual(['A', 'B', 'C'])
    expect(result.added).toBe(1)
    expect(result.skipped).toBe(1)
  })

  it('normalises case and repeated whitespace', () => {
    expect(normalizedCompanyName('  Muster   GmbH ')).toBe('muster gmbh')
  })
})
