function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * Formats a date as a German date (DD.MM.YYYY) using local time.
 * Invalid dates fall back to an empty string.
 */
export function formatGermanDate(date: Date = new Date()): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`
}

/** Local ISO date (YYYY-MM-DD), safe for <input type="date"> values. */
export function toLocalIsoDate(date: Date = new Date()): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Renders "Ort, DD.MM.YYYY" or just the date when no place is given. */
export function formatPlaceDate(place: string, date: Date = new Date()): string {
  const formatted = formatGermanDate(date)
  const cleanPlace = place.trim()
  if (!cleanPlace) return formatted
  return `${cleanPlace}, ${formatted}`
}

/** Human readable byte size, e.g. 1.4 MB. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '–'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(digits).replace('.', ',')} ${units[unit]}`
}
