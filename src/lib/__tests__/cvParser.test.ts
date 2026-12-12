import { describe, expect, it } from 'vitest'
import { normalizeCvDate, parseCvImport } from '../cvParser'
import { sortCvEntries } from '../cvPdf'

describe('parseCvImport', () => {
  it('parses tagged blocks with markdown, casing and umlaut variants', () => {
    const text = `
Here is the extracted CV:
\`\`\`text
===lebenslauf===
**VORNAME:** Yıldız
**NACHNAME:** Aylin
STRASSE: Musterstraße 12
PLZ_ORT: 10115 Berlin
TELEFON: +49 170 0000000
E-MAIL: aylin@example.com
GEBURTSDATUM: 03.05.2004
GEBURTSORT: Berlin
STAATSANGEHOERIGKEIT: türkisch
LAND: Deutschland
FUEHRERSCHEIN: B

===bildung===
INSTITUTION: Musterschule Berlin
ABSCHLUSS: Mittlere Reife
VON: 09/2018
BIS: 06/2022
HINWEIS: Note 2,1

===BERUF===
ARBEITGEBER: Muster GmbH
ROLLE: Praktikantin
VON: 07/2023
BIS: heute
PUNKTE:
- Kundengespräche geführt
- Warenbestand geprüft

===Spräche===
SPRACHE: Deutsch
NIVEAU: B2
ZERTIFIKAT: telc Deutsch B2

===kenntnis===
KENNTNIS: Excel
NIVEAU: fortgeschritten

===interessen===
INTERESSEN: Lesen, Schwimmen
===ENDE===
\`\`\`
  `

    const { parsed, warnings } = parseCvImport(text)

    expect(parsed.profile.fullName).toBe('Yıldız Aylin')
    expect(parsed.profile.plzCity).toBe('10115 Berlin')
    expect(parsed.profile.email).toBe('aylin@example.com')
    expect(parsed.personal.birthDate).toBe('05/2004')
    expect(parsed.personal.nationality).toBe('türkisch')
    expect(parsed.personal.country).toBe('Deutschland')
    expect(parsed.drivingLicense).toBe('B')
    expect(parsed.education[0]).toMatchObject({
      institution: 'Musterschule Berlin',
      degree: 'Mittlere Reife',
      startDate: '09/2018',
      endDate: '06/2022',
      note: 'Note 2,1',
    })
    expect(parsed.experience[0].bullets).toEqual([
      'Kundengespräche geführt',
      'Warenbestand geprüft',
    ])
    expect(parsed.experience[0].endDate).toBe('heute')
    expect(parsed.languages[0]).toMatchObject({ name: 'Deutsch', level: 'B2' })
    expect(parsed.skills[0]).toMatchObject({ name: 'Excel', level: 'fortgeschritten' })
    expect(parsed.interests).toBe('Lesen, Schwimmen')
    expect(warnings).toEqual([])
  })

  it('ignores chatter outside the markers and tolerates bold markers', () => {
    const text = `Sure! Here is the result.

===LEBENSLAUF===
**NACHNAME:** Mustermann
**VORNAME:** Max

===BILDUNG===
INSTITUTION: **Berufsschule**
ABSCHLUSS: **Fachabitur**
VON: 2019
BIS: 2022

===ENDE===

Let me know if you need anything else.`

    const { parsed } = parseCvImport(text)

    expect(parsed.profile.fullName).toBe('Max Mustermann')
    expect(parsed.education[0].institution).toBe('Berufsschule')
    expect(parsed.education[0].degree).toBe('Fachabitur')
  })

  it('falls back to a plain personal block when no markers are present', () => {
    const { parsed, warnings } = parseCvImport(`VORNAME: Max
NACHNAME: Mustermann
EMAIL: max@example.com`)

    expect(parsed.profile.fullName).toBe('Max Mustermann')
    expect(parsed.profile.email).toBe('max@example.com')
    expect(warnings).toContain('No CV markers found.')
  })
})

describe('normalizeCvDate', () => {
  it('normalises common date variants to MM/YYYY', () => {
    expect(normalizeCvDate('3.5.2004')).toBe('05/2004')
    expect(normalizeCvDate('05.2020')).toBe('05/2020')
    expect(normalizeCvDate('2020-05')).toBe('05/2020')
    expect(normalizeCvDate('aktuell')).toBe('heute')
    expect(normalizeCvDate('2021')).toBe('2021')
  })
})

describe('sortCvEntries', () => {
  it('sorts reverse-chronologically and treats ongoing entries as newest', () => {
    const entries = [
      { startDate: '09/2018', endDate: '06/2022' },
      { startDate: '07/2023', endDate: 'heute' },
      { startDate: '08/2022', endDate: '06/2023' },
    ]
    expect(sortCvEntries(entries).map((entry) => entry.startDate)).toEqual([
      '07/2023',
      '08/2022',
      '09/2018',
    ])
  })
})
