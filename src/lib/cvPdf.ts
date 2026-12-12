import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, type RGB } from 'pdf-lib'
import { wrapText } from './letterPdf'
import { fontkit, loadFontBytes, type FontBytes } from './fonts'
import { formatPlaceDate } from './date'
import {
  cityFromPlzCity,
  formatPostcodeCity,
  type CvData,
  type CvTemplate,
  type Profile,
} from './types'

const MM = 72 / 25.4
const PAGE_WIDTH = 210 * MM
const PAGE_HEIGHT = 297 * MM

const INK = rgb(0.08, 0.1, 0.12)
const MUTED = rgb(0.35, 0.39, 0.44)
const RULE = rgb(0.78, 0.81, 0.84)
const WHITE = rgb(1, 1, 1)
const MODERN = rgb(0.102, 0.373, 0.478)
const EXECUTIVE = rgb(0.2, 0.2, 0.2)

export interface CvInput {
  profile: Profile
  cv: CvData
  date?: Date
  fonts?: FontBytes
}

export interface CvSectionCheck {
  title: string
  headingPage: number
  contentPage: number
}

export interface CvEntryCheck {
  section: string
  title: string
  startPage: number
  endPage: number
}

export interface CvDiagnostics {
  sections: CvSectionCheck[]
  entries: CvEntryCheck[]
}

export interface CvResult {
  bytes: Uint8Array
  pageCount: number
  compactApplied: boolean
  autoCompact: boolean
  diagnostics: CvDiagnostics
}

interface Geometry {
  left: number
  right: number
  top: number
  bottom: number
}

interface Metrics {
  body: number
  lineHeight: number
  title: number
  titleLine: number
  subtitle: number
  subtitleLine: number
  date: number
  dateLine: number
  note: number
  noteLine: number
  sectionTitle: number
  entryGap: number
  sectionGap: number
  labelWidth: number
}

interface CvEntryData {
  date: string
  title: string
  subtitle: string
  bullets: string[]
  note?: string
}

interface EntryLine {
  text: string
  font: PDFFont
  size: number
  after: number
}

function metricsFor(compact: boolean): Metrics {
  if (compact) {
    return {
      body: 10,
      lineHeight: 11.5,
      title: 11,
      titleLine: 12.2,
      subtitle: 10,
      subtitleLine: 11.5,
      date: 10,
      dateLine: 11.5,
      note: 10,
      noteLine: 11.5,
      sectionTitle: 10,
      entryGap: 2.8 * MM,
      sectionGap: 1.4 * MM,
      labelWidth: 40 * MM,
    }
  }
  return {
    body: 10.5,
    lineHeight: 12.5,
    title: 11.5,
    titleLine: 13,
    subtitle: 10,
    subtitleLine: 12,
    date: 10,
    dateLine: 12,
    note: 10,
    noteLine: 12,
    sectionTitle: 10.5,
    entryGap: 4 * MM,
    sectionGap: 2.2 * MM,
    labelWidth: 42 * MM,
  }
}

function geometryFor(template: CvTemplate, pageIndex: number): Geometry {
  if (template === 'modern') {
    return pageIndex === 0
      ? { left: 72 * MM, right: 18 * MM, top: 18 * MM, bottom: 18 * MM }
      : { left: 22 * MM, right: 18 * MM, top: 18 * MM, bottom: 18 * MM }
  }
  if (template === 'executive') {
    return { left: 18 * MM, right: 18 * MM, top: 18 * MM, bottom: 18 * MM }
  }
  return { left: 20 * MM, right: 20 * MM, top: 18 * MM, bottom: 18 * MM }
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl)
  if (!match) return null
  try {
    const binary = atob(match[2])
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return { bytes, mime: match[1].toLowerCase() }
  } catch {
    return null
  }
}

async function embedDataUrlImage(
  pdfDoc: PDFDocument,
  dataUrl: string,
): Promise<PDFImage | null> {
  const data = dataUrlToBytes(dataUrl)
  if (!data) return null
  try {
    return data.mime.includes('png')
      ? await pdfDoc.embedPng(data.bytes)
      : await pdfDoc.embedJpg(data.bytes)
  } catch {
    return null
  }
}

function monthScore(value: string): number {
  const clean = (value ?? '').trim()
  if (!clean) return 0
  if (/^(heute|aktuell|gegenwart|jetzt|present|current|ongoing)$/i.test(clean)) {
    return 999912
  }
  const monthYear = clean.match(/^(\d{1,2})[./-](\d{4})$/)
  if (monthYear) return Number(monthYear[2]) * 100 + Number(monthYear[1])
  const yearMonth = clean.match(/^(\d{4})[./-](\d{1,2})$/)
  if (yearMonth) return Number(yearMonth[1]) * 100 + Number(yearMonth[2])
  const year = clean.match(/(\d{4})/)
  if (year) return Number(year[1]) * 100
  return 0
}

export function sortCvEntries<T extends { startDate: string; endDate: string }>(
  entries: T[],
): T[] {
  return [...entries].sort((a, b) => {
    const byEnd = monthScore(b.endDate) - monthScore(a.endDate)
    if (byEnd !== 0) return byEnd
    return monthScore(b.startDate) - monthScore(a.startDate)
  })
}

function dateRange(start: string, end: string): string {
  const from = (start ?? '').trim()
  const to = (end ?? '').trim()
  if (from && to) return `${from} – ${to}`
  return from || to
}

function nonEmpty(value: string): string {
  return (value ?? '').trim()
}

function closingDate(cv: CvData, fallback: Date): Date {
  const value = cv.closingDate.trim()
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return fallback
}

function addressLine(profile: Profile, cv: CvData): string {
  return [
    profile.street.trim(),
    formatPostcodeCity(profile.plzCity),
    cv.personal.country.trim(),
  ]
    .filter(Boolean)
    .join(', ')
}

function personalSummary(cv: CvData): string {
  const personal = cv.personal
  const parts: string[] = []
  if (personal.birthDate && personal.birthPlace) {
    parts.push(`Geboren am ${personal.birthDate} in ${personal.birthPlace}`)
  } else if (personal.birthDate) {
    parts.push(`Geboren am ${personal.birthDate}`)
  } else if (personal.birthPlace) {
    parts.push(`Geboren in ${personal.birthPlace}`)
  }
  if (personal.nationality) parts.push(`Staatsangehörigkeit: ${personal.nationality}`)
  return parts.join(' · ')
}

function educationEntry(entry: CvData['education'][number]): CvEntryData {
  return {
    date: dateRange(entry.startDate, entry.endDate),
    title: entry.degree || entry.institution,
    subtitle: entry.degree ? entry.institution : '',
    bullets: [],
    note: entry.note,
  }
}

function experienceEntry(entry: CvData['experience'][number]): CvEntryData {
  return {
    date: dateRange(entry.startDate, entry.endDate),
    title: entry.role || entry.employer,
    subtitle: entry.role ? entry.employer : '',
    bullets: entry.bullets,
  }
}

class CvWriter {
  pdfDoc: PDFDocument
  regular: PDFFont
  bold: PDFFont
  template: CvTemplate
  compact: boolean
  metrics: Metrics
  page: PDFPage
  pageIndex = -1
  y = 0
  geometry: Geometry
  sections: CvSectionCheck[] = []
  entries: CvEntryCheck[] = []
  private pendingSection: { title: string; headingPage: number } | null = null
  private activeSection = ''

  constructor(
    pdfDoc: PDFDocument,
    regular: PDFFont,
    bold: PDFFont,
    template: CvTemplate,
    compact: boolean,
  ) {
    this.pdfDoc = pdfDoc
    this.regular = regular
    this.bold = bold
    this.template = template
    this.compact = compact
    this.metrics = metricsFor(compact)
    this.geometry = geometryFor(template, 0)
    this.page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    this.pageIndex = 0
    this.y = PAGE_HEIGHT - this.geometry.top
    this.drawContinuationAccent()
  }

  get left(): number {
    return this.geometry.left
  }

  get right(): number {
    return this.geometry.right
  }

  get width(): number {
    return PAGE_WIDTH - this.geometry.left - this.geometry.right
  }

  get bottom(): number {
    return this.geometry.bottom
  }

  private drawContinuationAccent(): void {
    if (this.template === 'modern' && this.pageIndex > 0) {
      this.page.drawRectangle({
        x: 0,
        y: 0,
        width: 4 * MM,
        height: PAGE_HEIGHT,
        color: MODERN,
      })
    }
  }

  addPage(): void {
    this.page = this.pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    this.pageIndex += 1
    this.geometry = geometryFor(this.template, this.pageIndex)
    this.y = PAGE_HEIGHT - this.geometry.top
    this.drawContinuationAccent()
  }

  ensure(height: number): void {
    if (this.y - height < this.bottom) this.addPage()
  }

  private markContent(): void {
    if (!this.pendingSection) return
    this.sections.push({
      title: this.pendingSection.title,
      headingPage: this.pendingSection.headingPage,
      contentPage: this.pageIndex,
    })
    this.pendingSection = null
  }

  drawText(
    text: string,
    x: number,
    y: number,
    size: number,
    font: PDFFont,
    color: RGB = INK,
  ): void {
    if (!text) return
    this.page.drawText(text, { x, y, size, font, color })
  }

  sectionTitle(title: string, followHeight = 0): void {
    this.ensure(8 * MM + followHeight)
    this.activeSection = title
    this.pendingSection = { title, headingPage: this.pageIndex }
    this.y -= this.metrics.sectionGap
    if (this.template === 'executive') {
      this.page.drawRectangle({
        x: this.left,
        y: this.y - 4.8 * MM,
        width: this.width,
        height: 5.8 * MM,
        color: EXECUTIVE,
      })
      this.drawText(
        title.toUpperCase(),
        this.left + 2.2 * MM,
        this.y - 3.4 * MM,
        this.metrics.sectionTitle,
        this.bold,
        WHITE,
      )
      this.y -= 7.2 * MM
      return
    }

    const accent = this.template === 'modern' ? MODERN : INK
    this.drawText(title.toUpperCase(), this.left, this.y - 1.6 * MM, this.metrics.sectionTitle, this.bold, accent)
    this.page.drawLine({
      start: { x: this.left, y: this.y - 3.8 * MM },
      end: { x: this.left + this.width, y: this.y - 3.8 * MM },
      thickness: this.template === 'modern' ? 1.1 : 0.55,
      color: this.template === 'modern' ? MODERN : RULE,
    })
    this.y -= 7.2 * MM
  }

  measureLabelValue(value: string, labelWidth = this.metrics.labelWidth): number {
    const clean = nonEmpty(value)
    if (!clean) return 0
    const lines = wrapText(clean, this.regular, this.metrics.body, this.width - labelWidth)
    return lines.length * this.metrics.lineHeight + 0.6
  }

  labelValue(label: string, value: string, labelWidth = this.metrics.labelWidth): void {
    const clean = nonEmpty(value)
    if (!clean) return
    const lines = wrapText(clean, this.regular, this.metrics.body, this.width - labelWidth)
    const height = lines.length * this.metrics.lineHeight + 0.6
    this.ensure(height)
    this.markContent()
    this.drawText(label, this.left, this.y, this.metrics.body, this.bold, MUTED)
    let lineY = this.y
    for (const line of lines) {
      this.drawText(line, this.left + labelWidth, lineY, this.metrics.body, this.regular, INK)
      lineY -= this.metrics.lineHeight
    }
    this.y = lineY - 0.6
  }

  private buildEntry(entry: CvEntryData): { lines: EntryLine[]; dateLines: string[]; height: number } {
    const dateWidth = this.compact ? 32 * MM : 35 * MM
    const contentWidth = this.width - dateWidth
    const lines: EntryLine[] = []

    const cleanTitle = nonEmpty(entry.title)
    if (cleanTitle) {
      for (const line of wrapText(cleanTitle, this.bold, this.metrics.title, contentWidth)) {
        lines.push({ text: line, font: this.bold, size: this.metrics.title, after: this.metrics.titleLine })
      }
    }
    const cleanSubtitle = nonEmpty(entry.subtitle)
    if (cleanSubtitle) {
      for (const line of wrapText(cleanSubtitle, this.regular, this.metrics.subtitle, contentWidth)) {
        lines.push({
          text: line,
          font: this.regular,
          size: this.metrics.subtitle,
          after: this.metrics.subtitleLine,
        })
      }
    }
    for (const bullet of entry.bullets.map(nonEmpty).filter(Boolean)) {
      const wrapped = wrapText(
        `• ${bullet}`,
        this.regular,
        this.metrics.body,
        contentWidth - 1.5 * MM,
      )
      wrapped.forEach((line, index) => {
        lines.push({
          text: line,
          font: this.regular,
          size: this.metrics.body,
          after: index === wrapped.length - 1 ? this.metrics.lineHeight : this.metrics.lineHeight,
        })
      })
    }
    const cleanNote = nonEmpty(entry.note ?? '')
    if (cleanNote) {
      for (const line of wrapText(cleanNote, this.regular, this.metrics.note, contentWidth)) {
        lines.push({
          text: line,
          font: this.regular,
          size: this.metrics.note,
          after: this.metrics.noteLine,
        })
      }
    }

    const dateLines = wrapText(entry.date, this.regular, this.metrics.date, dateWidth - 2 * MM)
    const contentHeight = lines.reduce((sum, line) => sum + line.after, 0)
    const dateHeight = dateLines.length * this.metrics.dateLine
    return {
      lines,
      dateLines,
      height: Math.max(contentHeight, dateHeight) + this.metrics.entryGap,
    }
  }

  measureEntry(entry: CvEntryData): number {
    return this.buildEntry(entry).height
  }

  entry(entry: CvEntryData): void {
    const { lines, dateLines, height } = this.buildEntry(entry)
    this.ensure(height)
    this.markContent()
    const startPage = this.pageIndex

    let dateY = this.y
    for (const line of dateLines) {
      this.drawText(line, this.left, dateY, this.metrics.date, this.regular, MUTED)
      dateY -= this.metrics.dateLine
    }

    let lineY = this.y
    for (const line of lines) {
      this.drawText(line.text, this.left + (this.compact ? 32 * MM : 35 * MM), lineY, line.size, line.font, INK)
      lineY -= line.after
    }
    this.y = Math.min(lineY, dateY) - this.metrics.entryGap
    this.entries.push({
      section: this.activeSection,
      title: nonEmpty(entry.title) || nonEmpty(entry.subtitle),
      startPage,
      endPage: this.pageIndex,
    })
  }

  measureParagraph(text: string): number {
    const clean = nonEmpty(text)
    if (!clean) return 0
    return wrapText(clean, this.regular, this.metrics.body, this.width).length * this.metrics.lineHeight + 1
  }

  paragraph(text: string): void {
    const clean = nonEmpty(text)
    if (!clean) return
    const lines = wrapText(clean, this.regular, this.metrics.body, this.width)
    this.ensure(lines.length * this.metrics.lineHeight + 1)
    this.markContent()
    let lineY = this.y
    for (const line of lines) {
      this.drawText(line, this.left, lineY, this.metrics.body, this.regular, INK)
      lineY -= this.metrics.lineHeight
    }
    this.y = lineY - 1
  }

  sectionGap(): void {
    this.y -= this.metrics.sectionGap
  }
}

function drawClassicHeader(
  writer: CvWriter,
  profile: Profile,
  cv: CvData,
  photo: PDFImage | null,
): void {
  const { page, left, right } = writer
  const topY = PAGE_HEIGHT - writer.geometry.top
  const photoWidth = 30 * MM
  const photoHeight = 40 * MM
  if (photo) {
    page.drawImage(photo, {
      x: PAGE_WIDTH - right - photoWidth,
      y: topY - photoHeight,
      width: photoWidth,
      height: photoHeight,
    })
  }
  const textWidth = writer.width - (photo ? photoWidth + 4 * MM : 0)
  page.drawText('LEBENSLAUF', {
    x: left,
    y: topY - 2 * MM,
    size: 8.5,
    font: writer.bold,
    color: MUTED,
  })
  page.drawText(profile.fullName || 'Lebenslauf', {
    x: left,
    y: topY - 8.5 * MM,
    size: 18,
    font: writer.bold,
    color: INK,
  })
  let y = topY - 13.5 * MM
  const contact = [
    addressLine(profile, cv),
    [profile.phone ? `Tel.: ${profile.phone}` : '', profile.email].filter(Boolean).join(' · '),
  ].filter(Boolean)
  for (const line of contact) {
    for (const wrapped of wrapText(line, writer.regular, 9.3, textWidth)) {
      page.drawText(wrapped, { x: left, y, size: 9.3, font: writer.regular, color: MUTED })
      y -= 10.2
    }
  }
  const personal = cv.showPersonalSection ? '' : personalSummary(cv)
  if (personal) {
    for (const wrapped of wrapText(personal, writer.regular, 9.3, textWidth)) {
      page.drawText(wrapped, { x: left, y, size: 9.3, font: writer.regular, color: MUTED })
      y -= 10.2
    }
  }
  const headerBottom = Math.min(y, photo ? topY - photoHeight : y)
  writer.y = headerBottom - 3 * MM
  page.drawLine({
    start: { x: left, y: writer.y },
    end: { x: PAGE_WIDTH - right, y: writer.y },
    thickness: 0.8,
    color: RULE,
  })
  writer.y -= 2.5 * MM
}

function drawExecutiveHeader(
  writer: CvWriter,
  profile: Profile,
  cv: CvData,
  photo: PDFImage | null,
): void {
  const { page, left, right } = writer
  const topY = PAGE_HEIGHT - writer.geometry.top
  const bandHeight = 14 * MM
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - bandHeight,
    width: PAGE_WIDTH,
    height: bandHeight,
    color: EXECUTIVE,
  })
  page.drawText('LEBENSLAUF', {
    x: left,
    y: PAGE_HEIGHT - 5.4 * MM,
    size: 8.5,
    font: writer.bold,
    color: rgb(0.8, 0.82, 0.84),
  })
  page.drawText(profile.fullName || 'Lebenslauf', {
    x: left,
    y: PAGE_HEIGHT - 11.2 * MM,
    size: 17,
    font: writer.bold,
    color: WHITE,
  })

  const photoWidth = 30 * MM
  const photoHeight = 40 * MM
  if (photo) {
    page.drawImage(photo, {
      x: PAGE_WIDTH - right - photoWidth,
      y: PAGE_HEIGHT - bandHeight - 2 * MM - photoHeight,
      width: photoWidth,
      height: photoHeight,
    })
  }

  const textWidth = writer.width - (photo ? photoWidth + 4 * MM : 0)
  let y = topY - bandHeight - 5 * MM
  const contact = [
    addressLine(profile, cv),
    [profile.phone ? `Tel.: ${profile.phone}` : '', profile.email].filter(Boolean).join(' · '),
  ].filter(Boolean)
  for (const line of contact) {
    for (const wrapped of wrapText(line, writer.regular, 9.3, textWidth)) {
      page.drawText(wrapped, { x: left, y, size: 9.3, font: writer.regular, color: MUTED })
      y -= 10.2
    }
  }
  const personal = cv.showPersonalSection ? '' : personalSummary(cv)
  if (personal) {
    for (const wrapped of wrapText(personal, writer.regular, 9.3, textWidth)) {
      page.drawText(wrapped, { x: left, y, size: 9.3, font: writer.regular, color: MUTED })
      y -= 10.2
    }
  }
  const headerBottom = Math.min(y, photo ? PAGE_HEIGHT - bandHeight - 2 * MM - photoHeight : y)
  writer.y = headerBottom - 3 * MM
  page.drawLine({
    start: { x: left, y: writer.y },
    end: { x: PAGE_WIDTH - right, y: writer.y },
    thickness: 1.3,
    color: EXECUTIVE,
  })
  writer.y -= 2.5 * MM
}

function drawModernSidebar(
  writer: CvWriter,
  profile: Profile,
  cv: CvData,
  photo: PDFImage | null,
): void {
  const { page } = writer
  const sidebarWidth = 56 * MM
  page.drawRectangle({ x: 0, y: 0, width: sidebarWidth, height: PAGE_HEIGHT, color: MODERN })

  let y = PAGE_HEIGHT - 18 * MM
  if (photo) {
    const width = 30 * MM
    const height = 40 * MM
    page.drawImage(photo, {
      x: (sidebarWidth - width) / 2,
      y: y - height,
      width,
      height,
    })
    y -= height + 7 * MM
  }

  const drawSidebarTitle = (title: string) => {
    page.drawText(title.toUpperCase(), {
      x: 8 * MM,
      y,
      size: 9.5,
      font: writer.bold,
      color: WHITE,
    })
    y -= 5.2 * MM
  }
  const drawSidebarLine = (text: string) => {
    if (!text.trim()) return
    for (const line of wrapText(text, writer.regular, 8.8, sidebarWidth - 16 * MM)) {
      page.drawText(line, {
        x: 8 * MM,
        y,
        size: 8.8,
        font: writer.regular,
        color: rgb(0.93, 0.96, 0.97),
      })
      y -= 10.2
    }
  }

  drawSidebarTitle('Kontakt')
  drawSidebarLine(addressLine(profile, cv))
  drawSidebarLine(profile.phone ? `Tel.: ${profile.phone}` : '')
  drawSidebarLine(profile.email)

  if (cv.languages.length > 0) {
    y -= 3.5 * MM
    drawSidebarTitle('Sprachen')
    for (const language of cv.languages) {
      const level = [language.level, language.certificate].filter(Boolean).join(' · ')
      drawSidebarLine(`${language.name}${level ? ` – ${level}` : ''}`)
    }
  }

  if (cv.skills.length > 0) {
    y -= 3.5 * MM
    drawSidebarTitle('Kenntnisse')
    for (const skill of cv.skills) {
      drawSidebarLine(`${skill.name}${skill.level ? ` – ${skill.level}` : ''}`)
    }
  }

  if (cv.drivingLicense.trim()) {
    y -= 3.5 * MM
    drawSidebarTitle('Führerschein')
    drawSidebarLine(cv.drivingLicense)
  }
}

function drawModernHeader(writer: CvWriter, profile: Profile, cv: CvData): void {
  const { page, left } = writer
  const topY = PAGE_HEIGHT - writer.geometry.top
  page.drawText('LEBENSLAUF', {
    x: left,
    y: topY - 1.8 * MM,
    size: 8.5,
    font: writer.bold,
    color: MODERN,
  })
  page.drawText(profile.fullName || 'Lebenslauf', {
    x: left,
    y: topY - 8.8 * MM,
    size: 19,
    font: writer.bold,
    color: INK,
  })
  let y = topY - 13.8 * MM
  const personal = cv.showPersonalSection ? '' : personalSummary(cv)
  if (personal) {
    for (const wrapped of wrapText(personal, writer.regular, 9.3, writer.width)) {
      page.drawText(wrapped, { x: left, y, size: 9.3, font: writer.regular, color: MUTED })
      y -= 10.2
    }
  }
  writer.y = y - 1.5 * MM
  page.drawLine({
    start: { x: left, y: writer.y },
    end: { x: left + writer.width, y: writer.y },
    thickness: 1.4,
    color: MODERN,
  })
  writer.y -= 2.5 * MM
}

function drawPersonalSection(writer: CvWriter, cv: CvData): void {
  if (!cv.showPersonalSection) return
  const personal = cv.personal
  if (!personal.birthDate && !personal.birthPlace && !personal.nationality) return
  const labelWidth = writer.metrics.labelWidth
  const first = personal.birthDate
    ? writer.measureLabelValue(personal.birthDate, labelWidth)
    : personal.birthPlace
      ? writer.measureLabelValue(personal.birthPlace, labelWidth)
      : writer.measureLabelValue(personal.nationality, labelWidth)
  writer.sectionTitle('Persönliche Daten', first)
  writer.labelValue('Geburtsdatum:', personal.birthDate, labelWidth)
  writer.labelValue('Geburtsort:', personal.birthPlace, labelWidth)
  writer.labelValue('Staatsangehörigkeit:', personal.nationality, labelWidth)
  writer.sectionGap()
}

function drawEducation(writer: CvWriter, cv: CvData): void {
  const entries = cv.education.filter(
    (entry) =>
      entry.institution.trim() ||
      entry.degree.trim() ||
      entry.startDate.trim() ||
      entry.endDate.trim() ||
      entry.note.trim(),
  )
  if (entries.length === 0) return
  const sorted = sortCvEntries(entries)
  const data = sorted.map(educationEntry)
  writer.sectionTitle('Schulbildung & Studium', writer.measureEntry(data[0]))
  for (const entry of data) writer.entry(entry)
  writer.sectionGap()
}

function drawExperience(writer: CvWriter, cv: CvData): void {
  const entries = cv.experience.filter(
    (entry) =>
      entry.employer.trim() ||
      entry.role.trim() ||
      entry.startDate.trim() ||
      entry.endDate.trim() ||
      entry.bullets.some((bullet) => bullet.trim()),
  )
  if (entries.length === 0) return
  const sorted = sortCvEntries(entries)
  const data = sorted.map(experienceEntry)
  writer.sectionTitle('Berufserfahrung, Praktika & Ehrenamt', writer.measureEntry(data[0]))
  for (const entry of data) writer.entry(entry)
  writer.sectionGap()
}

function drawSkills(writer: CvWriter, cv: CvData): void {
  const hasLanguages = cv.languages.length > 0
  const hasSkills = cv.skills.length > 0
  const hasOther = Boolean(cv.otherSkills.trim())
  if (!hasLanguages && !hasSkills && !hasOther) return
  const labelWidth = writer.metrics.labelWidth
  const languageText = cv.languages
    .map((language) => {
      const extras = [language.level, language.certificate].filter(Boolean).join(', ')
      return extras ? `${language.name} (${extras})` : language.name
    })
    .join(' · ')
  const skillText = cv.skills
    .map((skill) => (skill.level ? `${skill.name} (${skill.level})` : skill.name))
    .join(' · ')
  const firstValue = hasLanguages ? languageText : hasSkills ? skillText : cv.otherSkills
  writer.sectionTitle('Kenntnisse & Fähigkeiten', writer.measureLabelValue(firstValue, labelWidth))
  if (hasLanguages) writer.labelValue('Sprachen:', languageText, labelWidth)
  if (hasSkills) writer.labelValue('EDV/Software:', skillText, labelWidth)
  if (cv.drivingLicense.trim()) {
    writer.labelValue('Führerschein:', cv.drivingLicense, labelWidth)
  }
  if (hasOther) writer.labelValue('Sonstiges:', cv.otherSkills, labelWidth)
  writer.sectionGap()
}

function drawInterests(writer: CvWriter, cv: CvData): void {
  if (!cv.interests.trim()) return
  writer.sectionTitle('Interessen & Hobbys', writer.metrics.lineHeight)
  writer.paragraph(cv.interests)
  writer.sectionGap()
}

function drawClosing(
  writer: CvWriter,
  profile: Profile,
  cv: CvData,
  signature: PDFImage | null,
  date: Date,
): void {
  const place = cv.closingPlace.trim() || cityFromPlzCity(profile.plzCity)
  const text = formatPlaceDate(place, closingDate(cv, date))
  writer.ensure(signature ? 28 * MM : 18 * MM)
  let y = writer.y - 2 * MM
  writer.drawText(text, writer.left, y, writer.metrics.body, writer.regular, MUTED)
  y -= signature ? 16 * MM : 10 * MM
  if (signature) {
    const maxWidth = 48 * MM
    const maxHeight = 14 * MM
    const scale = Math.min(maxWidth / signature.width, maxHeight / signature.height, 1)
    writer.page.drawImage(signature, {
      x: writer.left,
      y,
      width: signature.width * scale,
      height: signature.height * scale,
    })
    y -= 4 * MM
  }
  writer.drawText(profile.fullName, writer.left, y, writer.metrics.body, writer.bold, INK)
  writer.y = y - 8 * MM
}

interface RenderResult {
  bytes: Uint8Array
  pageCount: number
  diagnostics: CvDiagnostics
}

async function renderCv(
  profile: Profile,
  cv: CvData,
  date: Date,
  fonts: FontBytes,
  compact: boolean,
): Promise<RenderResult> {
  const pdfDoc = await PDFDocument.create()
  pdfDoc.registerFontkit(fontkit)
  const regular = await pdfDoc.embedFont(fonts.regular, { subset: true })
  const bold = await pdfDoc.embedFont(fonts.bold, { subset: true })
  const photo = cv.personal.photoDataUrl
    ? await embedDataUrlImage(pdfDoc, cv.personal.photoDataUrl)
    : null
  const signature = cv.signatureDataUrl
    ? await embedDataUrlImage(pdfDoc, cv.signatureDataUrl)
    : null

  const writer = new CvWriter(pdfDoc, regular, bold, cv.template, compact)
  if (cv.template === 'classic') drawClassicHeader(writer, profile, cv, photo)
  else if (cv.template === 'executive') drawExecutiveHeader(writer, profile, cv, photo)
  else {
    drawModernSidebar(writer, profile, cv, photo)
    drawModernHeader(writer, profile, cv)
  }

  drawPersonalSection(writer, cv)
  drawEducation(writer, cv)
  drawExperience(writer, cv)
  drawSkills(writer, cv)
  drawInterests(writer, cv)
  drawClosing(writer, profile, cv, signature, date)

  return {
    bytes: await pdfDoc.save(),
    pageCount: pdfDoc.getPageCount(),
    diagnostics: { sections: writer.sections, entries: writer.entries },
  }
}

export async function generateCvPdf(input: CvInput): Promise<CvResult> {
  const { profile, cv, date = new Date() } = input
  const fonts = input.fonts ?? (await loadFontBytes())
  const preferredCompact = cv.compact === true
  const normal = await renderCv(profile, cv, date, fonts, preferredCompact)

  let final = normal
  let autoCompact = false
  if (!preferredCompact && normal.pageCount > 1) {
    const compact = await renderCv(profile, cv, date, fonts, true)
    if (compact.pageCount < normal.pageCount) {
      final = compact
      autoCompact = true
    }
  }

  return {
    bytes: final.bytes,
    pageCount: final.pageCount,
    compactApplied: preferredCompact || autoCompact,
    autoCompact,
    diagnostics: final.diagnostics,
  }
}
