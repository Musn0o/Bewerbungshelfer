import { describe, expect, it } from 'vitest'
import { cityFromPlzCity, formatPostcodeCity, splitPostcodeCity } from '../types'

describe('postcode and city formatting', () => {
  it('keeps the German postcode-first order', () => {
    expect(formatPostcodeCity('10115 Berlin')).toBe('10115 Berlin')
    expect(splitPostcodeCity('10115 Berlin')).toEqual({ postcode: '10115', city: 'Berlin' })
  })

  it('swaps city-first input into postcode-first order', () => {
    expect(formatPostcodeCity('Berlin 10115')).toBe('10115 Berlin')
    expect(splitPostcodeCity('Berlin 10115')).toEqual({ postcode: '10115', city: 'Berlin' })
  })

  it('handles a city without a postcode', () => {
    expect(formatPostcodeCity('Berlin')).toBe('Berlin')
    expect(splitPostcodeCity('Berlin')).toEqual({ postcode: '', city: 'Berlin' })
  })

  it('extracts the city for the date line', () => {
    expect(cityFromPlzCity('80331 München')).toBe('München')
    expect(cityFromPlzCity('München 80331')).toBe('München')
    expect(cityFromPlzCity('')).toBe('')
  })
})
