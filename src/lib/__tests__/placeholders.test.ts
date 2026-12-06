import { describe, expect, it } from 'vitest'
import {
  findMissingPlaceholders,
  replacePlaceholders,
  stripUnknownPlaceholders,
} from '../placeholders'

const values = {
  FIRMA: 'Muster GmbH',
  ANSPRECHPARTNER_ANREDE: 'Sehr geehrte Frau Muster',
  AUSBILDUNGSBERUF: 'Kaufmann für Büromanagement',
  BEGINN: '01.09.2026',
  PERSOENLICHER_SATZ: 'Ihre Werte überzeugen mich.',
}

describe('placeholders', () => {
  it('detects all missing placeholders in an empty letter', () => {
    expect(findMissingPlaceholders('')).toHaveLength(5)
  })

  it('accepts case and whitespace variants inside the braces', () => {
    const letter = `{{ firma }} {{ANSPRECHPARTNER_ANREDE}} {{Ausbildungsberuf}}
{{ BEGINN }} {{Persoenlicher_Satz}}`
    expect(findMissingPlaceholders(letter)).toEqual([])
  })

  it('reports only the placeholders that are actually missing', () => {
    expect(findMissingPlaceholders('{{FIRMA}} {{BEGINN}}')).toEqual([
      '{{ANSPRECHPARTNER_ANREDE}}',
      '{{AUSBILDUNGSBERUF}}',
      '{{PERSOENLICHER_SATZ}}',
    ])
  })

  it('replaces placeholders case-insensitively and repeatedly', () => {
    const letter =
      '{{FIRMA}} {{ firma }} {{ANSPRECHPARTNER_ANREDE}} {{AUSBILDUNGSBERUF}} {{BEGINN}} {{PERSOENLICHER_SATZ}}'
    const replaced = replacePlaceholders(letter, values)
    expect(replaced).not.toMatch(/\{\{/)
    expect(replaced).toContain('Muster GmbH Muster GmbH')
    expect(replaced).toContain('Sehr geehrte Frau Muster')
    expect(replaced).toContain('01.09.2026')
  })

  it('removes placeholders that were not replaced so raw braces never reach the PDF', () => {
    expect(stripUnknownPlaceholders('Hallo {{UNBEKANNT}} Welt {{FIRMA}}')).toBe(
      'Hallo  Welt ',
    )
  })
})
