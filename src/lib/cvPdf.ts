import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, type RGB } from 'pdf-lib'
import { wrapText } from './letterPdf'
import { fontkit, loadFontBytes } from './fonts'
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

const CONTENT_SIZE = 9.5
const LINE_HEIGHT = 12
const ENTRY_GAP = 5 * MM

export interface CvInput {
  profile: Profile
  cv: CvData
  date?: Date
}

export interface CvResult {
  bytes: Uint8Array
  pageCount: number
}

interface Geometry {
  left: number
  right: number
  top: number
  bottom: number
}

function geometryFor(template: CvTemplate, pageIndex: number): Geometry {
  if (template === 'modern') {
    return pageIndex === 0
      ? { left: 80 * MM, right: 20 * MM, top: 20 * MM, bottom: 20 * MM }
      : { left: 25 * MM, right: 20 * MM, top: 20 * MM, bottom: 20 * MM }
  }
  if (template === 'executive') {
    return { left: 20 * MM, right: 20 * MM, top: 20 * MM, bottom: 20 * MM }
  }
  return { left: 25 * MM, right: 25 * MM, top: 25 * MM, bottom: 25 * MM }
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

class CvWriter {
  pdfDoc: PDFDocument
  regular: PDFFont
  bold: PDFFont
  template: CvTemplate
  page: PDFPage
  pageIndex = -1
  y = 0
  geometry: Geometry

  constructor(
    pdfDoc: PDFDocument,
    regular: PDFFont,
    bold: PDFFont,
    template: CvTemplate,
  ) {
    this.pdfDoc = pdfDoc
    this.regular = regular
    this.bold = bold
    this.template = template
    this.geometry = geometryFor(template, 0)
    this.page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    this.pageIndex = 0
    this.y = this.geometry.top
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
        width: 5 * MM,
        height: PAGE_HEIGHT,
        color: MODERN,
      })
    }
  }

  addPage(): void {
    this.page = this.pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    this.pageIndex += 1
    this.geometry = geometryFor(this.template, this.pageIndex)
    this.y = this.geometry.top
    this.drawContinuationAccent()
  }

  ensure(height: number): void {
    if (this.y - height < this.bottom) this.addPage()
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

  sectionTitle(title: string): void {
    const titleHeight = this.template === 'executive' ? 9 * MM : 8 * MM
    this.ensure(titleHeight + 5 * MM)
    this.y -= 3 * MM
    if (this.template === 'executive') {
      this.page.drawRectangle({
        x: this.left,
        y: this.y - 5.5 * MM,
        width: this.width,
        height: 6.5 * MM,
        color: EXECUTIVE,
      })
      this.drawText(title.toUpperCase(), this.left + 2.5 * MM, this.y - 3.8 * MM, 10.5, this.bold, WHITE)
      this.y -= 10 * MM
      return
    }

    const accent = this.template === 'modern' ? MODERN : INK
    this.drawText(title.toUpperCase(), this.left, this.y - 2 * MM, 10.5, this.bold, accent)
    if (this.template === 'modern') {
      this.page.drawLine({
        start: { x: this.left, y: this.y - 4.5 * MM },
        end: { x: this.left + this.width, y: this.y - 4.5 * MM },
        thickness: 1.2,
        color: MODERN,
      })
    } else {
      this.page.drawLine({
        start: { x: this.left, y: this.y - 4.5 * MM },
        end: { x: this.left + this.width, y: this.y - 4.5 * MM },
        thickness: 0.55,
        color: RULE,
      })
    }
    this.y -= 9 * MM
  }

  labelValue(label: string, value: string, labelWidth = 32 * MM): void {
    const clean = nonEmpty(value)
    if (!clean) return
    this.ensure(LINE_HEIGHT + 1)
    this.drawText(label, this.left, this.y, CONTENT_SIZE, this.bold, MUTED)
    const lines = wrapText(clean, this.regular, CONTENT_SIZE, this.width - labelWidth)
    let lineY = this.y
    for (const line of lines) {
      this.drawText(line, this.left + labelWidth, lineY, CONTENT_SIZE, this.regular, INK)
      lineY -= LINE_HEIGHT
    }
    this.y = lineY - 1
  }

  entry(
    date: string,
    title: string,
    subtitle: string,
    bullets: string[],
    note = '',
  ): void {
    const dateWidth = 33 * MM
    const contentX = this.left + dateWidth
    const contentWidth = this.width - dateWidth
    const lines: Array<{ text: string; font: PDFFont; size: number; after: number }> = []

    const cleanTitle = nonEmpty(title)
    if (cleanTitle) {
      for (const line of wrapText(cleanTitle, this.bold, 11, contentWidth)) {
        lines.push({ text: line, font: this.bold, size: 11, after: 12 })
      }
    }
    const cleanSubtitle = nonEmpty(subtitle)
    if (cleanSubtitle) {
      for (const line of wrapText(cleanSubtitle, this.regular, 9.5, contentWidth)) {
        lines.push({ text: line, font: this.regular, size: 9.5, after: 12 })
      }
    }
    for (const bullet of bullets.map(nonEmpty).filter(Boolean)) {
      const wrapped = wrapText(`• ${bullet}`, this.regular, CONTENT_SIZE, contentWidth - 1.5 * MM)
      wrapped.forEach((line, index) => {
        lines.push({
          text: line,
          font: this.regular,
          size: CONTENT_SIZE,
          after: index === wrapped.length - 1 ? 13 : LINE_HEIGHT,
        })
      })
    }
    const cleanNote = nonEmpty(note)
    if (cleanNote) {
      for (const line of wrapText(cleanNote, this.regular, 9, contentWidth)) {
        lines.push({ text: line, font: this.regular, size: 9, after: 11 })
      }
    }

    const height = lines.reduce((sum, line) => sum + line.after, 0) + ENTRY_GAP
    this.ensure(height)

    const dateLines = wrapText(date, this.regular, 9, dateWidth - 2 * MM)
    let dateY = this.y
    for (const line of dateLines) {
      this.drawText(line, this.left, dateY, 9, this.regular, MUTED)
      dateY -= 11
    }

    let lineY = this.y
    for (const line of lines) {
      this.drawText(line.text, contentX, lineY, line.size, line.font, INK)
      lineY -= line.after
    }
    this.y = Math.min(lineY, dateY) - ENTRY_GAP
  }

  paragraph(text: string): void {
    const clean = nonEmpty(text)
    if (!clean) return
    const lines = wrapText(clean, this.regular, CONTENT_SIZE, this.width)
    this.ensure(lines.length * LINE_HEIGHT + 2)
    let lineY = this.y
    for (const line of lines) {
      this.drawText(line, this.left, lineY, CONTENT_SIZE, this.regular, INK)
      lineY -= LINE_HEIGHT
    }
    this.y = lineY - 2
  }
}

function drawClassicHeader(
  writer: CvWriter,
  profile: Profile,
  cv: CvData,
  photo: PDFImage | null,
): void {
  const { page, left, right } = writer
  const photoWidth = 35 * MM
  const photoHeight = 45 * MM
  if (photo) {
    page.drawImage(photo, {
      x: PAGE_WIDTH - right - photoWidth,
      y: PAGE_HEIGHT - writer.geometry.top - photoHeight,
      width: photoWidth,
      height: photoHeight,
    })
  }
  page.drawText('LEBENSLAUF', {
    x: left,
    y: PAGE_HEIGHT - writer.geometry.top,
    size: 9,
    font: writer.bold,
    color: MUTED,
  })
  let y = PAGE_HEIGHT - writer.geometry.top - 10 * MM
  page.drawText(profile.fullName || 'Lebenslauf', {
    x: left,
    y,
    size: 22,
    font: writer.bold,
    color: INK,
  })
  y -= 8 * MM
  const contact = [
    profile.street,
    formatPostcodeCity(profile.plzCity),
    profile.phone ? `Tel.: ${profile.phone}` : '',
    profile.email,
  ].filter(Boolean)
  for (const line of contact) {
    page.drawText(line, { x: left, y, size: 9.5, font: writer.regular, color: MUTED })
    y -= 12
  }
  y -= 3 * MM
  page.drawLine({
    start: { x: left, y },
    end: { x: PAGE_WIDTH - right, y },
    thickness: 0.8,
    color: RULE,
  })
  writer.y = y - 5 * MM
  void cv
}

function drawExecutiveHeader(
  writer: CvWriter,
  profile: Profile,
  photo: PDFImage | null,
): void {
  const { page, left, right } = writer
  const bandHeight = 18 * MM
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - bandHeight,
    width: PAGE_WIDTH,
    height: bandHeight,
    color: EXECUTIVE,
  })
  page.drawText('LEBENSLAUF', {
    x: left,
    y: PAGE_HEIGHT - 7 * MM,
    size: 9,
    font: writer.bold,
    color: rgb(0.8, 0.82, 0.84),
  })
  page.drawText(profile.fullName || 'Lebenslauf', {
    x: left,
    y: PAGE_HEIGHT - 14 * MM,
    size: 20,
    font: writer.bold,
    color: WHITE,
  })

  const photoWidth = 28 * MM
  const photoHeight = 36 * MM
  if (photo) {
    page.drawImage(photo, {
      x: PAGE_WIDTH - right - photoWidth,
      y: PAGE_HEIGHT - bandHeight - 5 * MM - photoHeight,
      width: photoWidth,
      height: photoHeight,
    })
  }

  let y = PAGE_HEIGHT - bandHeight - 8 * MM
  const contact = [
    profile.street,
    formatPostcodeCity(profile.plzCity),
    profile.phone ? `Tel.: ${profile.phone}` : '',
    profile.email,
  ].filter(Boolean)
  for (const line of contact) {
    page.drawText(line, { x: left, y, size: 9.5, font: writer.regular, color: MUTED })
    y -= 12
  }
  y -= 3 * MM
  page.drawLine({
    start: { x: left, y },
    end: { x: PAGE_WIDTH - right, y },
    thickness: 1.4,
    color: EXECUTIVE,
  })
  writer.y = y - 5 * MM
}

function drawModernSidebar(
  writer: CvWriter,
  profile: Profile,
  cv: CvData,
  photo: PDFImage | null,
): void {
  const { page } = writer
  const sidebarWidth = 60 * MM
  page.drawRectangle({ x: 0, y: 0, width: sidebarWidth, height: PAGE_HEIGHT, color: MODERN })

  let y = PAGE_HEIGHT - 20 * MM
  if (photo) {
    const width = 40 * MM
    const height = (width * 45) / 35
    page.drawImage(photo, {
      x: (sidebarWidth - width) / 2,
      y: y - height,
      width,
      height,
    })
    y -= height + 10 * MM
  }

  const drawSidebarTitle = (title: string) => {
    page.drawText(title.toUpperCase(), {
      x: 10 * MM,
      y,
      size: 10,
      font: writer.bold,
      color: WHITE,
    })
    y -= 6 * MM
  }
  const drawSidebarLine = (text: string) => {
    if (!text.trim()) return
    for (const line of wrapText(text, writer.regular, 8.8, sidebarWidth - 20 * MM)) {
      page.drawText(line, {
        x: 10 * MM,
        y,
        size: 8.8,
        font: writer.regular,
        color: rgb(0.93, 0.96, 0.97),
      })
      y -= 11
    }
  }

  drawSidebarTitle('Kontakt')
  drawSidebarLine(profile.street)
  drawSidebarLine(formatPostcodeCity(profile.plzCity))
  drawSidebarLine(profile.phone ? `Tel.: ${profile.phone}` : '')
  drawSidebarLine(profile.email)

  if (cv.languages.length > 0) {
    y -= 4 * MM
    drawSidebarTitle('Sprachen')
    for (const language of cv.languages) {
      const level = [language.level, language.certificate].filter(Boolean).join(' · ')
      drawSidebarLine(`${language.name}${level ? ` – ${level}` : ''}`)
    }
  }

  if (cv.skills.length > 0) {
    y -= 4 * MM
    drawSidebarTitle('Kenntnisse')
    for (const skill of cv.skills) {
      drawSidebarLine(`${skill.name}${skill.level ? ` – ${skill.level}` : ''}`)
    }
  }

  if (cv.drivingLicense.trim()) {
    y -= 4 * MM
    drawSidebarTitle('Führerschein')
    drawSidebarLine(cv.drivingLicense)
  }
}

function drawModernHeader(writer: CvWriter, profile: Profile): void {
  const { page, left } = writer
  page.drawText('LEBENSLAUF', {
    x: left,
    y: PAGE_HEIGHT - writer.geometry.top,
    size: 9,
    font: writer.bold,
    color: MODERN,
  })
  page.drawText(profile.fullName || 'Lebenslauf', {
    x: left,
    y: PAGE_HEIGHT - writer.geometry.top - 9 * MM,
    size: 24,
    font: writer.bold,
    color: INK,
  })
  const y = PAGE_HEIGHT - writer.geometry.top - 17 * MM
  page.drawLine({
    start: { x: left, y },
    end: { x: left + writer.width, y },
    thickness: 1.5,
    color: MODERN,
  })
  writer.y = y - 5 * MM
}

function drawPersonalSection(writer: CvWriter, cv: CvData): void {
  const personal = cv.personal
  if (!personal.birthDate && !personal.birthPlace && !personal.nationality) return
  writer.sectionTitle('Persönliche Daten')
  writer.labelValue('Geburtsdatum:', personal.birthDate)
  writer.labelValue('Geburtsort:', personal.birthPlace)
  writer.labelValue('Staatsangehörigkeit:', personal.nationality)
  writer.y -= 3 * MM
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
  writer.sectionTitle('Schulbildung & Studium')
  for (const entry of sortCvEntries(entries)) {
    writer.entry(
      dateRange(entry.startDate, entry.endDate),
      entry.degree || entry.institution,
      entry.degree ? entry.institution : '',
      [],
      entry.note,
    )
  }
  writer.y -= 2 * MM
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
  writer.sectionTitle('Berufserfahrung, Praktika & Ehrenamt')
  for (const entry of sortCvEntries(entries)) {
    writer.entry(
      dateRange(entry.startDate, entry.endDate),
      entry.role || entry.employer,
      entry.role ? entry.employer : '',
      entry.bullets,
    )
  }
  writer.y -= 2 * MM
}

function drawSkills(writer: CvWriter, cv: CvData): void {
  const hasLanguages = cv.languages.length > 0
  const hasSkills = cv.skills.length > 0
  const hasOther = Boolean(cv.otherSkills.trim())
  if (!hasLanguages && !hasSkills && !hasOther) return
  writer.sectionTitle('Kenntnisse & Fähigkeiten')
  if (hasLanguages) {
    writer.labelValue(
      'Sprachen:',
      cv.languages
        .map((language) => {
          const extras = [language.level, language.certificate].filter(Boolean).join(', ')
          return extras ? `${language.name} (${extras})` : language.name
        })
        .join(' · '),
      36 * MM,
    )
  }
  if (hasSkills) {
    writer.labelValue(
      'EDV/Software:',
      cv.skills
        .map((skill) => (skill.level ? `${skill.name} (${skill.level})` : skill.name))
        .join(' · '),
      36 * MM,
    )
  }
  if (cv.drivingLicense.trim()) {
    writer.labelValue('Führerschein:', cv.drivingLicense, 36 * MM)
  }
  if (hasOther) writer.labelValue('Sonstiges:', cv.otherSkills, 36 * MM)
  writer.y -= 3 * MM
}

function drawInterests(writer: CvWriter, cv: CvData): void {
  if (!cv.interests.trim()) return
  writer.sectionTitle('Interessen & Hobbys')
  writer.paragraph(cv.interests)
  writer.y -= 2 * MM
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
  writer.ensure(signature ? 34 * MM : 22 * MM)
  let y = writer.y - 5 * MM
  writer.drawText(text, writer.left, y, 9.5, writer.regular, MUTED)
  y -= signature ? 18 * MM : 12 * MM
  if (signature) {
    const maxWidth = 52 * MM
    const maxHeight = 16 * MM
    const scale = Math.min(maxWidth / signature.width, maxHeight / signature.height, 1)
    writer.page.drawImage(signature, {
      x: writer.left,
      y,
      width: signature.width * scale,
      height: signature.height * scale,
    })
    y -= 5 * MM
  }
  writer.drawText(profile.fullName, writer.left, y, 10, writer.bold, INK)
  writer.y = y - 10 * MM
}

export async function generateCvPdf(input: CvInput): Promise<CvResult> {
  const { profile, cv, date = new Date() } = input
  const fonts = await loadFontBytes()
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

  const writer = new CvWriter(pdfDoc, regular, bold, cv.template)
  if (cv.template === 'classic') drawClassicHeader(writer, profile, cv, photo)
  else if (cv.template === 'executive') drawExecutiveHeader(writer, profile, photo)
  else {
    drawModernSidebar(writer, profile, cv, photo)
    drawModernHeader(writer, profile)
  }

  drawPersonalSection(writer, cv)
  drawEducation(writer, cv)
  drawExperience(writer, cv)
  drawSkills(writer, cv)
  drawInterests(writer, cv)
  drawClosing(writer, profile, cv, signature, date)

  const bytes = await pdfDoc.save()
  return { bytes, pageCount: pdfDoc.getPageCount() }
}
