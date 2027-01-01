// Fixed local renditions only. Retain one capture per distinct teaching picture.
import { mkdir, copyFile, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { sequences } from './story.mjs'

const output = process.argv[2]
const selected = join(output, 'selected')
await mkdir(selected, { recursive:true })
// Select by source identity, independently of capture order. The control and
// Refined 5 both have a comms slide, but their artwork is different.
async function selectGallery() {
  const keep = (file,target) => copyFile(join(output,file+'.webp'),join(selected,target+'.webp'))
  for (const screen of ['desktop','phone']) {
    for (const topic of [...sequences[6],'news']) await keep(screen+'-6-flow-'+topic,screen+'-'+topic)
    await keep(screen+'-5-flow-comms',screen+'-comms')
    for (const topic of ['schedule','inspect']) await keep(screen+'-7-flow-'+topic,screen+'-'+topic)
    const control = await readFile(join(output,screen+'-h-flow-comms.webp'))
    expect(control.equals(await readFile(join(selected,screen+'-comms.webp')))).toBe(false)
  }
  for (const [width,height,slug] of [[320,568,'schedule'],[1280,720,'timeline'],[430,932,'network'],[667,375,'signals']]) {
    await keep(width+'x'+height+'-'+(width===320?'7':'6')+'-flow-'+slug,width+'-'+slug)
  }
}
if (process.argv.includes('--select')) {
  await selectGallery()
  process.exit(0)
}
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM || '/usr/bin/chromium' })
async function run(width,height,option, cue='flow', stress=false) {
  const mobile = width < 600 || width === 667
  const screen = mobile ? 'phone' : 'desktop'
  const context = await browser.newContext({
    viewport:{ width,height }, hasTouch:mobile, isMobile:mobile, deviceScaleFactor:2,
    reducedMotion: cue === 'trace' ? 'no-preference' : 'reduce',
  })
  const page = await context.newPage()
  const file = (stress ? width+'x'+height : screen)+'-'+option+'-'+cue
  await context.tracing.start({ screenshots:true, snapshots:true, sources:true })
  try {
    await page.addInitScript(({ option,cue }) => {
      sessionStorage.setItem('pr19g-tour:controls', JSON.stringify({ option, cue, blind:cue!=='flow', visit:'repeat' }))
      if (cue !== 'trace') return
      const animate = Element.prototype.animate
      Element.prototype.animate = function(...args) {
        const animation = animate.apply(this,args)
        if (this.matches('.tour path')) animation.pause()
        return animation
      }
    }, { option,cue })
    await page.goto('http://127.0.0.1:4219/')
    const modal = page.locator('.tour')
    const next = modal.locator('.primary')
    await expect(next).toBeVisible()
    const save = async slug => {
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.tour img')].map(img => img.decode()))
      })
      const metrics = await modal.evaluate(el => {
        const content = el.querySelector('.reading')
        const cta = el.querySelector('.primary').getBoundingClientRect()
        return [content.scrollHeight-content.clientHeight, cta.top, Math.max(...[el,content].map(x => x.scrollWidth-x.clientWidth))]
      })
      console.log(file, slug, ...metrics)
      expect(metrics[2]).toBeLessThanOrEqual(1)
      await expect(next).toBeInViewport({ratio:1})
      await expect(modal.locator('.close')).toBeInViewport({ratio:1})
      const name = join(output,file+'-'+slug+'.webp')
      const input = await page.screenshot({ scale:'css' })
      execFileSync('magick',['png:-','-quality','88',name],{input})
    }
    const topics = sequences[option]
    if (cue === 'trace') {
      await expect(modal.locator('path')).toHaveCount(1)
      for (const ms of [0,280,559]) {
        await modal.locator('path').evaluate((p,t) => { p.getAnimations()[0].currentTime = t },ms)
        await save('trace'+ms)
      }
    } else {
      for (const slug of topics) {
        await expect(modal.locator('figure img')).toHaveAttribute('src',new RegExp((width<600?'phone':'desktop')+'-'))
        if (cue==='flow' || ['network','signals','timeline'].includes(slug)) await save(slug)
        if (slug !== 'finish') await next.click()
      }
      if (cue==='flow') {
        await modal.locator('.more').click()
        await expect(modal.locator('dt')).toHaveCount(3)
        await save('news')
      }
    }
    await context.tracing.stop()
  } catch (error) {
    await context.tracing.stop({ path:join(output,file+'.zip') })
    throw error
  } finally { await context.close() }
}
try {
  for (const [w,h] of [[1440,900],[390,844]]) {
    for (const option of ['6','5','7','h']) await run(w,h,option)
    for (const treatment of ['gold','number','trace']) await run(w,h,'6',treatment)
  }
  for (const [w,h] of [[320,568],[667,375],[412,839],[430,932],[1280,720],[1920,1080]]) {
    await run(w,h,w===320?'7':'6','flow',true)
  }
} finally { await browser.close() }
await selectGallery()
