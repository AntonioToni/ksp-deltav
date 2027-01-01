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

function compose({ phone, slide }) {
  const update = slide.startsWith('update')
  const [w,h] = update ? phone ? [134,84] : [222,104] : phone ? [342,502] : [800,394]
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
  switch(slide) {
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
for (const phone of [false,true]) {
  for (const slide of ['welcome','route','network','signals','comms','timeline','schedule','inspect','finish','update-1','update-2','update-3']) {
    const data = await page.evaluate(compose, { phone, slide })
    await writeFile(join(out,(phone?'phone-':'desktop-')+slide+'.webp'),Buffer.from(data,'base64'))
  }
}
await browser.close()
