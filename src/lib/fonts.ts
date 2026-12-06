import fontkit from '@pdf-lib/fontkit'
import regularUrl from '../assets/fonts/LiberationSans-Regular.ttf?url'
import boldUrl from '../assets/fonts/LiberationSans-Bold.ttf?url'

export interface FontBytes {
  regular: Uint8Array
  bold: Uint8Array
}

let cache: Promise<FontBytes> | null = null

async function fetchFont(url: string): Promise<Uint8Array> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Font could not be loaded (${response.status})`)
  return new Uint8Array(await response.arrayBuffer())
}

export function loadFontBytes(): Promise<FontBytes> {
  if (!cache) {
    cache = Promise.all([fetchFont(regularUrl), fetchFont(boldUrl)])
      .then(([regular, bold]) => ({ regular, bold }))
      .catch((error) => {
        cache = null
        throw error
      })
  }
  return cache
}

export { fontkit }
