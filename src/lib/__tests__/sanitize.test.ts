import { describe, expect, it } from 'vitest'
import {
  buildApplicationFilename,
  buildLetterFilename,
  ensurePdfExtension,
  sanitizeFilename,
  sanitizeFilenameInput,
} from '../sanitize'

describe('sanitizeFilename', () => {
  it('converts German umlauts and strips reserved characters', () => {
    expect(sanitizeFilename('Anschreiben Müller & Söhne / Berlin')).toBe(
      'Anschreiben_Mueller_Soehne_Berlin',
    )
    expect(sanitizeFilename('Straße: 12?')).toBe('Strasse_12')
  })

  it('removes path traversal and control characters', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('etc_passwd')
    expect(sanitizeFilename('a\u0000b\u001fc')).toBe('a_b_c')
  })

  it('uses the fallback for empty/invalid names', () => {
    expect(sanitizeFilename('', 'Firma')).toBe('Firma')
    expect(sanitizeFilename('日本語', 'Firma')).toBe('Firma')
    expect(sanitizeFilename('...', 'Firma')).toBe('Firma')
  })

  it('collapses repeated separators and trims edges', () => {
    expect(sanitizeFilename('  __Name___x__  ')).toBe('Name_x')
  })

  it('limits length to 120 characters', () => {
    const result = sanitizeFilename('a'.repeat(400))
    expect(result.length).toBeLessThanOrEqual(120)
  })
})

describe('filename builders', () => {
  it('builds a letter filename with sanitised last name and company', () => {
    expect(buildLetterFilename('Müller', 'Autohaus Müller & Co.')).toBe(
      'Anschreiben_Mueller_Autohaus_Mueller_Co.pdf',
    )
  })

  it('builds an application filename', () => {
    expect(buildApplicationFilename('Yıldız', 'Aylin')).toBe('Bewerbung_Yildiz_Aylin.pdf')
  })

  it('adds exactly one pdf extension', () => {
    expect(ensurePdfExtension('foo')).toBe('foo.pdf')
    expect(ensurePdfExtension('foo.pdf')).toBe('foo.pdf')
    expect(ensurePdfExtension('foo.PDF')).toBe('foo.PDF')
  })

  it('sanitises user supplied file input and keeps a pdf extension', () => {
    expect(sanitizeFilenameInput('Meine Bewerbung.PDF')).toBe('Meine_Bewerbung.pdf')
    expect(sanitizeFilenameInput('Bewerbung Müller')).toBe('Bewerbung_Mueller.pdf')
  })
})
