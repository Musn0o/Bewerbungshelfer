import { describe, expect, it } from 'vitest'
import {
  cleanValue,
  normalizeAvailability,
  normalizeKey,
  parseCompanies,
  stripMarkdown,
} from '../parser'

const MESSY_RESPONSE = `Sure! Here are the results I found for you. I used web search. 😊

\`\`\`text
=== BEWERBUNG ===
**FIRMA:** Pflegeklinik Sonnenschein GmbH
STRASSE: Sonnenallee 12
PLZ_ORT: 12045 Berlin
ANSPRECHPARTNER: Frau Dr. Anna Schmidt
ANREDE: Sehr geehrte Frau Schmidt
AUSBILDUNGSBERUF: Pflegefachfrau
BEGINN: 01.09.2026
BEWERBUNGSFRIST: 30.06.2026
AUSBILDUNG_VERFÜGBAR: JA
PERSÖNLICHER_SATZ: Die Klinik verbindet menschliche Nähe mit moderner Pflege.
QUELLE: https://example.com/karriere
=== ENDE ===
\`\`\`

And the second one:

\`\`\`
===BEWERBUNG===
firma: Autohaus Müller
strasse: Industriestraße 5
plz_ort: 20095 Hamburg
ansprechpartner: unbekannt
anrede: Sehr geehrte Damen und Herren
ausbildungsberuf: Automobilkaufmann/-frau
beginn: 01.08.2026
bewerbungsfrist: UNBEKANNT
ausbildung_verfuegbar: unklar
persoenlicher_satz: Ich interessiere mich für moderne Mobilität.
quelle: <https://example.com/auto>
===ENDE===
\`\`\`

Let me know if you need anything else!`

describe('parser', () => {
  it('extracts messy tagged blocks with chatter, fences, bold and umlaut keys', () => {
    const result = parseCompanies(MESSY_RESPONSE)
    expect(result.companies).toHaveLength(2)
    expect(result.usedFallback).toBe(false)

    const [clinic, dealer] = result.companies
    expect(clinic.firma).toBe('Pflegeklinik Sonnenschein GmbH')
    expect(clinic.strasse).toBe('Sonnenallee 12')
    expect(clinic.plzOrt).toBe('12045 Berlin')
    expect(clinic.ansprechpartner).toBe('Frau Dr. Anna Schmidt')
    expect(clinic.anrede).toBe('Sehr geehrte Frau Schmidt')
    expect(clinic.ausbildungsberuf).toBe('Pflegefachfrau')
    expect(clinic.beginn).toBe('01.09.2026')
    expect(clinic.bewerbungsfrist).toBe('30.06.2026')
    expect(clinic.ausbildungVerfuegbar).toBe('JA')
    expect(clinic.persoenlicherSatz).toContain('menschliche Nähe')
    expect(clinic.quelle).toBe('https://example.com/karriere')

    expect(dealer.firma).toBe('Autohaus Müller')
    expect(dealer.ansprechpartner).toBe('')
    expect(dealer.ausbildungVerfuegbar).toBe('UNKLAR')
    expect(dealer.bewerbungsfrist).toBe('')
    expect(dealer.quelle).toBe('https://example.com/auto')
  })

  it('falls back to parsing without markers', () => {
    const result = parseCompanies(`Here you go:
FIRMA: Bäckerei Krüger
STRASSE: Hauptstraße 1
PLZ_ORT: 10115 Berlin
AUSBILDUNG_VERFUEGBAR: ja
QUELLE: https://example.com/baeckerei`)
    expect(result.companies).toHaveLength(1)
    expect(result.companies[0].firma).toBe('Bäckerei Krüger')
    expect(result.companies[0].ausbildungVerfuegbar).toBe('JA')
    expect(result.usedFallback).toBe(true)
    expect(result.warnings.join(' ')).toMatch(/markers/i)
  })

  it('splits multiple marker-less blocks that start with FIRMA', () => {
    const result = parseCompanies(`FIRMA: Erste Firma
STRASSE: A 1
FIRMA: Zweite Firma
STRASSE: B 2`)
    expect(result.companies.map((company) => company.firma)).toEqual(['Erste Firma', 'Zweite Firma'])
  })

  it('skips blocks without a company name and reports when nothing was found', () => {
    expect(parseCompanies('===BEWERBUNG===\nSTRASSE: Ohne Name\n===ENDE===').companies).toHaveLength(0)
    const result = parseCompanies('just some chatter without fields')
    expect(result.companies).toHaveLength(0)
    expect(result.warnings.length).toBeGreaterThan(0)
  })

  it('handles a missing end marker', () => {
    const result = parseCompanies(`===BEWERBUNG===
FIRMA: Offenes Ende
STRASSE: Weg 3
PLZ_ORT: 50667 Köln`)
    expect(result.companies).toHaveLength(1)
    expect(result.companies[0].firma).toBe('Offenes Ende')
  })

  it('accepts a source URL placed on the line after an empty QUELLE field', () => {
    const result = parseCompanies(`===BEWERBUNG===
FIRMA: Quelle GmbH
QUELLE:
https://example.com/quelle
===ENDE===`)
    expect(result.companies[0].quelle).toBe('https://example.com/quelle')
  })

  it('uses the generic salutation when the contact person is unknown', () => {
    const result = parseCompanies(`===BEWERBUNG===
FIRMA: Anonym GmbH
ANSPRECHPARTNER: UNBEKANNT
ANREDE: UNBEKANNT
===ENDE===`)
    expect(result.companies[0].ansprechpartner).toBe('')
    expect(result.companies[0].anrede).toBe('Sehr geehrte Damen und Herren')
  })
})

describe('parser helpers', () => {
  it('normalises keys with umlauts and spaces', () => {
    expect(normalizeKey('Ausbildung verfügbar')).toBe('AUSBILDUNG_VERFUEGBAR')
    expect(normalizeKey('Persönlicher Satz')).toBe('PERSOENLICHER_SATZ')
    expect(normalizeKey('  quelle  ')).toBe('QUELLE')
  })

  it('normalises availability values', () => {
    expect(normalizeAvailability('JA')).toBe('JA')
    expect(normalizeAvailability('ja, aktuell')).toBe('JA')
    expect(normalizeAvailability('Yes')).toBe('JA')
    expect(normalizeAvailability('verfügbar')).toBe('JA')
    expect(normalizeAvailability('NEIN')).toBe('NEIN')
    expect(normalizeAvailability('No')).toBe('NEIN')
    expect(normalizeAvailability('nicht verfügbar')).toBe('NEIN')
    expect(normalizeAvailability('UNKLAR')).toBe('UNKLAR')
    expect(normalizeAvailability('unknown')).toBe('UNKLAR')
    expect(normalizeAvailability('')).toBe('UNKLAR')
  })

  it('cleans markdown links, quotes and unknown values', () => {
    expect(cleanValue('“[Website](https://example.com)”')).toBe('https://example.com')
    expect(cleanValue('**UNBEKANNT**')).toBe('')
    expect(cleanValue('  N/A ')).toBe('')
    expect(cleanValue('  Mehrere   Wörter ')).toBe('Mehrere Wörter')
  })

  it('strips markdown while keeping key underscores', () => {
    const stripped = stripMarkdown('```text\n**AUSBILDUNG_VERFUEGBAR:** JA\n```')
    expect(stripped).toContain('AUSBILDUNG_VERFUEGBAR: JA')
    expect(stripped).not.toContain('```')
    expect(stripped).not.toContain('**')
  })
})
