import { cleanValue, normalizeKey, stripMarkdown } from './parser'
import {
  type CvEducationEntry,
  type CvExperienceEntry,
  type CvLanguageEntry,
  type CvPersonal,
  type CvSkillEntry,
  type Profile,
  emptyCvEducation,
  emptyCvExperience,
  emptyCvLanguage,
  emptyCvSkill,
  newId,
} from './types'

type Section = 'personal' | 'education' | 'experience' | 'language' | 'skill' | 'interests' | 'end'

const SECTION_ALIASES: Record<string, Section> = {
  LEBENSLAUF: 'personal',
  PERSON: 'personal',
  PERSONAL: 'personal',
  PERSOENLICHE_DATEN: 'personal',
  BILDUNG: 'education',
  AUSBILDUNG: 'education',
  SCHULBILDUNG: 'education',
  STUDIUM: 'education',
  BERUF: 'experience',
  BERUFSERFAHRUNG: 'experience',
  PRAKTIKUM: 'experience',
  EHRENAMT: 'experience',
  ERFAHRUNG: 'experience',
  SPRACHE: 'language',
  SPRACHEN: 'language',
  SPRAECHE: 'language',
  SPRAECHEN: 'language',
  KENNTNIS: 'skill',
  KENNTNISSE: 'skill',
  FERTIGKEIT: 'skill',
  FERTIGKEITEN: 'skill',
  INTERESSE: 'interests',
  INTERESSEN: 'interests',
  HOBBY: 'interests',
  HOBBYS: 'interests',
  INTERESTS: 'interests',
  ENDE: 'end',
}

const PERSONAL_KEYS: Record<string, string> = {
  VORNAME: 'firstName',
  FIRST_NAME: 'firstName',
  NACHNAME: 'lastName',
  LAST_NAME: 'lastName',
  NAME: 'fullName',
  FULL_NAME: 'fullName',
  STRASSE: 'street',
  STREET: 'street',
  ADRESSE: 'street',
  PLZ_ORT: 'plzCity',
  PLZORT: 'plzCity',
  POSTLEITZAHL_ORT: 'plzCity',
  CITY: 'plzCity',
  TELEFON: 'phone',
  PHONE: 'phone',
  EMAIL: 'email',
  E_MAIL: 'email',
  GEBURTSDATUM: 'birthDate',
  BIRTH_DATE: 'birthDate',
  GEBURTSORT: 'birthPlace',
  BIRTH_PLACE: 'birthPlace',
  STAATSANGEHOERIGKEIT: 'nationality',
  NATIONALITY: 'nationality',
  LAND: 'country',
  COUNTRY: 'country',
  FUEHRERSCHEIN: 'drivingLicense',
  DRIVING_LICENSE: 'drivingLicense',
  SONSTIGE_KENNTNISSE: 'otherSkills',
  OTHER_SKILLS: 'otherSkills',
  INTERESSEN: 'interests',
  HOBBIES: 'interests',
}

const EDUCATION_KEYS: Record<string, string> = {
  INSTITUTION: 'institution',
  SCHULE: 'institution',
  SCHOOL: 'institution',
  ABSCHLUSS: 'degree',
  DEGREE: 'degree',
  BILDUNGSGANG: 'degree',
  PROGRAM: 'degree',
  VON: 'startDate',
  START: 'startDate',
  STARTDATUM: 'startDate',
  FROM: 'startDate',
  BIS: 'endDate',
  ENDE: 'endDate',
  ENDDATUM: 'endDate',
  TO: 'endDate',
  HINWEIS: 'note',
  NOTE: 'note',
  BEMERKUNG: 'note',
  DESCRIPTION: 'note',
}

const EXPERIENCE_KEYS: Record<string, string> = {
  ARBEITGEBER: 'employer',
  FIRMA: 'employer',
  UNTERNEHMEN: 'employer',
  EMPLOYER: 'employer',
  COMPANY: 'employer',
  ROLLE: 'role',
  POSITION: 'role',
  TAETIGKEIT: 'role',
  JOB_TITLE: 'role',
  VON: 'startDate',
  START: 'startDate',
  STARTDATUM: 'startDate',
  FROM: 'startDate',
  BIS: 'endDate',
  ENDE: 'endDate',
  ENDDATUM: 'endDate',
  TO: 'endDate',
  PUNKTE: 'bullets',
  AUFGABEN: 'bullets',
  BESCHREIBUNG: 'bullets',
  BULLETS: 'bullets',
  DESCRIPTION: 'bullets',
}

const LANGUAGE_KEYS: Record<string, string> = {
  SPRACHE: 'name',
  LANGUAGE: 'name',
  NAME: 'name',
  NIVEAU: 'level',
  LEVEL: 'level',
  STUFE: 'level',
  ZERTIFIKAT: 'certificate',
  ZERTIFIKAT_NAME: 'certificate',
  CERTIFICATE: 'certificate',
}

const SKILL_KEYS: Record<string, string> = {
  KENNTNIS: 'name',
  FERTIGKEIT: 'name',
  SKILL: 'name',
  NAME: 'name',
  NIVEAU: 'level',
  LEVEL: 'level',
  STUFE: 'level',
}

function markerSection(line: string): Section | null {
  const trimmed = line.trim()
  if (!trimmed) return null
  const marker = trimmed.replace(/^[=\-*\s#]+|[=\-*\s#]+$/g, '')
  if (!marker || /[:：]/.test(marker)) return null
  return SECTION_ALIASES[normalizeKey(marker)] ?? null
}

function canonicalKey(raw: string, aliases: Record<string, string>): string | null {
  return aliases[normalizeKey(raw)] ?? null
}

interface ParsedBlock {
  fields: Record<string, string>
  bullets: string[]
}

function parseBlock(lines: string[], aliases: Record<string, string>): ParsedBlock {
  const fields: Record<string, string> = {}
  const bullets: string[] = []
  let lastKey: string | null = null

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || markerSection(line)) continue

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/)
    if (bulletMatch) {
      const value = cleanValue(bulletMatch[1])
      if (value) {
        if (lastKey === 'bullets') bullets.push(value)
        else fields.bullets = fields.bullets ? `${fields.bullets}\n${value}` : value
      }
      continue
    }

    const match = line.match(/^([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9 _./-]{0,45}?)\s*[:：]\s*(.*)$/)
    if (match) {
      const key = canonicalKey(match[1], aliases)
      if (!key) {
        lastKey = null
        continue
      }
      const value = cleanValue(match[2])
      if (key === 'bullets') {
        lastKey = 'bullets'
        if (value) bullets.push(...splitBullets(value))
      } else {
        fields[key] = value
        lastKey = key
      }
      continue
    }

    if (lastKey === 'bullets') {
      const value = cleanValue(line)
      if (value) bullets.push(value)
    }
  }

  return { fields, bullets }
}

function splitBullets(value: string): string[] {
  return value
    .split(/\r?\n|;\s*/)
    .map((part) => part.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean)
}

export function normalizeCvDate(value: string): string {
  const clean = value.trim()
  if (!clean) return ''
  if (/^(heute|aktuell|gegenwart|jetzt|present|current|ongoing)$/i.test(clean)) return 'heute'

  const german = clean.match(/^(\d{1,2})[.\-/](\d{4})$/)
  if (german) return `${german[1].padStart(2, '0')}/${german[2]}`

  const isoMonth = clean.match(/^(\d{4})[.\-/](\d{1,2})$/)
  if (isoMonth) return `${isoMonth[2].padStart(2, '0')}/${isoMonth[1]}`

  const fullDate = clean.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/)
  if (fullDate) return `${fullDate[2].padStart(2, '0')}/${fullDate[3]}`

  return clean
}

function toEducation(block: ParsedBlock): CvEducationEntry | null {
  const fields = block.fields
  const entry = emptyCvEducation(newId())
  entry.institution = fields.institution ?? ''
  entry.degree = fields.degree ?? ''
  entry.startDate = normalizeCvDate(fields.startDate ?? '')
  entry.endDate = normalizeCvDate(fields.endDate ?? '')
  entry.note = fields.note ?? ''
  return entry.institution || entry.degree || entry.startDate || entry.endDate || entry.note
    ? entry
    : null
}

function toExperience(block: ParsedBlock): CvExperienceEntry | null {
  const fields = block.fields
  const entry = emptyCvExperience(newId())
  entry.employer = fields.employer ?? ''
  entry.role = fields.role ?? ''
  entry.startDate = normalizeCvDate(fields.startDate ?? '')
  entry.endDate = normalizeCvDate(fields.endDate ?? '')
  const bullets = [...splitBullets(fields.bullets ?? ''), ...block.bullets].filter(Boolean)
  entry.bullets = bullets.length > 0 ? bullets : ['']
  return entry.employer || entry.role || entry.startDate || entry.endDate || bullets.length > 0
    ? entry
    : null
}

function toLanguage(block: ParsedBlock): CvLanguageEntry | null {
  const fields = block.fields
  const entry = emptyCvLanguage(newId())
  entry.name = fields.name ?? ''
  entry.level = fields.level ?? ''
  entry.certificate = fields.certificate ?? ''
  return entry.name || entry.level || entry.certificate ? entry : null
}

function toSkill(block: ParsedBlock): CvSkillEntry | null {
  const fields = block.fields
  const entry = emptyCvSkill(newId())
  entry.name = fields.name ?? ''
  entry.level = fields.level ?? ''
  return entry.name || entry.level ? entry : null
}

export interface CvImport {
  profile: Partial<Pick<Profile, 'fullName' | 'street' | 'plzCity' | 'phone' | 'email'>>
  personal: CvPersonal
  education: CvEducationEntry[]
  experience: CvExperienceEntry[]
  languages: CvLanguageEntry[]
  skills: CvSkillEntry[]
  drivingLicense: string
  otherSkills: string
  interests: string
}

export interface CvParseResult {
  parsed: CvImport
  warnings: string[]
}

export function parseCvImport(text: string): CvParseResult {
  const warnings: string[] = []
  const lines = stripMarkdown(text).split(/\r?\n/)
  const blocks: Array<{ section: Section; lines: string[] }> = []
  let current: { section: Section; lines: string[] } | null = null
  let sawMarker = false

  for (const line of lines) {
    const section = markerSection(line)
    if (section) {
      if (current && current.lines.some((entry) => entry.trim())) blocks.push(current)
      current = section === 'end' ? null : { section, lines: [] }
      sawMarker = true
      if (section === 'end') break
      continue
    }
    if (current) current.lines.push(line)
  }
  if (current && current.lines.some((entry) => entry.trim())) blocks.push(current)

  if (!sawMarker) {
    warnings.push('No CV markers found.')
    blocks.push({ section: 'personal', lines })
  }

  const result: CvImport = {
    profile: {},
    personal: { birthDate: '', birthPlace: '', nationality: '', country: '', photoDataUrl: '' },
    education: [],
    experience: [],
    languages: [],
    skills: [],
    drivingLicense: '',
    otherSkills: '',
    interests: '',
  }

  for (const block of blocks) {
    if (block.section === 'personal') {
      const fields = parseBlock(block.lines, PERSONAL_KEYS).fields
      const firstName = fields.firstName ?? ''
      const lastName = fields.lastName ?? ''
      if (fields.fullName) result.profile.fullName = fields.fullName
      else if (firstName || lastName) result.profile.fullName = [firstName, lastName].filter(Boolean).join(' ')
      if (fields.street) result.profile.street = fields.street
      if (fields.plzCity) result.profile.plzCity = fields.plzCity
      if (fields.phone) result.profile.phone = fields.phone
      if (fields.email) result.profile.email = fields.email
      result.personal.birthDate = normalizeCvDate(fields.birthDate ?? '')
      result.personal.birthPlace = fields.birthPlace ?? ''
      result.personal.nationality = fields.nationality ?? ''
      result.personal.country = fields.country ?? ''
      result.drivingLicense = fields.drivingLicense ?? result.drivingLicense
      result.otherSkills = fields.otherSkills ?? result.otherSkills
      result.interests = fields.interests ?? result.interests
    } else if (block.section === 'education') {
      const entry = toEducation(parseBlock(block.lines, EDUCATION_KEYS))
      if (entry) result.education.push(entry)
    } else if (block.section === 'experience') {
      const entry = toExperience(parseBlock(block.lines, EXPERIENCE_KEYS))
      if (entry) result.experience.push(entry)
    } else if (block.section === 'language') {
      const entry = toLanguage(parseBlock(block.lines, LANGUAGE_KEYS))
      if (entry) result.languages.push(entry)
    } else if (block.section === 'skill') {
      const entry = toSkill(parseBlock(block.lines, SKILL_KEYS))
      if (entry) result.skills.push(entry)
    } else if (block.section === 'interests') {
      const fields = parseBlock(block.lines, PERSONAL_KEYS).fields
      const text = fields.interests ?? block.lines.map((line) => line.trim()).filter(Boolean).join(', ')
      if (text) result.interests = text
    }
  }

  if (result.education.length === 0) warnings.push('No education entries found.')
  if (result.experience.length === 0) warnings.push('No experience entries found.')

  return { parsed: result, warnings }
}
