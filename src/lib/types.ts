export type Availability = '' | 'JA' | 'NEIN' | 'UNKLAR'

export interface Profile {
  fullName: string
  street: string
  plzCity: string
  phone: string
  email: string
  ort: string
  targetJob: string
}

export interface CompanyData {
  id: string
  firma: string
  strasse: string
  plzOrt: string
  ansprechpartner: string
  anrede: string
  ausbildungsberuf: string
  beginn: string
  bewerbungsfrist: string
  ausbildungVerfuegbar: Availability
  persoenlicherSatz: string
  quelle: string
}

export type ApplicationStatus =
  | 'Geplant'
  | 'Gesendet'
  | 'Antwort'
  | 'Einladung'
  | 'Absage'
  | 'Zusage'

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'Geplant',
  'Gesendet',
  'Antwort',
  'Einladung',
  'Absage',
  'Zusage',
]

export interface TrackerEntry {
  id: string
  firma: string
  beruf: string
  datum: string
  status: ApplicationStatus
  link: string
  notes: string
  createdAt: string
}

export type SenderAlign = 'left' | 'right'

export interface LetterSettings {
  anlagen: string
  signatureDataUrl: string
  senderAlign: SenderAlign
}

export interface AppData {
  profile: Profile
  masterLetter: string
  companies: CompanyData[]
  tracker: TrackerEntry[]
  letter: LetterSettings
}

export const EMPTY_PROFILE: Profile = {
  fullName: '',
  street: '',
  plzCity: '',
  phone: '',
  email: '',
  ort: '',
  targetJob: '',
}

export function emptyCompany(id: string = newId()): CompanyData {
  return {
    id,
    firma: '',
    strasse: '',
    plzOrt: '',
    ansprechpartner: '',
    anrede: '',
    ausbildungsberuf: '',
    beginn: '',
    bewerbungsfrist: '',
    ausbildungVerfuegbar: '',
    persoenlicherSatz: '',
    quelle: '',
  }
}

export function emptyData(): AppData {
  return {
    profile: { ...EMPTY_PROFILE },
    masterLetter: '',
    companies: [],
    tracker: [],
    letter: {
      anlagen: 'Lebenslauf, Zeugnisse',
      signatureDataUrl: '',
      senderAlign: 'left',
    },
  }
}

export function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID()
    }
  } catch {
    /* ignore */
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function getLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : ''
}

export function getFirstName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return parts.length > 1 ? parts[0] : ''
}

/**
 * Accepts both "10115 Berlin" and "Berlin 10115" and returns
 * postcode/city in the German convention (postcode first).
 */
export function splitPostcodeCity(value: string): { postcode: string; city: string } {
  const clean = (value ?? '').trim()
  const postcodeFirst = clean.match(/^(\d{4,5})\s+(.+)$/)
  if (postcodeFirst) {
    return { postcode: postcodeFirst[1], city: postcodeFirst[2].trim() }
  }
  const cityFirst = clean.match(/^(.+?)\s+(\d{4,5})$/)
  if (cityFirst) {
    return { postcode: cityFirst[2], city: cityFirst[1].trim() }
  }
  return { postcode: '', city: clean }
}

export function formatPostcodeCity(value: string): string {
  const { postcode, city } = splitPostcodeCity(value)
  if (postcode && city) return `${postcode} ${city}`
  return (value ?? '').trim()
}

export function cityFromPlzCity(plzCity: string): string {
  return splitPostcodeCity(plzCity).city
}
