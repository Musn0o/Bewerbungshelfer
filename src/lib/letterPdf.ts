import { PDFDocument, PDFFont, PDFPage, RGB, rgb } from 'pdf-lib'
import { fontkit, loadFontBytes } from './fonts'
import { formatPlaceDate } from './date'
import { replacePlaceholders, stripUnknownPlaceholders } from './placeholders'
import { cityFromPlzCity, CompanyData, formatPostcodeCity, Profile, SenderAlign } from './types'

const MM = 72 / 25.4
const PAGE_WIDTH = 210 * MM
const PAGE_HEIGHT = 297 * MM

const MARGIN_LEFT = 25 * MM
const MARGIN_RIGHT = 20 * MM
const MARGIN_TOP = 25 * MM
const MARGIN_BOTTOM = 20 * MM
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT

const SENDER_SIZE = 10
const SENDER_LEADING = 12
const RECIPIENT_SIZE = 11
const RECIPIENT_LEADING = 14
const RECIPIENT_TOP = PAGE_HEIGHT - 55 * MM

const BODY_SIZE = 11
const BODY_LEADING = 15.5
const PARAGRAPH_GAP = 6
const SIGNATURE_LINES = 3
const GENERIC_SALUTATION = 'Sehr geehrte Damen und Herren'
const FALLBACK_BEGINN = 'dem nächstmöglichen Zeitpunkt'
const CLOSING_RE =
  /(mit freundlichen grüßen|freundliche grüße|mit besten grüßen|herzliche grüße)/i

const INK: RGB = rgb(0.08, 0.1, 0.12)

export interface LetterInput {
  profile: Profile
  company: CompanyData
  masterLetter: string
  anlagen: string
  signatureDataUrl?: string
  date?: Date
  senderAlign?: SenderAlign
}

export interface LetterResult {
  bytes: Uint8Array
  pageCount: number
  overflowed: boolean
}

export function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = []
  const paragraphs = text.split('\n')
  for (const rawLine of paragraphs) {
    const words = rawLine.split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate
        continue
      }
      if (line) lines.push(line)
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = ''
        for (const char of word) {
          if (chunk && font.widthOfTextAtSize(chunk + char, size) > maxWidth) {
            lines.push(chunk)
            chunk = char
          } else {
            chunk += char
          }
        }
        line = chunk
      } else {
        line = word
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\n+/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0)
}

function normaliseForCompare(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function prepareBodyText(
  masterLetter: string,
  company: CompanyData,
  date: Date = new Date(),
): { paragraphs: string[]; salutation: string; closingIncluded: boolean } {
  const salutation = company.anrede?.trim() || GENERIC_SALUTATION
  const beruf = company.ausbildungsberuf?.trim() || 'Ausbildung'
  const beginn = company.beginn?.trim() || FALLBACK_BEGINN
  const personal =
    company.persoenlicherSatz?.trim() ||
    `Besonders spricht mich die ${beruf} in Ihrem Unternehmen an.`

  const replaced = replacePlaceholders(masterLetter, {
    FIRMA: company.firma?.trim() || 'Ihrem Unternehmen',
    ANSPRECHPARTNER_ANREDE: salutation,
    AUSBILDUNGSBERUF: beruf,
    BEGINN: beginn,
    PERSOENLICHER_SATZ: personal,
  })
  let body = stripUnknownPlaceholders(replaced).replace(/[ \t]{2,}/g, ' ').trim()

  const hasSalutation = /^\s*(sehr geehrte|sehr geehrter|liebe)/i.test(body)
  if (!hasSalutation) {
    body = `${salutation},\n\n${body}`
  } else {
    // Make sure the first salutation line ends with a comma, even if the AI
    // forgot it after the placeholder.
    body = body.replace(
      /^(\s*)(sehr geehrte[^\n]*|sehr geehrter[^\n]*)(\n|$)/i,
      (_match, lead: string, salutationLine: string, end: string) => {
        const clean = salutationLine.trim().replace(/[,;]+$/, '')
        return `${lead}${clean},${end}`
      },
    )
  }

  // Everything after the closing (typically a duplicated name added by the AI)
  // is discarded; the app draws the signature and the typed name itself.
  const closingMatch = CLOSING_RE.exec(body)
  const closingIncluded = closingMatch !== null
  const closingPhrase = closingMatch ? closingMatch[0].trim() : 'Mit freundlichen Grüßen'
  if (closingMatch) {
    body = body.slice(0, closingMatch.index).trim()
  }

  // Guarantee that the personal sentence from the company data appears in the
  // letter even if the AI omitted or paraphrased the placeholder.
  const personalText = personal.trim()
  if (personalText && !normaliseForCompare(body).includes(normaliseForCompare(personalText))) {
    body = body ? `${body}\n\n${personalText}` : personalText
  }
  if (!body) body = personalText

  body = body ? `${body}\n\n${closingPhrase}` : closingPhrase

  void date
  return { paragraphs: splitParagraphs(body), salutation, closingIncluded }
}

function drawRightAligned(
  page: PDFPage,
  text: string,
  font: PDFFont,
  size: number,
  y: number,
  color: RGB,
) {
  if (!text) return
  const width = font.widthOfTextAtSize(text, size)
  page.drawText(text, { x: PAGE_WIDTH - MARGIN_RIGHT - width, y, size, font, color })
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

export async function generateLetterPdf(input: LetterInput): Promise<LetterResult> {
  const { profile, company, masterLetter, anlagen, signatureDataUrl, date } = input
  const senderAlign: SenderAlign = input.senderAlign === 'right' ? 'right' : 'left'
  const fonts = await loadFontBytes()

  const pdfDoc = await PDFDocument.create()
  pdfDoc.registerFontkit(fontkit)
  const regular = await pdfDoc.embedFont(fonts.regular, { subset: true })
  const bold = await pdfDoc.embedFont(fonts.bold, { subset: true })

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])

  // Sender block: dark, 10 pt, top-left by default (right-aligned is optional).
  const senderMaxWidth = (senderAlign === 'right' ? 95 : 110) * MM
  const senderLines = [
    profile.fullName,
    profile.street,
    formatPostcodeCity(profile.plzCity),
    profile.phone ? `Tel.: ${profile.phone}` : '',
    profile.email,
  ]
    .map((line) => line.trim())
    .filter(Boolean)
  const wrappedSenderLines = senderLines.flatMap((line) =>
    wrapText(line, regular, SENDER_SIZE, senderMaxWidth),
  )

  let senderY = PAGE_HEIGHT - MARGIN_TOP
  for (const line of wrappedSenderLines) {
    if (senderAlign === 'right') {
      drawRightAligned(page, line, regular, SENDER_SIZE, senderY, INK)
    } else {
      page.drawText(line, {
        x: MARGIN_LEFT,
        y: senderY,
        size: SENDER_SIZE,
        font: regular,
        color: INK,
      })
    }
    senderY -= SENDER_LEADING
  }

  // Recipient block: company, contact ("z. Hd." or Personalabteilung), street, postcode/city.
  const contact = (company.ansprechpartner ?? '').trim()
  const hasContact =
    contact.length > 0 && !/^(unbekannt|unknown|n\/?a\.?|keine angabe)$/i.test(contact)
  const recipientLines = [
    company.firma?.trim(),
    hasContact ? `z. Hd. ${contact}` : 'Personalabteilung',
    company.strasse?.trim(),
    formatPostcodeCity(company.plzOrt),
  ].filter((line): line is string => Boolean(line && line.trim()))

  const recipientTop = Math.min(RECIPIENT_TOP, senderY - 8)
  let recipientY = recipientTop
  for (const line of recipientLines) {
    page.drawText(line, {
      x: MARGIN_LEFT,
      y: recipientY,
      size: RECIPIENT_SIZE,
      font: regular,
      color: INK,
    })
    recipientY -= RECIPIENT_LEADING
  }

  const place = profile.ort?.trim() || cityFromPlzCity(profile.plzCity)
  const dateText = formatPlaceDate(place, date ?? new Date())
  const dateY = recipientY - 16
  drawRightAligned(page, dateText, regular, 10.5, dateY, INK)

  const subjectBase = company.ausbildungsberuf?.trim()
  const subject = subjectBase
    ? `Bewerbung um einen Ausbildungsplatz als ${subjectBase}${
        company.beginn?.trim() ? ` ab ${company.beginn.trim()}` : ''
      }`
    : 'Bewerbung um einen Ausbildungsplatz'
  const subjectLines = wrapText(subject, bold, 12, CONTENT_WIDTH)
  let subjectY = dateY - 30
  for (const line of subjectLines) {
    page.drawText(line, {
      x: MARGIN_LEFT,
      y: subjectY,
      size: 12,
      font: bold,
      color: INK,
    })
    subjectY -= 16
  }

  let y = subjectY - 10
  const { paragraphs } = prepareBodyText(masterLetter, company, date ?? new Date())

  const newPage = () => {
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    y = PAGE_HEIGHT - MARGIN_TOP
  }

  for (const paragraph of paragraphs) {
    const lines = wrapText(paragraph, regular, BODY_SIZE, CONTENT_WIDTH)
    for (const line of lines) {
      if (y < MARGIN_BOTTOM + BODY_LEADING) newPage()
      page.drawText(line, {
        x: MARGIN_LEFT,
        y,
        size: BODY_SIZE,
        font: regular,
        color: INK,
      })
      y -= BODY_LEADING
    }
    y -= PARAGRAPH_GAP
  }

  // Signature space: ~3 empty lines after the closing, then the name exactly once.
  const signatureSpace = SIGNATURE_LINES * BODY_LEADING
  let nameY = y - signatureSpace + BODY_LEADING
  if (nameY - 24 < MARGIN_BOTTOM) {
    newPage()
    nameY = y - signatureSpace
  }

  const signature = signatureDataUrl ? dataUrlToBytes(signatureDataUrl) : null
  if (signature) {
    try {
      const image = signature.mime.includes('png')
        ? await pdfDoc.embedPng(signature.bytes)
        : await pdfDoc.embedJpg(signature.bytes)
      const maxWidth = 55 * MM
      const maxHeight = Math.max(24, signatureSpace - 12)
      const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1)
      page.drawImage(image, {
        x: MARGIN_LEFT,
        y: nameY + 8,
        width: image.width * scale,
        height: image.height * scale,
      })
    } catch {
      /* A broken signature must never prevent the letter from being generated. */
    }
  }

  const profileName = profile.fullName?.trim() ?? ''
  if (profileName) {
    page.drawText(profileName, {
      x: MARGIN_LEFT,
      y: nameY,
      size: BODY_SIZE,
      font: regular,
      color: INK,
    })
  }
  y = nameY - 30

  const anlagenItems = (anlagen ?? '')
    .split(/[\n,;]/)
    .map((item) => item.trim())
    .filter(Boolean)
  if (anlagenItems.length > 0) {
    if (y - 30 < MARGIN_BOTTOM) newPage()
    const anlagenText = `Anlagen: ${anlagenItems.join(', ')}`
    const lines = wrapText(anlagenText, regular, BODY_SIZE, CONTENT_WIDTH)
    for (const line of lines) {
      if (y < MARGIN_BOTTOM) newPage()
      page.drawText(line, {
        x: MARGIN_LEFT,
        y,
        size: BODY_SIZE,
        font: regular,
        color: INK,
      })
      y -= BODY_LEADING
    }
  }

  const bytes = await pdfDoc.save()
  const pageCount = pdfDoc.getPageCount()
  return { bytes, pageCount, overflowed: pageCount > 1 }
}
