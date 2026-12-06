import { describe, expect, it } from 'vitest'
import { prepareBodyText, wrapText } from '../letterPdf'
import { EMPTY_PROFILE, type CompanyData } from '../types'

const company: CompanyData = {
  id: 'c1',
  firma: 'Muster GmbH',
  strasse: 'Musterweg 1',
  plzOrt: '10115 Berlin',
  ansprechpartner: 'Frau Schmidt',
  anrede: 'Sehr geehrte Frau Schmidt',
  ausbildungsberuf: 'Kauffrau für Büromanagement',
  beginn: '01.09.2026',
  bewerbungsfrist: '30.06.2026',
  ausbildungVerfuegbar: 'JA',
  persoenlicherSatz: 'Ihre nachhaltige Ausrichtung überzeugt mich.',
  quelle: 'https://example.com',
}

describe('prepareBodyText', () => {
  it('replaces all placeholders and removes leftovers', () => {
    const letter =
      '{{ANSPRECHPARTNER_ANREDE}},\n\nich bewerbe mich bei {{FIRMA}} als {{AUSBILDUNGSBERUF}} ab {{BEGINN}}. {{PERSOENLICHER_SATZ}} {{UNBEKANNT}}\n\nMit freundlichen Grüßen'
    const { paragraphs } = prepareBodyText(letter, company)
    const text = paragraphs.join('\n')
    expect(text).toContain('Sehr geehrte Frau Schmidt,')
    expect(text).toContain('Muster GmbH')
    expect(text).toContain('Kauffrau für Büromanagement')
    expect(text).toContain('01.09.2026')
    expect(text).toContain('Ihre nachhaltige Ausrichtung überzeugt mich.')
    expect(text).not.toMatch(/\{\{/)
    expect(text.match(/sehr geehrte/gi)).toHaveLength(1)
  })

  it('drops a duplicated name after the closing and always includes the personal sentence', () => {
    const letter =
      '{{ANSPRECHPARTNER_ANREDE}},\n\nIch bewerbe mich bei {{FIRMA}}.\n\nMit freundlichen Grüßen\n\nMax Mustermann'
    const { paragraphs } = prepareBodyText(letter, company)
    const text = paragraphs.join('\n')
    expect(text).not.toContain('Max Mustermann')
    expect(text).toContain(company.persoenlicherSatz)
    expect(paragraphs[paragraphs.length - 1]).toBe('Mit freundlichen Grüßen')
  })

  it('moves a personal sentence that was placed after the closing back before it', () => {
    const letter = `{{ANSPRECHPARTNER_ANREDE}},

Ich bewerbe mich bei {{FIRMA}}.

Mit freundlichen Grüßen

${company.persoenlicherSatz}`
    const { paragraphs } = prepareBodyText(letter, company)
    const text = paragraphs.join('\n')
    expect(text.match(new RegExp(company.persoenlicherSatz.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))).toHaveLength(1)
    expect(text.indexOf(company.persoenlicherSatz)).toBeLessThan(text.indexOf('Mit freundlichen Grüßen'))
  })

  it('adds a missing comma after an existing salutation line', () => {
    const { paragraphs } = prepareBodyText(
      '{{ANSPRECHPARTNER_ANREDE}}\n\nIch bewerbe mich bei {{FIRMA}}.\n\nMit freundlichen Grüßen',
      company,
    )
    expect(paragraphs[0]).toBe('Sehr geehrte Frau Schmidt,')
  })

  it('adds a salutation and closing when the AI omitted them', () => {
    const { paragraphs } = prepareBodyText('Ich bewerbe mich bei {{FIRMA}}.', company)
    expect(paragraphs[0]).toBe('Sehr geehrte Frau Schmidt,')
    expect(paragraphs[paragraphs.length - 1]).toBe('Mit freundlichen Grüßen')
  })

  it('falls back to a generic salutation and sensible beginn', () => {
    const { paragraphs } = prepareBodyText('{{ANSPRECHPARTNER_ANREDE}} {{BEGINN}}', {
      ...company,
      anrede: '',
      beginn: '',
      persoenlicherSatz: '',
    })
    const text = paragraphs.join('\n')
    expect(text).toContain('Sehr geehrte Damen und Herren')
    expect(text).toContain('dem nächstmöglichen Zeitpunkt')
  })
})

describe('wrapText', () => {
  it('wraps long text into multiple lines', () => {
    const font = {
      widthOfTextAtSize: (text: string, size: number) => text.length * size * 0.5,
    } as unknown as Parameters<typeof wrapText>[1]
    const lines = wrapText('Dies ist ein langer Satz mit vielen Wörtern.', font, 10, 100)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) {
      expect(font.widthOfTextAtSize(line, 10)).toBeLessThanOrEqual(100)
    }
  })

  it('hard-breaks words that are longer than the line', () => {
    const font = {
      widthOfTextAtSize: (text: string, size: number) => text.length * size * 0.5,
    } as unknown as Parameters<typeof wrapText>[1]
    const lines = wrapText('Donaudampfschifffahrtsgesellschaft', font, 10, 60)
    expect(lines.length).toBeGreaterThan(1)
  })
})

describe('letter input assumptions', () => {
  it('has an empty profile to build on', () => {
    expect(EMPTY_PROFILE.fullName).toBe('')
  })
})
