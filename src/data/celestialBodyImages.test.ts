import { describe, expect, it } from 'vitest'
import { celestialBodyImage } from './celestialBodyImages'
import { stockPack } from './stock'

describe('celestial body portraits', () => {
  it('resolves a distinct image for every Stock body, including Kerbol', () => {
    const images = stockPack.bodies.map(body => celestialBodyImage(stockPack.id, body.id))
    expect(images).toHaveLength(17)
    expect(images).toEqual(stockPack.bodies.map(body => expect.stringMatching(new RegExp(`/${body.id.split(':')[1]}[.-]`))))
    expect(new Set(images).size).toBe(17)
  })

  it('does not apply Stock artwork to other systems or unresolved body IDs', () => {
    for (const pack of ['opm', 'rss', 'stock-kcalbeloh', 'opm-kcalbeloh', 'custom']) {
      expect(celestialBodyImage(pack, 'stock:kerbin')).toBeUndefined()
    }
    expect(celestialBodyImage('stock', 'rss:earth')).toBeUndefined()
    expect(celestialBodyImage('stock', 'kerbin')).toBeUndefined()
    expect(celestialBodyImage('stock', 'stock:unknown')).toBeUndefined()
  })
})
