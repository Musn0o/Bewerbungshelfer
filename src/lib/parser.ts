import { Availability, CompanyData, newId } from './types'

export interface ParseResult {
  companies: CompanyData[]
  warnings: string[]
  usedFallback: boolean
}

const KEY_ALIASES: Record<string, string> = {
  FIRMA: 'FIRMA',
  FIRMENNAME: 'FIRMA',
  UNTERNEHMEN: 'FIRMA',
  COMPANY: 'FIRMA',
  EMPLOYER: 'FIRMA',
  STRASSE: 'STRASSE',
  STRASSE_NR: 'STRASSE',
  STREET: 'STRASSE',
  ADDRESS: 'STRASSE',
  PLZ_ORT: 'PLZ_ORT',
  PLZORT: 'PLZ_ORT',
  PLZ: 'PLZ_ORT',
  ORT: 'PLZ_ORT',
  CITY: 'PLZ_ORT',
  ANSPRECHPARTNER: 'ANSPRECHPARTNER',
  ANSPRECHPARTNERIN: 'ANSPRECHPARTNER',
  KONTAKT: 'ANSPRECHPARTNER',
  KONTAKTPERSON: 'ANSPRECHPARTNER',
  CONTACT: 'ANSPRECHPARTNER',
  CONTACT_PERSON: 'ANSPRECHPARTNER',
  ANREDE: 'ANREDE',
  SALUTATION: 'ANREDE',
  GREETING: 'ANREDE',
  AUSBILDUNGSBERUF: 'AUSBILDUNGSBERUF',
  BERUF: 'AUSBILDUNGSBERUF',
  AUSBILDUNG: 'AUSBILDUNGSBERUF',
  APPRENTICESHIP: 'AUSBILDUNGSBERUF',
  ROLE: 'AUSBILDUNGSBERUF',
  PROFESSION: 'AUSBILDUNGSBERUF',
  BEGINN: 'BEGINN',
  AUSBILDUNGSBEGINN: 'BEGINN',
  START: 'BEGINN',
  START_DATE: 'BEGINN',
  BEWERBUNGSFRIST: 'BEWERBUNGSFRIST',
  FRIST: 'BEWERBUNGSFRIST',
  DEADLINE: 'BEWERBUNGSFRIST',
  APPLICATION_DEADLINE: 'BEWERBUNGSFRIST',
  AUSBILDUNG_VERFUEGBAR: 'AUSBILDUNG_VERFUEGBAR',
  AUSBILDUNG_VERFUGBAR: 'AUSBILDUNG_VERFUEGBAR',
  VERFUEGBAR: 'AUSBILDUNG_VERFUEGBAR',
  VERFUGBAR: 'AUSBILDUNG_VERFUEGBAR',
  AVAILABLE: 'AUSBILDUNG_VERFUEGBAR',
  AVAILABILITY: 'AUSBILDUNG_VERFUEGBAR',
  PERSOENLICHER_SATZ: 'PERSOENLICHER_SATZ',
  PERSOENLICHERSATZ: 'PERSOENLICHER_SATZ',
  PERSOENLICHER_SATZ_GRUND: 'PERSOENLICHER_SATZ',
  PERSONAL_SENTENCE: 'PERSOENLICHER_SATZ',
  WHY: 'PERSOENLICHER_SATZ',
  QUELLE: 'QUELLE',
  QUELLEN: 'QUELLE',
  SOURCE: 'QUELLE',
  SOURCE_URL: 'QUELLE',
  URL: 'QUELLE',
  LINK: 'QUELLE',
}

const GENERIC_SALUTATION = 'Sehr geehrte Damen und Herren'

/** Removes code fences, bold markers and inline backticks without touching key underscores. */
export function stripMarkdown(text: string): string {
  return (text ?? '')
    .replace(/```[a-zA-Z0-9_-]*[ \t]*\r?\n?/g, '')
    .replace(/```/g, '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
}

export function normalizeKey(raw: string): string {
  return (raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/Ä/g, 'AE')
    .replace(/Ö/g, 'OE')
    .replace(/Ü/g, 'UE')
    .replace(/ß/g, 'SS')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function canonicalKey(raw: string): string | null {
  const normalized = normalizeKey(raw)
  if (!normalized) return null
  return KEY_ALIASES[normalized] ?? null
}

function isUnknownValue(value: string): boolean {
  const clean = value.trim().toLowerCase().replace(/[.!]+$/, '')
  return (
    clean === '' ||
    clean === '-' ||
    clean === '–' ||
    clean === '—' ||
    clean === 'unbekannt' ||
    clean === 'unknown' ||
    clean === 'n/a' ||
    clean === 'n.a.' ||
    clean === 'na' ||
    clean === 'keine angabe' ||
    clean === 'not known' ||
    clean === 'tbd' ||
    clean === '?'
  )
}

export function cleanValue(raw: string): string {
  let value = (raw ?? '').trim()
  // Markdown links -> keep the URL.
  value = value.replace(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/gi, '$1')
  // Angle bracket URLs.
  value = value.replace(/^<(.+)>$/, '$1')
  // Surrounding quotes / emphasis leftovers.
  value = value
    .replace(/^[„“”"'‚‘’]+/, '')
    .replace(/[„“”"'‚‘’]+$/, '')
    .replace(/^\*+|\*+$/g, '')
    .replace(/^_+|_+$/g, '')
    .trim()
  if (isUnknownValue(value)) return ''
  return value.replace(/\s+/g, ' ')
}

export function normalizeAvailability(raw: string): Availability {
  const value = (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  if (!value) return 'UNKLAR'
  if (/^(unbekannt|unknown|unklar|n\/a|n\.a\.|na|unsure|maybe|vielleicht|tbd|\?+)$/.test(value)) {
    return 'UNKLAR'
  }
  if (/^(ja|yes|true)\b/.test(value)) return 'JA'
  if (/^(nein|no|false)\b/.test(value)) return 'NEIN'
  if (/^(verfügbar|verfuegbar|available)\b/.test(value)) return 'JA'
  if (/^(nicht verfügbar|nicht verfuegbar|not available|unavailable)\b/.test(value)) return 'NEIN'
  if (/\b(ja|yes)\b/.test(value) && !/\b(nein|no)\b/.test(value)) return 'JA'
  if (/\b(nein|no)\b/.test(value) && !/\b(ja|yes)\b/.test(value)) return 'NEIN'
  return 'UNKLAR'
}

function isStartMarker(line: string): boolean {
  return /===+\s*BEWERBUNG\s*===+/i.test(line) || /^[=\-*\s]*BEWERBUNG[=\-*\s]*$/i.test(line)
}

function isEndMarker(line: string): boolean {
  return /===+\s*ENDE\s*===+/i.test(line) || /^[=\-*\s]*ENDE[=\-*\s]*$/i.test(line)
}

function splitBlocks(text: string): { blocks: string[]; usedFallback: boolean } {
  const lines = stripMarkdown(text).split(/\r?\n/)
  const blocks: string[] = []
  let current: string[] | null = null

  const flush = () => {
    if (current && current.some((line) => line.trim() !== '')) {
      blocks.push(current.join('\n'))
    }
    current = null
  }

  for (const line of lines) {
    if (isStartMarker(line)) {
      flush()
      current = []
    } else if (isEndMarker(line)) {
      flush()
    } else if (current) {
      current.push(line)
    }
  }
  flush()

  if (blocks.length > 0) return { blocks, usedFallback: false }

  // No markers: be forgiving. Split on "FIRMA:" lines if there are several.
  const firmaStarts = [...text.matchAll(/^\s*(?:\*\*)?FIRMA\s*[:：]/gim)]
  if (firmaStarts.length > 1) {
    const fallbackBlocks: string[] = []
    for (let i = 0; i < firmaStarts.length; i += 1) {
      const start = firmaStarts[i].index ?? 0
      const end = i + 1 < firmaStarts.length ? firmaStarts[i + 1].index ?? text.length : text.length
      fallbackBlocks.push(text.slice(start, end))
    }
    return { blocks: fallbackBlocks, usedFallback: true }
  }

  return { blocks: text.trim() ? [text] : [], usedFallback: true }
}

interface KeyValueLine {
  key: string
  value: string
}

function parseBlock(block: string): Partial<Record<string, string>> {
  const fields: Partial<Record<string, string>> = {}
  const lines = block.split(/\r?\n/)
  const keyRegex =
    /^\s*(?:[-*•]\s*)?([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9 _]{0,45}?)\s*[:：]\s*(.*)$/
  let lastKey: string | null = null

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\s*[-*•]\s+/, '').trimEnd()
    if (!line.trim()) {
      lastKey = null
      continue
    }
    const trimmed = line.trim()
    if (/^(===|___|---)/.test(trimmed)) continue

    // A bare URL on the next line belongs to an empty QUELLE field. It must be
    // handled before the key:value regex, because "https:" looks like a key.
    if (lastKey === 'QUELLE' && /^<?https?:\/\//i.test(trimmed)) {
      const continuation = cleanValue(trimmed)
      const existing = fields.QUELLE ?? ''
      fields.QUELLE = existing ? `${existing} ${continuation}`.trim() : continuation
      continue
    }

    const match = line.match(keyRegex)
    if (match) {
      const directKey = canonicalKey(match[1])
      if (directKey) {
        fields[directKey] = cleanValue(match[2])
        lastKey = directKey
        continue
      }
      // An unknown "Key: value" line - ignore it rather than treating it as a
      // continuation of the previous field.
      lastKey = null
      continue
    }

    if (lastKey) {
      const continuation = cleanValue(line)
      if (continuation) {
        const existing = fields[lastKey] ?? ''
        // Continue an existing value, or fill an empty QUELLE field.
        if (existing || lastKey === 'QUELLE') {
          fields[lastKey] = existing ? `${existing} ${continuation}`.trim() : continuation
        }
      }
    }
  }

  return fields
}

function fieldsToCompany(fields: Partial<Record<string, string>>): CompanyData {
  const ansprechpartner = fields.ANSPRECHPARTNER ?? ''
  const anrede = fields.ANREDE ?? ''
  const company: CompanyData = {
    id: newId(),
    firma: fields.FIRMA ?? '',
    strasse: fields.STRASSE ?? '',
    plzOrt: fields.PLZ_ORT ?? '',
    ansprechpartner,
    anrede: anrede || GENERIC_SALUTATION,
    ausbildungsberuf: fields.AUSBILDUNGSBERUF ?? '',
    beginn: fields.BEGINN ?? '',
    bewerbungsfrist: fields.BEWERBUNGSFRIST ?? '',
    ausbildungVerfuegbar: fields.AUSBILDUNG_VERFUEGBAR
      ? normalizeAvailability(fields.AUSBILDUNG_VERFUEGBAR)
      : 'UNKLAR',
    persoenlicherSatz: fields.PERSOENLICHER_SATZ ?? '',
    quelle: fields.QUELLE ?? '',
  }
  return company
}

export function parseCompanies(text: string): ParseResult {
  const warnings: string[] = []
  const { blocks, usedFallback } = splitBlocks(text ?? '')
  const companies: CompanyData[] = []

  for (const block of blocks) {
    const fields = parseBlock(block)
    const hasAnyValue = Object.values(fields).some((value) => (value ?? '').trim() !== '')
    if (!hasAnyValue) continue
    if (!fields.FIRMA) continue
    companies.push(fieldsToCompany(fields))
  }

  if (companies.length === 0 && (text ?? '').trim() !== '') {
    warnings.push('No complete company block found (a FIRMA is required).')
  }
  if (usedFallback && companies.length > 0) {
    warnings.push('No ===BEWERBUNG=== markers found; parsed the text directly.')
  }

  return { companies, warnings, usedFallback }
}
