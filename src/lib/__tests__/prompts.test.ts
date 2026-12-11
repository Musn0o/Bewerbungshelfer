import { describe, expect, it } from 'vitest'
import { buildMasterPrompt, buildResearchPrompt } from '../prompts'
import { EMPTY_PROFILE } from '../types'

describe('prompts', () => {
  it('includes the desired apprenticeship in the research prompt and asks for that exact position', () => {
    const prompt = buildResearchPrompt(['Pflegeklinik Sonnenschein, Berlin'], 'Pflegefachfrau')
    expect(prompt).toContain('Pflegefachfrau')
    expect(prompt).toContain('gezielt')
    expect(prompt).toContain('Pflegeklinik Sonnenschein')
  })

  it('still produces a useful research prompt without a target job', () => {
    const prompt = buildResearchPrompt(['Autohaus Müller, Hamburg'])
    expect(prompt).toContain('Autohaus Müller')
    expect(prompt).toContain('AUSBILDUNGSBERUF')
    expect(prompt).toContain('===BEWERBUNG===')
  })

  it('labels a research batch and forbids extra companies', () => {
    const prompt = buildResearchPrompt(['Firma A', 'Firma B'], '', { index: 2, total: 3 })
    expect(prompt).toContain('Stapel 2 von 3')
    expect(prompt).toContain('genau 2 Unternehmen')
    expect(prompt).toContain('keine weiteren Unternehmen')
  })

  it('includes the target job in the master prompt when provided', () => {
    const prompt = buildMasterPrompt({ ...EMPTY_PROFILE, targetJob: 'Kauffrau für Büromanagement' })
    expect(prompt).toContain('Kauffrau für Büromanagement')
    expect(prompt).toContain('{{AUSBILDUNGSBERUF}}')
    expect(prompt).toContain('{{PERSOENLICHER_SATZ}}')
  })
})
