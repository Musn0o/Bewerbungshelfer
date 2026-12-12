/// <reference types="node" />
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { generateCvPdf } from '../cvPdf'
import {
  emptyCv,
  emptyCvEducation,
  emptyCvExperience,
  emptyCvLanguage,
  emptyCvSkill,
  type CvData,
  type CvTemplate,
  type Profile,
} from '../types'

const fonts = {
  regular: new Uint8Array(
    readFileSync(path.resolve('src/assets/fonts/LiberationSans-Regular.ttf')),
  ),
  bold: new Uint8Array(
    readFileSync(path.resolve('src/assets/fonts/LiberationSans-Bold.ttf')),
  ),
}

const profile: Profile = {
  fullName: 'Yıldız Aylin',
  street: 'Musterstraße 12',
  plzCity: '10115 Berlin',
  phone: '+49 170 0000000',
  email: 'aylin@example.com',
  ort: 'Berlin',
  targetJob: 'Fachinformatikerin für Anwendungsentwicklung',
}

const templates: CvTemplate[] = ['classic', 'modern', 'executive']

function shortCv(template: CvTemplate): CvData {
  return {
    ...emptyCv(),
    template,
    personal: {
      birthDate: '05.12.1995',
      birthPlace: 'Beheira',
      nationality: 'Ägyptisch',
      country: 'Deutschland',
      photoDataUrl: '',
    },
    education: [
      {
        ...emptyCvEducation('edu-short'),
        institution: 'Musterschule Berlin',
        degree: 'Mittlere Reife',
        startDate: '09/2018',
        endDate: '06/2022',
      },
    ],
  }
}

function typicalCv(template: CvTemplate): CvData {
  return {
    ...emptyCv(),
    template,
    personal: {
      birthDate: '05.12.1995',
      birthPlace: 'Beheira',
      nationality: 'Ägyptisch',
      country: 'Deutschland',
      photoDataUrl: '',
    },
    education: [
      {
        ...emptyCvEducation('edu-1'),
        institution: 'Musterschule Berlin',
        degree: 'Mittlere Reife',
        startDate: '09/2018',
        endDate: '06/2022',
        note: 'Note 2,1',
      },
      {
        ...emptyCvEducation('edu-2'),
        institution: 'Berufsschule Berlin',
        degree: 'Fachoberschulreife',
        startDate: '08/2022',
        endDate: '06/2024',
        note: 'Note 2,3',
      },
    ],
    experience: [
      {
        ...emptyCvExperience('exp-1'),
        employer: 'Muster GmbH',
        role: 'Praktikantin IT-Support',
        startDate: '07/2023',
        endDate: 'heute',
        bullets: [
          'Kundengespräche geführt',
          'Warenbestand geprüft',
          'Team bei Projekten unterstützt',
        ],
      },
      {
        ...emptyCvExperience('exp-2'),
        employer: 'Beispiel AG',
        role: 'Aushilfe',
        startDate: '06/2022',
        endDate: '08/2022',
        bullets: ['Kunden beraten', 'Kasse betreut'],
      },
      {
        ...emptyCvExperience('exp-3'),
        employer: 'Test e.V.',
        role: 'Ehrenamtliche Trainerin',
        startDate: '01/2021',
        endDate: '12/2021',
        bullets: ['Training geplant', 'Jugendliche betreut'],
      },
      {
        ...emptyCvExperience('exp-4'),
        employer: 'Demo KG',
        role: 'Praktikum',
        startDate: '03/2020',
        endDate: '04/2020',
        bullets: ['Einblicke in die Logistik', 'Inventur unterstützt'],
      },
    ],
    languages: [
      { ...emptyCvLanguage('lang-1'), name: 'Deutsch', level: 'B2', certificate: 'telc Deutsch B2' },
      { ...emptyCvLanguage('lang-2'), name: 'Englisch', level: 'B1', certificate: '' },
    ],
    skills: [
      { ...emptyCvSkill('skill-1'), name: 'Excel', level: 'fortgeschritten' },
      { ...emptyCvSkill('skill-2'), name: 'HTML/CSS', level: 'Grundkenntnisse' },
    ],
    drivingLicense: 'B',
    otherSkills: 'Erste Hilfe, Kommunikation',
    interests: 'Lesen, Schwimmen, Open-Source-Projekte',
  }
}

function nearOnePageCv(template: CvTemplate): CvData {
  const cv = typicalCv(template)
  return {
    ...cv,
    experience: [
      ...cv.experience,
      {
        ...emptyCvExperience('exp-near-1'),
        employer: 'Zusatz GmbH',
        role: 'Praktikum',
        startDate: '01/2020',
        endDate: '02/2020',
        bullets: ['Aufgabe eins erledigt', 'Aufgabe zwei erledigt'],
      },
      {
        ...emptyCvExperience('exp-near-2'),
        employer: 'Extra AG',
        role: 'Aushilfe',
        startDate: '02/2019',
        endDate: '03/2019',
        bullets: ['Aufgabe drei erledigt', 'Aufgabe vier erledigt'],
      },
    ],
  }
}

function longCv(template: CvTemplate): CvData {
  const cv = typicalCv(template)
  return {
    ...cv,
    education: [
      ...cv.education,
      {
        ...emptyCvEducation('edu-3'),
        institution: 'Abendschule Berlin',
        degree: 'Erweiterte Berufsbildungsreife',
        startDate: '08/2015',
        endDate: '06/2018',
        note: 'Note 2,4',
      },
    ],
    experience: [
      ...cv.experience,
      {
        ...emptyCvExperience('exp-5'),
        employer: 'Logistik Beispiel GmbH',
        role: 'Lagerhelferin',
        startDate: '06/2019',
        endDate: '12/2019',
        bullets: [
          'Wareneingang geprüft und dokumentiert',
          'Lieferungen für die Kommissionierung vorbereitet',
          'Bestandsabweichungen an die Teamleitung gemeldet',
        ],
      },
      {
        ...emptyCvExperience('exp-6'),
        employer: 'Büroservice Muster',
        role: 'Aushilfe Büroorganisation',
        startDate: '01/2019',
        endDate: '05/2019',
        bullets: [
          'Termine und Besprechungsräume koordiniert',
          'Unterlagen digitalisiert und abgelegt',
          'Telefonische Anfragen bearbeitet',
        ],
      },
      {
        ...emptyCvExperience('exp-7'),
        employer: 'Nachbarschaftshilfe e.V.',
        role: 'Ehrenamtliche Helferin',
        startDate: '09/2018',
        endDate: '12/2018',
        bullets: [
          'Veranstaltungen für Familien vorbereitet',
          'Spenden sortiert und verteilt',
          'Team bei der Öffentlichkeitsarbeit unterstützt',
        ],
      },
      {
        ...emptyCvExperience('exp-8'),
        employer: 'Schülerfirma Muster',
        role: 'Mitarbeiterin',
        startDate: '02/2017',
        endDate: '07/2017',
        bullets: [
          'Produkte für den Schulverkauf vorbereitet',
          'Kasse geführt und Einnahmen dokumentiert',
          'Kundengespräche auf Deutsch geführt',
        ],
      },
    ],
  }
}

async function pageCountFor(cv: CvData) {
  return generateCvPdf({ profile, cv, date: new Date(2026, 11, 12), fonts })
}

describe('CV PDF layouts', () => {
  for (const template of templates) {
    it(`${template}: short CV fits on one page`, async () => {
      const result = await pageCountFor(shortCv(template))
      expect(result.pageCount).toBe(1)
    })

    it(`${template}: typical CV fits on one page`, async () => {
      const result = await pageCountFor(typicalCv(template))
      expect(result.pageCount).toBe(1)
    })

    it(`${template}: long CV is at most two pages`, async () => {
      const result = await pageCountFor(longCv(template))
      expect(result.pageCount).toBeLessThanOrEqual(2)
    })

    it(`${template}: entries are never split and headings keep their first content`, async () => {
      const result = await pageCountFor(longCv(template))
      expect(result.diagnostics.entries.length).toBeGreaterThan(0)
      expect(result.diagnostics.sections.length).toBeGreaterThan(0)
      for (const entry of result.diagnostics.entries) {
        expect(entry.endPage).toBe(entry.startPage)
      }
      for (const section of result.diagnostics.sections) {
        expect(section.contentPage).toBe(section.headingPage)
      }
    })
  }

  it('can be forced into compact mode', async () => {
    const cv = { ...typicalCv('classic'), compact: true }
    const result = await pageCountFor(cv)
    expect(result.compactApplied).toBe(true)
    expect(result.pageCount).toBe(1)
  })

  it('applies compact mode automatically when it saves a page', async () => {
    const result = await pageCountFor(nearOnePageCv('classic'))
    expect(result.autoCompact).toBe(true)
    expect(result.compactApplied).toBe(true)
    expect(result.pageCount).toBe(1)
  })

  it('supports the optional separate personal-data section', async () => {
    const result = await pageCountFor({
      ...typicalCv('classic'),
      showPersonalSection: true,
    })
    expect(result.pageCount).toBe(1)
    expect(result.diagnostics.sections.some((section) => section.title === 'Persönliche Daten')).toBe(true)
  })
})
