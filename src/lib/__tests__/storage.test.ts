import { describe, expect, it } from 'vitest'
import { sanitizeLoadedData } from '../storage'
import { STORAGE_SCHEMA_VERSION } from '../types'

describe('storage migration', () => {
  it('keeps old v1 data working and adds CV defaults', () => {
    const old = {
      profile: {
        fullName: 'Max Mustermann',
        street: 'Musterstraße 12',
        plzCity: '10115 Berlin',
        phone: '+49 170 0000000',
        email: 'max@example.com',
        ort: 'Berlin',
        targetJob: 'Fachinformatiker',
      },
      masterLetter: 'Sehr geehrte Damen und Herren,',
      companies: [],
      tracker: [],
      letter: { anlagen: 'Lebenslauf, Zeugnisse', signatureDataUrl: '', senderAlign: 'left' },
    }

    const loaded = sanitizeLoadedData(old)

    expect(loaded.schemaVersion).toBe(STORAGE_SCHEMA_VERSION)
    expect(loaded.profile.fullName).toBe('Max Mustermann')
    expect(loaded.cv.template).toBe('classic')
    expect(loaded.cv.compact).toBe(false)
    expect(loaded.cv.showPersonalSection).toBe(false)
    expect(loaded.cv.personal.country).toBe('')
    expect(loaded.cv.education).toEqual([])
    expect(loaded.cv.personal.photoDataUrl).toBe('')
    expect(loaded.cv.closingDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('sanitises CV entries and accepts bullet strings from imported backups', () => {
    const loaded = sanitizeLoadedData({
      cv: {
        template: 'modern',
        personal: { birthDate: '03.05.2004' },
        education: [{ institution: 'Musterschule', degree: 'Mittlere Reife' }, {}],
        experience: [
          {
            employer: 'Muster GmbH',
            role: 'Praktikum',
            bullets: '- Kundengespräche\n- Warenbestand',
          },
        ],
        languages: [{ name: 'Deutsch', level: 'B2', certificate: 'telc' }],
        skills: [{ name: 'Excel', level: 'fortgeschritten' }],
        interests: 'Lesen',
      },
    })

    expect(loaded.cv.template).toBe('modern')
    expect(loaded.cv.education).toHaveLength(1)
    expect(loaded.cv.experience[0].bullets).toEqual([
      'Kundengespräche',
      'Warenbestand',
    ])
    expect(loaded.cv.languages[0].certificate).toBe('telc')
    expect(loaded.cv.skills[0].name).toBe('Excel')
  })
})
