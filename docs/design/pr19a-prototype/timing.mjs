// Mounted workspace. First preview and 10 repeated reviews, then one publication per page.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? '/usr/bin/chromium'})
const started = performance.now()
function summary(values) {
  const x = values.slice().sort((a,b) => a-b)
  return [x.length, ((x[Math.floor((x.length-1)/2)]+x[Math.floor(x.length/2)])/2).toFixed(1), x[Math.ceil(x.length*.95)-1].toFixed(1)]
}

async function sample(flow,host,dense) {
  const p = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
  await p.goto('http://127.0.0.1:4319/?flow='+flow+'&'+host+(dense?'&dense':''))
  await p.waitForFunction(()=>window.studyState)
  await p.evaluate(()=>document.fonts.ready)
  const result = await p.evaluate(async host => {
    const frame = () => new Promise(resolve=>requestAnimationFrame(resolve))
    const button = name => [...document.querySelectorAll('.study button')].find(e=>e.textContent===name && !e.disabled)
    const wait = async check => {
      for (let i=0;i<120;i++) {
        await frame()
        if (check()) { await frame(); return }
      }
      throw Error('Review did not settle.')
    }
    const switchFirst = !['Mission plans','Add to Timeline'].includes(document.querySelector('.entry19').textContent)
    if (switchFirst) {
      document.querySelector('.entry19').click()
      await wait(()=>window.studyState().host!==host)
    }
    const times=[]
    for(let i=0;i<11;i++) {
      await frame()
      const a=performance.now()
      document.querySelector('.entry19').click()
      await wait(()=>button('Choose plan'))
      const b=performance.now()
      button('Choose plan').click()
      await wait(()=>button('Save copy & checklist'))
      const c=performance.now()
      times.push([b-a,c-b])
      if (i<10) {
        document.querySelector('.study [aria-label=Close]').click()
        await wait(()=>!document.querySelector('.study'))
      }
    }
    const start=performance.now()
    button('Save copy & checklist').click()
    await wait(()=>button('View in Timeline')||button('Done'))
    const commit=performance.now()-start
    const view=!!button('View in Timeline')
    if(view) {
      button('View in Timeline').click()
      await wait(()=>button('Done'))
    }
    return {times,commit,switchFirst,view,count:window.studyState().active.missions.flatMap(m=>m.events).length}
  },host)
  assert.equal(result.count,dense?1910:19)
  await p.close()
  return result
}
try {
  for (const dense of [false,true]) {
    const runs={A:[],B:[],H:[]}
    for (const host of ['timeline','mission']) for(let i=0;i<2;i++) for(const flow of (i?['H','B','A']:['A','B','H'])) {
      const row = await sample(flow,host,dense)
      runs[flow].push(row)
      console.log(dense,host,flow,'switch first',row.switchFirst,'view after',row.view)
    }
    for (const [flow,rows] of Object.entries(runs)) {
      console.log(dense,flow,'n/median/p95 ms')
      for (const [i,key] of ['open','preview'].entries()) console.log(key,summary(rows.map(r=>r.times[0][i])),summary(rows.flatMap(r=>r.times.slice(1).map(t=>t[i]))))
      console.log('publish',summary(rows.map(r=>r.commit)))
    }
  }
} finally { await browser.close();console.log('Runner wall seconds',(performance.now()-started)/1000) }
