// Fixed source rectangles in CSS pixels. No painted UI or recalculated results.
// Run frames.mjs first. Recheck every crop when updating the source revision.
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
  const news = slide === 'news'
  const w = phone ? 342 : 800, h = phone ? news ? 116 : 426 : news ? 122 : 380
  const canvas = document.createElement('canvas')
  canvas.width = w * 2
  canvas.height = h * 2
  const c = canvas.getContext('2d')
  c.scale(2,2)
  c.imageSmoothingQuality = 'high'
  const night = '#080f21', sky = '#92d8ff', paper = '#e6edf5'
  c.fillStyle = night
  c.fillRect(0,0,w,h)
  function box(x,y,a,b,r=10) {
    c.beginPath()
    c.roundRect(x,y,a,b,r)
  }
  function mark(x,y,a,b) {
    box(x,y,a,b)
    c.lineWidth = 2
    c.strokeStyle = '#e7bd7b'
    c.stroke()
  }
  function crop(key,sx,sy,sw,sh,x,y,width,r=10) {
    const src = window.images[key.replace(/^d:/,'desktop-').replace(/^p:/,'phone-')]
    const height = width * sh/sw
    if (!src || sx+sw>src.width || sy+sh>src.height) throw Error(key)
    c.save()
    box(x,y,width,height,r)
    c.clip()
    c.drawImage(src,sx,sy,sw,sh,x,y,width,height)
    c.restore()
    if (r) {
      c.strokeStyle = '#374961'
      c.lineWidth = 1
      c.stroke()
    }
  }
  function body(name,x,y,size) {
    c.drawImage(window.images[name],x,y,size,size)
  }
  function text(label,x,y,size=16,color=sky) {
    c.font = size+'px Roboto'
    c.fillStyle = color
    c.fillText(label,x,y)
  }
  function arrow(x,y,x2,y2) {
    c.save()
    c.translate(x,y)
    c.rotate(Math.atan2(y2-y,x2-x))
    const n = Math.hypot(x2-x,y2-y)
    c.beginPath()
    c.moveTo(0,0)
    c.lineTo(n,0)
    c.lineTo(n-6,-6)
    c.moveTo(n,0)
    c.lineTo(n-6,6)
    c.lineWidth = 2
    c.strokeStyle = sky
    c.stroke()
    c.restore()
  }
  function nav(key='mission', y=0) {
    if (phone) crop('p:'+key,0,794,390,50,0,y,342,0)
    else crop('d:'+key,444,0,516,52,101,y,598,0)
  }
  const route = () => crop('p:mission',0,610,390,164,14,235,314)
  const title = (label,x,y) => {
    body('duna',x,y,42)
    text(label,x+54,y+28,phone ? 17 : 19,paper)
  }
  switch(slide) {
    case 'news':
      if (phone) {
        crop('p:mission',0,0,390,46,0,5,342,0)
        nav('agenda',62)
      } else {
        crop('d:mission',0,0,219,52,28,2,219,0)
        crop('d:mission',1198,0,226,52,548,2,226,0)
        nav('agenda',60)
      }
      break
    case 'a-1':
      if (phone) {
        crop('p:mission',0,83,390,369,0,0,342,0)
        crop('p:mission',0,610,390,60,0,325,342,0)
        nav('mission',382)
      } else {
        crop('d:mission',76,142,672,618,0,0,410,0)
        crop('d:mission',14,807,704,70,410,40,390,0)
        crop('d:maneuvers',1067,53,373,322,410,112,390,0)
      }
      break
    case 'a-2':
      if (phone) {
        crop('p:mission',0,504,390,270,0,0,342,0)
        crop('p:maneuvers',0,493,390,179,0,245,342,0)
      } else {
        crop('d:maneuvers',0,85,1067,675,0,0,468,0)
        crop('d:maneuvers',1067,53,373,340,468,0,332,0)
        crop('d:mission',0,760,1440,140,0,302,800,0)
      }
      break
    case 'a-3':
      if (phone) {
        crop('p:deployment',14,60,362,266,3,4,240)
        crop('p:network',85,239,218,201,230,101,110)
        crop('p:signals',42,159,144,177,3,212,162)
        crop('p:results',6,49,225,91,172,226,168)
        crop('p:results',9,141,185,74,172,300,168)
        crop('p:signals',0,726,390,68,0,370,342,0)
      } else {
        crop('d:deployment',332,52,745,720,0,0,390,0)
        crop('d:signals',350,64,718,438,396,0,404,0)
        crop('d:results',1098,61,340,175,398,199,347)
      }
      break
    case 'a-4':
      if (phone) {
        crop('p:maneuvers',0,397,390,47,0,0,342,0)
        crop('p:event',0,239,390,278,0,46,342,0)
        crop('p:inspection',0,162,390,152,0,294,342,0)
      } else {
        crop('d:maneuvers',1067,53,373,45,0,0,373,0)
        crop('p:schedule',4,15,382,98,0,53,373,0)
        crop('p:agenda',0,238,390,203,0,156,373,0)
        crop('d:event',1067,117,373,183,380,0,420,0)
        crop('p:inspection',7,162,376,155,380,207,420,0)
      }
      break
    case 'a-5':
      if (phone) {
        crop('p:bodies',0,0,390,428,0,0,342,0)
        nav('bodies',382)
      } else {
        crop('d:bodies',360,0,1080,505,0,0,800,0)
      }
      break
    case 'b-1':
      if (phone) {
        crop('p:mission',19,137,208,334,0,0,212)
        body('duna',173,69,157)
        crop('p:mission',215,612,170,57,38,306,266)
        mark(39,307,264,88)
      } else {
        crop('d:mission',78,122,636,633,15,7,368)
        body('duna',513,18,231)
        crop('d:mission',374,805,349,75,404,264,372)
        mark(413,270,354,66)
        arrow(390,168,488,168)
      }
      break
    case 'b-2':
      if (phone) {
        crop('p:mission',5,611,380,55,8,18,326)
        crop('p:stops',17,344,357,82,8,78,326)
        mark(12,104,318,46)
        crop('p:mission',6,671,188,98,8,183,145)
        crop('p:mission',200,682,178,72,159,187,172)
        crop('p:mission',280,504,110,40,92,318,158)
        mark(92,318,158,58)
      } else {
        text('Add a stop',35,68,17)
        crop('d:mission',14,805,705,72,34,89,416)
        crop('p:stops',17,344,357,82,34,156,416)
        mark(37,189,409,57)
        arrow(461,196,513,196)
        text('Check the budget',541,68,17)
        crop('d:mission',720,761,408,104,34,258,386)
        crop('d:mission',1135,763,162,134,541,89,226)
        mark(546,217,175,53)
      }
      break
    case 'b-3':
      if (phone) {
        text('Network & Deployment',12,25)
        crop('p:network',94,243,210,195,8,38,163)
        crop('p:deployment',112,123,238,200,181,45,154)
        text('Signals',12,238)
        crop('p:signals',44,163,148,174,8,254,134)
        crop('p:results',1,82,233,54,150,254,184)
        crop('p:results',9,141,185,74,150,306,184)
        mark(150,306,184,74)
      } else {
        text('Network & Deployment',28,44,19)
        crop('p:network',80,240,225,199,25,66,182)
        crop('p:deployment',108,116,237,204,217,66,182)
        crop('p:deployment',18,391,353,136,25,232,374)
        text('Signals',436,44,19)
        crop('p:signals',45,158,228,163,434,66,336)
        crop('p:results',7,138,376,77,434,284,336)
        mark(438,289,162,63)
      }
      break
    case 'b-4':
      if (phone) {
        crop('p:maneuvers',0,397,390,48,9,16,324)
        mark(188,15,108,41)
        crop('p:schedule',5,20,187,42,60,60,191)
        crop('p:event',1,280,386,61,9,100,324)
        crop('p:event',7,424,272,95,9,156,324)
        mark(161,205,146,56)
        arrow(170,278,170,298)
        crop('p:inspection',6,208,268,107,34,310,264)
      } else {
        crop('d:maneuvers',1067,52,373,49,26,34,414)
        mark(255,38,136,45)
        crop('p:schedule',5,20,190,42,108,93,191)
        crop('p:event',0,280,390,60,25,146,417)
        crop('p:event',7,424,270,95,25,217,417)
        mark(222,280,187,74)
        arrow(455,252,503,252)
        crop('p:inspection',8,52,275,104,519,76,254)
        crop('p:inspection',8,206,270,107,519,183,254)
      }
      break
    case 'b-5':
      if (phone) {
        crop('p:bodies',0,0,390,46,0,23,342)
        mark(177,22,123,42)
        crop('p:bodies',10,112,292,119,15,135,312)
        crop('p:bodies',0,794,390,50,0,357,342,0)
        mark(273,357,67,43)
        arrow(304,345,267,287)
      } else {
        crop('d:bodies',479,0,465,52,24,31,465)
        crop('d:bodies',1196,0,186,52,518,23,246)
        mark(529,26,218,61)
        mark(417,32,72,51)
        crop('d:bodies',379,130,368,164,81,118,475)
        arrow(454,97,438,119)
      }
      break
    case 'c-1':
      if (phone) {
        crop('p:mission',5,139,214,318,0,4,240,0)
        body('duna',184,71,156)
        nav('mission',382)
      } else {
        nav()
        crop('d:mission',74,153,627,606,0,60,330,0)
        body('duna',495,72,296)
        text('Kerbin → Mun → Duna',335,232,16,paper)
      }
      break
    case 'c-2':
      if (phone) {
        body('kerbin',20,39,70)
        body('mun',141,49,49)
        body('duna',233,29,91)
        arrow(99,73,125,73)
        arrow(199,73,225,73)
        crop('p:stops',17,345,357,83,14,138,314)
        route()
        crop('p:mission',280,504,110,40,217,370,110)
      } else {
        body('kerbin',28,46,91)
        body('mun',183,61,62)
        body('duna',306,33,119)
        arrow(127,90,166,90)
        arrow(255,90,295,90)
        crop('p:stops',17,344,357,82,26,170,406)
        crop('d:mission',14,805,705,72,26,281,406)
        crop('d:mission',1133,763,175,134,486,50,285)
        crop('d:mission',720,761,408,104,486,273,285)
      }
      break
    case 'c-3':
      if (phone) {
        title('Network & Deployment',12,9)
        crop('p:network',84,237,224,198,12,60,151)
        crop('p:deployment',101,124,244,198,173,60,157)
        text('Signals',15,228,17,paper)
        crop('p:signals',41,164,141,167,12,246,135)
        crop('p:results',4,80,228,58,139,278,191)
        crop('p:results',10,143,182,70,139,333,191)
      } else {
        title('Network & Deployment',25,20)
        crop('p:network',88,240,214,203,22,94,184)
        crop('p:deployment',104,120,244,200,215,104,179)
        crop('p:deployment',15,470,349,56,22,286,372)
        text('Signals',433,48,19,paper)
        crop('p:signals',46,167,200,147,431,75,187)
        crop('p:results',8,142,185,73,624,117,155)
        crop('p:results',4,48,292,90,431,234,348)
      }
      break
    case 'c-4':
      if (phone) {
        title('Duna Expedition',12,10)
        crop('p:maneuvers',0,397,390,48,12,66,318)
        crop('p:schedule',4,19,182,44,12,113,147)
        crop('p:event',0,281,390,58,12,157,318)
        crop('p:event',9,424,257,93,12,211,255)
        crop('p:inspection',5,207,303,109,12,306,318)
      } else {
        title('Duna Expedition',25,22)
        crop('d:maneuvers',1067,52,373,48,23,88,387)
        crop('p:schedule',4,19,182,44,23,144,169)
        crop('p:event',0,281,390,58,23,193,387)
        crop('p:event',8,423,273,95,23,259,313)
        crop('p:inspection',1,0,388,319,438,37,342)
        arrow(415,267,431,267)
      }
      break
    case 'h-3':
      if (phone) {
        title('Network & Deployment',12,9)
        crop('p:network',90,240,219,196,12,59,146)
        crop('p:deployment',14,476,347,47,12,195,319)
        crop('p:deployment',90,120,258,205,170,59,161)
        text('Signals',15,262,17,paper)
        crop('p:signals',47,166,123,152,12,273,116)
        crop('p:results',4,80,228,58,139,278,191)
        crop('p:results',10,143,182,70,139,333,191)
        mark(139,333,191,74)
      } else {
        title('Network & Deployment',20,18)
        crop('p:network',80,240,225,199,20,73,186)
        crop('p:deployment',108,116,237,204,217,73,190)
        crop('p:deployment',15,470,349,56,20,266,387)
        text('Signals',436,46,19,paper)
        crop('p:signals',42,151,134,170,433,71,140)
        crop('p:results',4,80,228,58,580,105,202)
        crop('p:results',10,143,182,70,580,164,202)
        mark(580,164,202,78)
        crop('p:signals',5,725,380,68,433,266,349)
      }
      break
    case 'h-4':
      if (phone) {
        title('Duna Expedition',10,7)
        crop('p:maneuvers',0,397,390,47,10,57,322)
        mark(189,57,104,39)
        crop('p:schedule',4,19,182,44,10,108,161)
        crop('p:schedule',261,789,119,49,215,107,117)
        crop('p:event',0,281,390,58,10,164,322)
        crop('p:event',7,424,272,95,10,216,322)
        mark(161,266,133,54)
        crop('p:inspection',4,205,272,110,10,339,207)
        text('At release',234,385,15)
      } else {
        title('Duna Expedition',22,14)
        crop('d:maneuvers',1067,52,373,49,22,68,389)
        mark(236,70,133,45)
        crop('p:schedule',4,19,183,44,22,133,184)
        crop('p:schedule',261,789,119,49,283,131,128)
        crop('p:event',0,281,390,58,22,193,389)
        crop('p:event',7,424,276,95,22,255,318)
        mark(169,303,142,53)
        arrow(353,327,420,327)
        crop('p:inspection',1,0,388,319,438,55,342)
      }
      break
    case 'c-5':
      if (phone) {
        crop('p:bodies',0,0,390,46,0,13,342,0)
        body('duna',55,84,232)
        text('Duna',148,339,19,paper)
        nav('bodies',382)
      } else {
        nav('bodies')
        body('duna',24,72,298)
        crop('d:bodies',1195,0,192,52,414,113,305)
        crop('p:bodies',115,120,213,103,431,229,286)
      }
      break
  }
  return canvas.toDataURL('image/webp',.89).split(',')[1]
}
for (const phone of [false,true]) {
  const slides = ['a','b','c'].flatMap(id => [1,2,3,4,5].map(step => id+'-'+step))
  for (const slide of [...slides,'news','h-3','h-4']) {
    const data = await page.evaluate(compose, { phone, slide })
    await writeFile(join(out, (phone ? 'phone-' : 'desktop-')+slide+'.webp'), Buffer.from(data,'base64'))
  }
}
await browser.close()
