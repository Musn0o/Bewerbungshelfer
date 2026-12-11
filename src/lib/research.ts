import { type CompanyData } from './types'

export const MAX_RESEARCH_COMPANIES = 50
export const RESEARCH_BATCH_SIZE = 10

export function splitResearchBatches(
  lines: string[],
  batchSize = RESEARCH_BATCH_SIZE,
): string[][] {
  if (batchSize <= 0) return []
  const batches: string[][] = []
  for (let index = 0; index < lines.length; index += batchSize) {
    batches.push(lines.slice(index, index + batchSize))
  }
  return batches
}

export function normalizedCompanyName(name: string): string {
  return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

export interface MergeCompanyResult {
  companies: CompanyData[]
  added: number
  skipped: number
}

export function mergeCompanyResults(
  existing: CompanyData[],
  incoming: CompanyData[],
  limit = MAX_RESEARCH_COMPANIES,
): MergeCompanyResult {
  const companies = [...existing]
  const seen = new Set(
    companies.map((company) => normalizedCompanyName(company.firma)).filter(Boolean),
  )
  let added = 0
  let skipped = 0

  for (const company of incoming) {
    const key = normalizedCompanyName(company.firma)
    if (!key || seen.has(key) || companies.length >= limit) {
      skipped += 1
      continue
    }
    companies.push(company)
    seen.add(key)
    added += 1
  }

  return { companies, added, skipped }
}
