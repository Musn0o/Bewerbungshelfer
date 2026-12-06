const UMLAUT_MAP: Record<string, string> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  Ä: 'Ae',
  Ö: 'Oe',
  Ü: 'Ue',
  ß: 'ss',
}

/**
 * Turns a user/AI supplied string into a safe file name segment.
 * Keeps letters, numbers, dashes and underscores, converts umlauts,
 * strips path separators and reserved characters, and collapses spaces.
 */
export function sanitizeFilename(name: string, fallback = 'Datei'): string {
  let result = (name ?? '')
    .replace(/[äöüÄÖÜß]/g, (char) => UMLAUT_MAP[char] ?? char)
    // Turkish dotless i does not decompose under NFKD.
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // Reserved characters for Windows/macOS/Linux plus control characters.
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .replace(/_+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+/, '')
    .replace(/[._-]+$/, '')

  if (!result) result = fallback
  if (result.length > 120) result = result.slice(0, 120).replace(/[._-]+$/, '')
  return result || fallback
}

export function ensurePdfExtension(name: string): string {
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`
}

export function buildLetterFilename(lastName: string, firma: string): string {
  const last = sanitizeFilename(lastName, 'Nachname')
  const company = sanitizeFilename(firma, 'Firma')
  return ensurePdfExtension(`Anschreiben_${last}_${company}`)
}

export function buildApplicationFilename(lastName: string, firstName: string): string {
  const last = sanitizeFilename(lastName, 'Nachname')
  const first = sanitizeFilename(firstName, 'Vorname')
  return ensurePdfExtension(`Bewerbung_${last}_${first}`)
}

export function sanitizeFilenameInput(name: string): string {
  const withoutExt = name.replace(/\.pdf$/i, '')
  return ensurePdfExtension(sanitizeFilename(withoutExt, 'Bewerbung'))
}
