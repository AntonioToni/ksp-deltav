import { describe, expect, it } from 'vitest'
import { celestialBodyImage } from './celestialBodyImages'
import { builtInConfigurations, primaryPlanetPacks } from './planetPacks'

describe('celestial body portraits', () => {
  it.each(primaryPlanetPacks)('resolves a distinct image for every $name body', pack => {
    const images = pack.bodies.map(body => celestialBodyImage(pack.id, body.id))
    expect(images).toEqual(pack.bodies.map(body => expect.stringMatching(new RegExp(`/${body.id.split(':')[1]}[.-]`))))
    expect(new Set(images).size).toBe(pack.bodies.length)
  })

  it('reuses Stock Eeloo in OPM despite its different orbital parent', () => {
    const stock = celestialBodyImage('stock', 'stock:eeloo')
    expect(stock).toBeDefined()
    expect(celestialBodyImage('opm', 'stock:eeloo')).toBe(stock)
  })

  it.each(builtInConfigurations)('uses base pack images and Kcalbeloh markers in $pack.name', ({ pack, basePackId }) => {
    for (const body of pack.bodies) {
      const expected = body.id.startsWith('kcalbeloh:') ? undefined : celestialBodyImage(basePackId, body.id)
      expect(celestialBodyImage(pack.id, body.id)).toBe(expected)
    }
  })

  it('rejects custom packs, mismatched systems and unresolved IDs', () => {
    expect(celestialBodyImage('custom', 'stock:kerbin')).toBeUndefined()
    expect(celestialBodyImage('custom', 'rss:earth')).toBeUndefined()
    expect(celestialBodyImage('stock', 'rss:earth')).toBeUndefined()
    expect(celestialBodyImage('rss', 'stock:kerbin')).toBeUndefined()
    expect(celestialBodyImage('stock', 'opm:plock')).toBeUndefined()
    expect(celestialBodyImage('stock', 'kerbin')).toBeUndefined()
    expect(celestialBodyImage('stock', 'stock:unknown')).toBeUndefined()
    expect(celestialBodyImage('stock', 'stock:kerbin:orbit')).toBeUndefined()
  })
})
