/* eslint-disable */
// Generates the manual-testing PDFs and PNGs in /samples.
// Run with: node scripts/generate-samples.cjs
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const crypto = require('node:crypto')
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib')

const root = path.join(__dirname, '..', 'samples')
fs.mkdirSync(root, { recursive: true })

const A4 = [595.28, 841.89]

async function makePdf(filename, title, sections, mtime) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(title)
  pdf.setCreator('Bewerbungshelfer sample data')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const page = pdf.addPage(A4)
  const left = 56
  const width = A4[0] - left * 2
  let y = A4[1] - 70

  page.drawText(title, { x: left, y, size: 20, font: bold, color: rgb(0.06, 0.36, 0.33) })
  y -= 12
  page.drawLine({ start: { x: left, y }, end: { x: A4[0] - left, y }, thickness: 1.5, color: rgb(0.06, 0.36, 0.33) })
  y -= 30

  for (const section of sections) {
    if (section.heading) {
      page.drawText(section.heading, { x: left, y, size: 13, font: bold, color: rgb(0.1, 0.1, 0.1) })
      y -= 20
    }
    for (const line of section.lines) {
      const words = line.split(' ')
      let current = ''
      const lines = []
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word
        if (font.widthOfTextAtSize(candidate, 11) <= width) current = candidate
        else {
          if (current) lines.push(current)
          current = word
        }
      }
      if (current) lines.push(current)
      for (const wrapped of lines) {
        if (y < 70) break
        page.drawText(wrapped, { x: left, y, size: 11, font, color: rgb(0.15, 0.15, 0.15) })
        y -= 16
      }
      y -= 2
    }
    y -= 14
  }

  page.drawText('Beispieldatei – keine echten Bewerbungsdaten.', {
    x: left,
    y: 45,
    size: 9,
    font,
    color: rgb(0.55, 0.55, 0.55),
  })

  const bytes = await pdf.save()
  const target = path.join(root, filename)
  fs.writeFileSync(target, bytes)
  if (mtime) fs.utimesSync(target, mtime, mtime)
  console.log('wrote', filename)
}

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([length, typeBuf, data, crc])
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function makePhoto() {
  const width = 900
  const height = 640
  const rgba = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const t = x / width
      const u = y / height
      rgba[i] = Math.round(20 + 60 * t + 30 * u)
      rgba[i + 1] = Math.round(90 + 100 * u)
      rgba[i + 2] = Math.round(120 + 90 * (1 - t))
      rgba[i + 3] = 255
    }
  }
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const i = (Math.floor(y) * width + Math.floor(x)) * 4
    rgba[i] = r
    rgba[i + 1] = g
    rgba[i + 2] = b
    rgba[i + 3] = a
  }
  const circle = (cx, cy, radius, r, g, b) => {
    for (let y = cy - radius; y <= cy + radius; y += 1) {
      for (let x = cx - radius; x <= cx + radius; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) set(x, y, r, g, b)
      }
    }
  }
  circle(710, 150, 70, 250, 220, 120)
  for (let y = 260; y < 520; y += 1) {
    for (let x = 80; x < 520; x += 1) {
      const i = (y * width + x) * 4
      rgba[i] = 245
      rgba[i + 1] = 248
      rgba[i + 2] = 250
    }
  }
  for (let line = 0; line < 7; line += 1) {
    const ly = 300 + line * 26
    for (let x = 120; x < 120 + (line % 3 === 0 ? 320 : 240); x += 1) {
      set(x, ly, 120, 140, 150)
      set(x, ly + 1, 120, 140, 150)
    }
  }
  fs.writeFileSync(path.join(root, 'Foto_Beispiel.png'), encodePng(width, height, rgba))
  console.log('wrote Foto_Beispiel.png')
}

function makeSignature() {
  const width = 640
  const height = 220
  const rgba = Buffer.alloc(width * height * 4)
  const stamp = (x, y, radius) => {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (dx * dx + dy * dy > radius * radius) continue
        const px = Math.round(x + dx)
        const py = Math.round(y + dy)
        if (px < 0 || py < 0 || px >= width || py >= height) continue
        const i = (py * width + px) * 4
        rgba[i] = 20
        rgba[i + 1] = 40
        rgba[i + 2] = 90
        rgba[i + 3] = 255
      }
    }
  }
  const stroke = (points, thickness) => {
    for (let p = 0; p < points.length - 1; p += 1) {
      const [x1, y1] = points[p]
      const [x2, y2] = points[p + 1]
      const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 1.2)
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps
        stamp(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, thickness)
      }
    }
  }
  stroke(
    [
      [70, 145],
      [95, 90],
      [120, 165],
      [150, 80],
      [175, 150],
      [205, 100],
      [235, 140],
      [270, 95],
      [305, 150],
      [340, 105],
      [375, 145],
      [410, 90],
      [450, 140],
      [495, 100],
      [540, 130],
    ],
    2.2,
  )
  stroke(
    [
      [80, 180],
      [180, 175],
      [280, 182],
      [390, 176],
      [520, 181],
    ],
    1.6,
  )
  fs.writeFileSync(path.join(root, 'Unterschrift_Beispiel.png'), encodePng(width, height, rgba))
  console.log('wrote Unterschrift_Beispiel.png')
}

function makeCompressionSample() {
  const width = 800
  const height = 800
  const rgba = crypto.randomBytes(width * height * 4)
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255
  return encodePng(width, height, rgba)
}

async function makeCompressionPdf() {
  const png = makeCompressionSample()
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const image = await pdf.embedPng(png)
  const page = pdf.addPage(A4)
  page.drawText('Komprimierungs-Beispiel (verrauscht, ca. 2,5 MB)', {
    x: 40,
    y: A4[1] - 50,
    size: 12,
    font,
    color: rgb(0.1, 0.1, 0.1),
  })
  page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 595.28 })
  const bytes = await pdf.save()
  fs.writeFileSync(path.join(root, 'Komprimierung_Beispiel.pdf'), bytes)
  console.log('wrote Komprimierung_Beispiel.pdf', (bytes.length / 1024 / 1024).toFixed(2), 'MB')
}

async function main() {
  await makePdf(
    'Anschreiben_Beispiel.pdf',
    'Anschreiben (Beispiel)',
    [
      {
        lines: [
          'Max Mustermann',
          'Musterstraße 12 · 10115 Berlin',
          'Telefon: +49 170 0000000 · E-Mail: max@example.com',
          '',
          'Pflegeklinik Sonnenschein GmbH',
          'Sonnenallee 12',
          '12045 Berlin',
          '',
          'Berlin, den 06.12.2026',
          '',
          'Bewerbung um einen Ausbildungsplatz als Pflegefachfrau ab 01.09.2026',
        ],
      },
      {
        heading: 'Sehr geehrte Frau Schmidt,',
        lines: [
          'mit großem Interesse habe ich gelesen, dass die Pflegeklinik Sonnenschein eine Ausbildung als Pflegefachfrau anbietet. Die Verbindung von menschlicher Nähe und moderner Pflege spricht mich besonders an.',
          'Gerne bringe ich Zuverlässigkeit, Freundlichkeit und Lernbereitschaft in Ihr Team ein. Über ein persönliches Gespräch freue ich mich sehr.',
          'Mit freundlichen Grüßen',
          '',
          'Max Mustermann',
          '',
          'Anlagen: Lebenslauf, Zeugnisse',
        ],
      },
    ],
    new Date('2026-12-01T10:00:00Z'),
  )

  await makePdf(
    'Lebenslauf_Beispiel.pdf',
    'Lebenslauf (Beispiel)',
    [
      {
        heading: 'Persönliche Daten',
        lines: ['Max Mustermann', 'Musterstraße 12, 10115 Berlin', 'Geboren am 01.01.2000 in Berlin'],
      },
      {
        heading: 'Schulbildung',
        lines: [
          '2023–2026: Integrierte Sekundarschule Berlin, Abschluss MSA',
          '2017–2023: Grundschule am Park, Berlin',
        ],
      },
      {
        heading: 'Praktika',
        lines: [
          '2025: Schülerpraktikum, Seniorenwohnheim am Park, Berlin',
          '2024: Ferienjob, Bäckerei Krüger, Berlin',
        ],
      },
      {
        heading: 'Kenntnisse',
        lines: ['Deutsch (Muttersprache), Englisch (B1), Türkisch (B2)', 'Grundkenntnisse in Word und Excel'],
      },
    ],
    new Date('2026-11-20T10:00:00Z'),
  )

  await makePdf(
    'Zeugnis_Beispiel.pdf',
    'Zeugnis (Beispiel)',
    [
      {
        heading: 'Integrierte Sekundarschule Berlin',
        lines: [
          'Zeugnis des Mittleren Schulabschlusses',
          'Max Mustermann, geboren am 14.03.2007',
          'Leistungen: Deutsch 2, Englisch 2, Mathematik 2, Biologie 1, Geschichte 2',
          'Fehlzeiten: 4 Tage entschuldigt, 0 Tage unentschuldigt',
          'Bemerkungen: Max zeigt ein freundliches und hilfsbereites Verhalten.',
        ],
      },
    ],
    new Date('2025-07-10T10:00:00Z'),
  )

  await makePdf(
    'Praktikumsbescheinigung_Beispiel.pdf',
    'Praktikumsbescheinigung (Beispiel)',
    [
      {
        heading: 'Seniorenwohnheim am Park',
        lines: [
          'Hiermit bestätigen wir, dass Max Mustermann vom 03.02.2025 bis 28.02.2025 ein Schülerpraktikum absolviert hat.',
          'Sie war zuverlässig, freundlich und zeigte großes Interesse an der Pflege und Betreuung.',
        ],
      },
    ],
    new Date('2025-03-05T10:00:00Z'),
  )

  makePhoto()
  makeSignature()
  await makeCompressionPdf()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
