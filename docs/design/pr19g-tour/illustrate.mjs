// Use the 3× frames.mjs --detail captures. The historical 1× composer stays independent.
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const raw = process.argv[2]
const out = join(import.meta.dirname, 'art')
await mkdir(out, { recursive:true })
const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium' })
const page = await browser.newPage()
const bytes = async path => (await readFile(path)).toString('base64')
const source = {}
for (const name of await readdir(raw)) {
  if (/^(desktop|phone)-\w+\.png$/.test(name)) source[name.slice(0,-4)] = 'data:image/png;base64,' + await bytes(join(raw,name))
}
for (const name of ['kerbin','mun','duna']) {
  source[name] = 'data:image/webp;base64,' + await bytes('src/data/body-portraits/stock/'+name+'-portrait.webp')
}
await page.evaluate(async ({ source, font }) => {
  const face = new FontFace('Roboto', 'url(data:font/woff2;base64,'+font+')')
  document.fonts.add(await face.load())
  window.images = {}
  for (const [name, url] of Object.entries(source)) {
    const img = new Image()
    img.src = url
    await img.decode()
    window.images[name] = img
  }
}, { source, font: await bytes('node_modules/@fontsource/roboto/files/roboto-latin-500-normal.woff2') })

function compose({ phone, slide, calendar }) {
  const update = slide.startsWith('update')
  const [w,h] = update ? phone ? [134,84] : [222,104] : phone ? [342,502] : calendar ? [1000,404] : [800,394]
  const canvas = document.createElement('canvas')
  canvas.width = w*2
  canvas.height = h*2
  const c = canvas.getContext('2d')
  c.scale(2,2)
  c.imageSmoothingQuality = 'high'
  const night = '#080f21', sky = '#96dafa', gold = '#ffcc84'
  c.fillStyle = night
  c.fillRect(0,0,w,h)
  function crop(key,sx,sy,sw,sh,x,y,width,r=10) {
    const src = window.images[key.replace(/^d:/,'desktop-').replace(/^p:/,'phone-')]
    const height = width * sh/sw
    if (!src || (sx+sw)*3>src.width || (sy+sh)*3>src.height || x+width>w+.01 || y+height>h+.01) throw Error(slide+' '+key)
    c.save()
    c.beginPath()
    c.roundRect(x,y,width,height,r)
    c.clip()
    c.drawImage(src,sx*3,sy*3,sw*3,sh*3,x,y,width,height)
    c.restore()
    if (r) {
      c.strokeStyle = '#364861'
      c.lineWidth = 1
      c.stroke()
    }
  }
  function text(label,x,y,size=17,color=sky) {
    c.font = size+'px Roboto'
    c.fillStyle = color
    c.fillText(label,x,y)
  }
  function planet(name,x,y,d) {
    const g = c.createRadialGradient(x,y,d*.39,x,y,d*.66)
    g.addColorStop(0, name==='duna' ? '#ce582e44' : '#7094c644')
    g.addColorStop(1,'#080f2100')
    c.fillStyle = g
    c.fillRect(x-d*.66,y-d*.66,d*1.32,d*1.32)
    c.drawImage(window.images[name],x-d/2,y-d/2,d,d)
  }
  // An unboxed instruction in the gutter. Neither endpoint covers the example.
  function arrow(x,y,down=phone) {
    c.save()
    c.translate(x,y)
    if (down) c.rotate(Math.PI/2)
    c.strokeStyle=gold
    c.lineWidth=2.5
    c.lineJoin=c.lineCap='round'
    c.stroke(new Path2D('M-10 0H10 M3 -7L10 0L3 7'))
    c.restore()
  }
  const nav = (key,y) => phone
    ? crop('p:'+key,0,794,390,50,8,y,326,7)
    : crop('d:'+key,458,0,488,52,109,y,582)
  if (calendar) {
    // All coordinates are CSS pixels on the recorded 3× frames. Old phone
    // art can be shared as-is. Reframe the desktop examples for the wider slot.
    const top = key => crop('d:'+key,458,0,488,52,189,9,622)
    function leader(path) {
      c.save()
      c.strokeStyle = gold
      c.lineWidth = 1.8
      c.setLineDash([5,4])
      c.stroke(new Path2D(path))
      c.restore()
    }
    switch (slide) {
      case 'welcome':
        crop('d:path',230,178,450,552,371,81,257,0)
        planet('duna',235,179,220)
        text('To Duna',182,317,30,gold)
        planet('mun',342,358,77)
        text('Via Mun',212,366,21,'#ade5d6')
        planet('kerbin',722,320,155)
        text('From Kerbin',814,330,21)
        top('mission')
        break
      case 'route':
        top('mission')
        crop('p:mission',5,614,380,54,30,118,445)
        crop('p:stops',12,277,366,151,30,202,445)
        arrow(504,235)
        crop('p:mission',4,669,382,102,536,121,434)
        crop('p:maneuvers',0,751,390,42,536,252,434)
        crop('p:maneuvers',0,493,390,34,536,314,434)
        break
      case 'network':
        top('network')
        crop('p:network',87,240,218,200,70,88,335)
        arrow(451,236)
        crop('p:schedule',10,111,370,125,496,151,472)
        break
      case 'signals':
        top('signals')
        crop('p:signals',19,160,343,224,25,90,449)
        arrow(502,231)
        crop('p:results',4,49,382,169,533,140,445)
        break
      case 'selected':
        if (phone) {
          crop('p:selected',0,102,390,599,11,5,320)
        } else {
          // Just the actual chart and its adjoining inspector. No signal result.
          crop('d:selected',0,115,1440,552,4,12,992)
          // Stop at the actual legend edge (the next panel starts below it).
          c.fillStyle = night
          c.fillRect(4,381,733,23)
          c.save()
          c.translate(936,117)
          c.rotate(Math.PI)
          arrow(0,0,false)
          c.restore()
        }
        break
      case 'overview':
        if (phone) {
          crop('p:agenda',0,47,390,477,6,9,330)
          nav('event',449)
        } else {
          text('Timeline    /    Red Horizon',12,29,19)
          text('12 min overlap',853,29,17,gold)
          crop('d:close',0,161,1120,402,4,43,992,6)
        }
        break
      case 'connect':
        if (phone) {
          crop('p:review',5,20,184,39,9,10,186)
          crop('p:review',5,243,345,51,9,59,324)
          crop('p:review',5,406,345,51,9,114,324)
          text('Deployment + Signals',12,186,16)
          arrow(22,212)
          text('Schedule releases',44,218,16,gold)
          crop('p:agenda',0,281,390,82,8,237,326)
          arrow(171,325)
          text('Inspect Signals   ·   Read-only',12,362,16,gold)
          crop('p:inspection',7,104,200,48,8,376,193)
          crop('p:inspection',7,207,146,49,8,432,156)
          crop('p:inspection',7,260,106,52,210,384,124)
        } else {
          top('event')
          text('Deployment + Signals',21,122,20)
          crop('p:review',5,20,184,39,18,146,209)
          crop('p:review',5,243,345,51,18,204,315)
          crop('p:review',5,406,345,51,18,264,315)
          arrow(357,236)
          text('Schedule releases',385,122,20)
          crop('p:agenda',0,281,390,82,381,159,320)
          crop('p:event',8,460,258,58,381,246,273)
          arrow(725,236)
          text('Read-only check',754,122,20,gold)
          crop('p:inspection',7,104,201,49,750,145,221)
          crop('p:inspection',8,206,214,106,750,213,229)
        }
        break
      case 'inset':
        if (phone) {
          text('Agenda    /    Red Horizon',9,28)
          crop('p:agenda',0,237,390,287,8,44,326)
          leader('M318 123 H338 V301 H305')
          text('Release 1   ·   Inspect Signals',10,311,16,gold)
          crop('p:inspection',7,104,200,48,8,330,203)
          crop('p:inspection',7,207,146,49,8,395,163)
          crop('p:inspection',7,260,106,52,214,337,119)
          nav('event',453)
        } else {
          crop('d:close',0,212,1120,351,4,5,992,6)
          leader('M288 90 V269 L279 280 V350 H321')
          text('Release 1',337,348,18,gold)
          text('Inspect Signals',337,373,18,sky)
          crop('p:inspection',7,104,201,49,512,328,241)
          crop('p:inspection',7,260,106,52,782,328,125)
        }
        break
      case 'finish':
        top('bodies')
        crop('d:bodies',4,57,337,233,54,92,435)
        crop('d:bodies',1195,0,192,52,556,94,351)
        crop('p:bodies',8,116,250,116,556,210,366)
        break
      case 'update-4':
        if (phone) {
          crop('p:actions',10,456,181,54,0,0,134,0)
          crop('p:actions',10,584,181,48,0,43,134,0)
        }
        else {
          crop('d:actions',254,214,220,63,0,0,222,0)
          crop('d:actions',254,369,220,39,0,64,222,0)
        }
        break
      default: throw Error(slide)
    }
  } else switch(slide) {
    case 'welcome':
      if (phone) {
        crop('p:path',45,145,164,293,150,73.5,172.2,0)
        planet('duna',77,105,143)
        text('To Duna',36,201,23,gold)
        planet('mun',139,353,66)
        text('Via Mun',26,359,17,'#ade5d6')
        planet('kerbin',295,408,76)
        text('From Kerbin',155,414,16)
        nav('mission',454)
      } else {
        crop('d:path',230,178,450,552,270,77.76,252,0)
        planet('duna',158,175,196)
        text('To Duna',104,301,30,gold)
        planet('mun',235,348,72)
        text('Via Mun',112,355,20,'#ade5d6')
        planet('kerbin',606,307,142)
        text('From Kerbin',684,316,18)
        nav('mission',8)
      }
      break
    case 'route':
      if (phone) {
        crop('p:mission',5,614,380,54,8,14,326)
        crop('p:stops',12,277,366,151,8,77,326)
        arrow(171,231)
        crop('p:mission',4,669,382,102,8,251,326)
        crop('p:maneuvers',0,751,390,42,8,355,326)
        nav('mission',443)
      } else {
        nav('mission',14)
        crop('p:mission',5,614,380,54,19,114,366)
        crop('p:stops',12,277,366,151,19,184,366)
        arrow(410,225)
        crop('p:mission',4,669,382,102,436,115,346)
        crop('p:maneuvers',0,751,390,42,436,220,346)
        crop('p:maneuvers',0,493,390,34,436,271,346)
      }
      break
    case 'network':
      if (phone) {
        text('Network & Deployment',14,30)
        crop('p:network',87,240,218,200,53,43,236)
        arrow(171,278)
        crop('p:schedule',10,111,370,125,8,300,326)
        crop('p:deployment',0,749,390,95,8,417,326,6)
      } else {
        nav('network',13)
        crop('p:network',87,240,218,200,47,95,302)
        arrow(383,232)
        crop('p:schedule',10,111,370,125,416,164,370)
      }
      break
    case 'signals':
      if (phone) {
        crop('p:signals',19,160,343,224,8,13,326)
        arrow(171,245)
        crop('p:results',4,49,382,169,8,267,326)
        crop('p:results',0,749,390,95,8,417,326,6)
      } else {
        nav('signals',13)
        crop('p:signals',25,160,270,204,22,101,346)
        arrow(392,232)
        crop('p:results',4,49,382,169,418,151,364)
      }
      break
    case 'comms':
      if (phone) {
        text('Network & Deployment',12,33)
        crop('p:network',87,240,218,200,8,55,145)
        crop('p:schedule',14,170,155,56,162,94,172)
        text('Signals',12,252)
        crop('p:signals',42,161,124,141,8,274,131)
        crop('p:results',5,83,229,29,148,274,186)
        crop('p:results',4,138,193,80,148,308,186)
        nav('results',449)
      } else {
        text('Network & Deployment',32,40,20)
        crop('p:network',87,240,218,200,34,65,215)
        crop('p:schedule',14,170,155,56,38,280,207)
        text('Signals',376,40,20)
        crop('p:signals',33,154,144,157,376,65,199)
        crop('p:results',4,138,193,80,592,132,187)
        crop('p:results',5,83,229,29,376,295,337)
      }
      break
    case 'timeline':
    case 'schedule':
    case 'inspect': {
      const both = slide === 'timeline'
      if (phone) {
        if (slide !== 'inspect') {
          crop('p:deployment',12,60,366,62,8,13,326)
          if (!both) {
            crop('p:schedule',7,73,376,161,8,82,326)
            crop('p:schedule',7,519,376,174,8,233,326)
          }
          const line = both ? 110 : 397
          if (both) text('Separate copy',12,92,15,gold)
          crop('p:schedule',4,20,182,43,8,line,169)
          crop('p:schedule',260,786,120,54,218,line-2,110)
        }
        if (slide !== 'schedule') {
          const y = both ? 181 : 18
          if (both) arrow(171,166)
          crop('p:event',0,281,390,58,8,y,326)
          crop('p:event',8,460,258,58,8,y+56,265)
          if (!both) arrow(171,155)
          const top = both ? 309 : 179
          crop('p:inspection',7,104,201,49,8,top,209)
          crop('p:inspection',7,165,107,22,8,top+58,124,5)
          crop('p:inspection',8,206,214,106,8,top+83,215)
          if (both) text('Read-only',245,top+145,15,gold)
          else {
            crop('p:inspection',7,325,366,46,8,392,326)
            nav('event',449)
          }
        } else nav('event',455)
      } else {
        nav('event',12)
        if (slide !== 'inspect') {
          crop('p:deployment',12,60,366,62,25,100,344)
          if (both) text('Separate copy',33,181,16,gold)
          else {
            crop('p:schedule',7,73,376,161,25,173,344)
            crop('p:schedule',7,519,376,174,431,114,344)
          }
          const line = both ? 205 : 296
          const x = both ? 25 : 431
          crop('p:schedule',4,20,182,43,x,line,178)
          crop('p:schedule',260,786,120,54,x+209,line-4,118)
        }
        if (slide !== 'schedule') {
          crop('p:event',0,281,390,58,25,both?275:130,344)
          arrow(399,231)
          crop('p:event',8,both?460:426,258,both?58:91,both?431:25,both?93:206,265)
          const y = both?163:92
          crop('p:inspection',7,104,201,49,431,y,226)
          crop('p:inspection',7,165,107,22,431,y+58,128,5)
          crop('p:inspection',8,206,214,106,431,y+86,245)
          if (both) text('Read-only',684,y+153,16,gold)
          else crop('p:inspection',7,325,366,46,431,319,350)
        }
      }
      break
    }
    case 'finish':
      if (phone) {
        crop('p:bodies',193,0,194,46,73,16,254)
        crop('p:search',6,51,378,108,8,99,326)
        crop('p:bodies',8,116,250,116,8,212,326)
        crop('p:bodies',22,299,222,42,8,375,250)
        nav('bodies',443)
      } else {
        nav('bodies',12)
        crop('d:bodies',4,57,337,233,22,103,377)
        crop('d:bodies',1195,0,192,52,457,111,287)
        crop('p:bodies',8,116,250,116,457,211,297)
      }
      break
    case 'update-1':
      if (phone) crop('p:network',78,794,156,50,0,20,134,0)
      else {
        crop('d:network',547,2,168,48,18,1,184,0)
        crop('d:signals',715,2,75,48,72,54,76,0)
      }
      break
    case 'update-2':
      if (phone) {
        crop('p:event',0,281,94,58,0,0,81,0)
        crop('p:event',234,795,78,49,76,48,57,0)
      }
      else crop('p:event',0,281,267,58,0,28,222,0)
      break
    case 'update-3':
      if (phone) {
        crop('p:search',5,202,113,60,0,0,91,0)
        crop('p:search',312,795,78,49,67,43,65,0)
      } else {
        crop('d:bodies',14,112,171,47,6,6,171,0)
        crop('d:bodies',13,223,105,54,7,55,93,0)
        crop('d:bodies',871,0,73,52,125,56,67,0)
      }
      break
  }
  return canvas.toDataURL('image/webp',.89).split(',')[1]
}
const calendar = process.argv.includes('--calendar')
const newScenes = ['selected','overview','connect','inset','update-4']
for (const phone of [false,true]) {
  const names = calendar
    ? phone ? newScenes : [...newScenes,'welcome','route','network','signals','finish']
    : ['welcome','route','network','signals','comms','timeline','schedule','inspect','finish','update-1','update-2','update-3']
  for (const slide of names) {
    const data = await page.evaluate(compose, { phone, slide, calendar })
    await writeFile(join(out,(phone?'phone-':calendar && slide !== 'update-4'?'desktop-wide-':'desktop-')+slide+'.webp'),Buffer.from(data,'base64'))
  }
}
await browser.close()
