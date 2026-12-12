import { describe, expect, it } from 'vitest'
import { buildCvExtractPrompt, buildCvPolishPrompt } from '../cvPrompts'
import { EMPTY_PROFILE, emptyCv, emptyCvExperience } from '../types'

describe('CV prompts', () => {
  it('asks for strictly tagged output and forbids invented facts', () => {
    const prompt = buildCvExtractPrompt()
    expect(prompt).toContain('===LEBENSLAUF===')
    expect(prompt).toContain('===BILDUNG===')
    expect(prompt).toContain('===BERUF===')
    expect(prompt).toContain('Erfinde NIEMALS')
    expect(prompt).toContain('MM/JJJJ')
    expect(prompt).toContain('UNBEKANNT')
    expect(prompt).toContain('Ägyptisch')
    expect(prompt).toContain('LAND:')
  })

  it('includes current experience in the polish prompt and preserves facts', () => {
    const cv = {
      ...emptyCv(),
      experience: [
        {
          ...emptyCvExperience(),
          employer: 'Muster GmbH',
          role: 'Praktikantin',
          startDate: '07/2023',
          endDate: 'heute',
          bullets: ['Kundengespräche geführt', 'Warenbestand geprüft'],
        },
      ],
    }
    const prompt = buildCvPolishPrompt(cv, { ...EMPTY_PROFILE, fullName: 'Aylin Yıldız' })
    expect(prompt).toContain('Muster GmbH')
    expect(prompt).toContain('Kundengespräche geführt')
    expect(prompt).toContain('Behalte ALLE Fakten unverändert')
    expect(prompt).toContain('===BERUF===')
  })
})
