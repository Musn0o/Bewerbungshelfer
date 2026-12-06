import { TrackerEntry } from './types'

function escapeCell(value: string): string {
  const clean = (value ?? '').replace(/\r?\n/g, ' ')
  if (/[";,\n]/.test(clean)) return `"${clean.replace(/"/g, '""')}"`
  return clean
}

export function trackerToCsv(entries: TrackerEntry[]): string {
  const header = ['Firma', 'Beruf', 'Datum', 'Status', 'Link', 'Notizen']
  const rows = entries.map((entry) => [
    entry.firma,
    entry.beruf,
    entry.datum,
    entry.status,
    entry.link,
    entry.notes,
  ])
  const lines = [header, ...rows].map((row) => row.map(escapeCell).join(';'))
  // BOM so Excel opens UTF-8 correctly.
  return `\uFEFF${lines.join('\r\n')}`
}
