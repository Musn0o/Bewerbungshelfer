export const PLACEHOLDERS = [
  '{{FIRMA}}',
  '{{ANSPRECHPARTNER_ANREDE}}',
  '{{AUSBILDUNGSBERUF}}',
  '{{BEGINN}}',
  '{{PERSOENLICHER_SATZ}}',
] as const

export type Placeholder = (typeof PLACEHOLDERS)[number]

export const PLACEHOLDER_KEYS = PLACEHOLDERS.map((placeholder) =>
  placeholder.replace(/[{}]/g, ''),
)

export interface PlaceholderValues {
  FIRMA: string
  ANSPRECHPARTNER_ANREDE: string
  AUSBILDUNGSBERUF: string
  BEGINN: string
  PERSOENLICHER_SATZ: string
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Returns placeholders that are missing from the text (exact set). */
export function findMissingPlaceholders(text: string): Placeholder[] {
  const source = text ?? ''
  return PLACEHOLDERS.filter((placeholder) => {
    const key = placeholder.replace(/[{}]/g, '')
    // Accept case differences and optional spaces inside the braces.
    const regex = new RegExp(`\\{\\{\\s*${escapeRegExp(key)}\\s*\\}\\}`, 'i')
    return !regex.test(source)
  })
}

/** Case-insensitive, whitespace-tolerant replacement of all placeholders. */
export function replacePlaceholders(text: string, values: PlaceholderValues): string {
  let result = text ?? ''
  for (const key of PLACEHOLDER_KEYS) {
    const replacement = values[key as keyof PlaceholderValues] ?? ''
    const regex = new RegExp(`\\{\\{\\s*${escapeRegExp(key)}\\s*\\}\\}`, 'gi')
    result = result.replace(regex, replacement)
  }
  return result
}

/** Removes any placeholder that was not supplied so the PDF never shows raw braces. */
export function stripUnknownPlaceholders(text: string): string {
  return (text ?? '').replace(/\{\{\s*[A-Za-zÄÖÜäöüß0-9_]+\s*\}\}/g, '')
}
