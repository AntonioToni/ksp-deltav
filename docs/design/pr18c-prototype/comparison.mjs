// Called from review.mjs. Use actual glyph, plot and panel rectangles in CSS pixels.
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const designs = ['a','b','bplus']
const jool = '[data-signal-map-body="stock:jool"]'
const eeloo = '[data-signal-map-body="stock:eeloo"]'
const longName = '[data-body-id="kcalbeloh:simesystem"]'
const circle = selector => selector + ' > circle:first-of-type'
const menu = '[data-popup]'
export const camera = p => p.evaluate(()=>document.querySelector('[data-camera]')?.getAttribute('data-camera') ??
  document.querySelector('svg[data-map-presentation]')?.getAttribute('viewBox'))
export const state = p => p.evaluate(()=>({
  active: [...document.querySelectorAll('[data-node-id][aria-pressed=true],[data-signal-map-body][aria-pressed=true]')]
    .map(e=>[e.dataset.nodeId ?? e.dataset.signalMapBody,e.dataset.waypointIndexes]),
  direction: document.querySelector('[data-testid=signal-direction]')?.textContent,
  budget: document.querySelector('[aria-label="Delta-V budget"]')?.textContent,
  time: document.querySelector('[data-testid=signal-inspection]')?.getAttribute('data-parameter'),
  history: history.length,
}))

async function measure(page,target) {
  return page.evaluate(selector=>{
    const box = el => el.getBoundingClientRect()
    const popup = document.querySelector('[data-popup]')
    const rect = box(popup)
    const area = ({width,height}) => width * height
    const covered = r => Math.max(0,Math.min(rect.right,r.right)-Math.max(rect.left,r.left)) *
      Math.max(0,Math.min(rect.bottom,r.bottom)-Math.max(rect.top,r.top))
    const overlap = s => Math.round([...document.querySelectorAll(s)].reduce((sum,el)=>sum+covered(box(el)),0))
    const plot = box(document.querySelector('[data-testid=signal-orbit-map],[data-map-viewport],.body-browser') ?? document.body)
    const lines = [...document.querySelectorAll('[data-route-edge],[data-signal-map-hop][data-alternative=false] [data-link-hit-area]')]
    let hidden=0
    for (const line of lines) {
      const matrix=line.getScreenCTM(),length=line.getTotalLength()
      for(let i=0;i<100;i++){
        const point = line.getPointAtLength(length*(i+.5)/100).matrixTransform(matrix)
        if(point.x>rect.left && point.x<rect.right && point.y>rect.top && point.y<rect.bottom) hidden++
      }
    }
    const wraps = [...popup.querySelectorAll('strong,.act-heading span,.act-summary,[data-command] span')]
      .map(e=>Math.round(box(e).height / parseFloat(getComputedStyle(e).lineHeight)))
    return {width:rect.width,height:Math.round(rect.height),area:Math.round(area(rect)),
      plot:[Math.round(plot.width),Math.round(plot.height)], percent:Number((100*covered(plot)/area(plot)).toFixed(1)),
      spill:Math.round(area(rect)-covered(plot)), target:overlap(selector),
      camera:overlap('[aria-label="Map camera controls"],[data-map-controls]'),
      results:overlap('[aria-label="Signal results"]'), date:overlap('[data-testid=signal-inspection]'),
      graph:overlap('[data-testid=dated-signal-chart]'), route: lines.length ? Math.round(hidden/lines.length) : null,
      wraps, buttons:Math.min(...[...popup.querySelectorAll('[data-command]')].map(e=>box(e).height)),
      clip:popup.scrollWidth>popup.clientWidth||popup.scrollHeight>popup.clientHeight}
  },target)
}

export async function setup(p,scenario,{relay,btn,map,field}) {
  if(scenario==='system') {
    await p.locator(relay).click()
    await expect(p.locator(relay)).toHaveAttribute('aria-pressed','true')
    await btn(p,'System').click()
    await expect(p.locator(map)).toHaveAttribute('data-scope','system')
    await expect(p.locator(relay)).toHaveAttribute('aria-pressed','true')
    await expect(p.locator(jool)).toBeVisible()
  }
  if(scenario==='outer') {
    await field(p).fill('Simetra')
    await expect(p.locator(longName)).toContainText('Simetra–Simeht system')
  }
}

async function fitStudy(h) {
  const {browser,out,open,right,coords,orbit,relay,done,pop,check} = h
  const cells=[]
  const widths=[288,296,304]
  for(const [host,mode,target] of [['mission','point',orbit],['signals','path',relay],['signals','system',jool],['bodies','outer',longName]]) {
    for(const fit of widths) {
      const p=await open(host,'bplus',1440,900,mode==='outer'?'outer':'',{fit})
      await setup(p,mode,h)
      await right(p,await coords(p,target))
      await check(p,mode+' '+fit)
      const result=await measure(p, mode==='outer'?target:circle(target))
      assert.equal(result.width,fit)
      console.log(mode,JSON.stringify(result))
      const image=await pop(p).screenshot()
      cells.push(image.toString('base64'))
      await done(p)
    }
  }
  const sheet=await browser.newPage({viewport:{width:1020,height:1800}})
  await sheet.setContent('<style>body{background:#080f1c;color:#cde7fa;font:500 19px Roboto,sans-serif;margin:0}main{display:grid;grid-template-columns:repeat(3,1fr);justify-items:center;gap:14px;padding:20px}img{border-radius:12px}</style><main>'+
    widths.map(n=>'<b>'+n+' CSS px</b>').join('')+cells.map(data=>'<img alt="" src="data:image/png;base64,'+data+'">').join('')+'</main>')
  await sheet.locator('main').screenshot({path:out+'/widths.png'})
  await sheet.close()
}

export async function compare(group,h) {
  const includes = name => group==='all'||group===name
  if(includes('fit')) await fitStudy(h)
  if(includes('match')) await matched(h)
  if(includes('targets')) await targets(h)
  if(includes('safety')) await safety(h)
  if(includes('extra')) await extra(h)
}

async function matched(h) {
  const {out,open,done,shot,coords,right,tap,orbit,relay,close,action,pop,btn}=h
  const report={}
  const frames=[
    ['mission-desktop',1440,900], ['signals-desktop',1440,900], ['signals-system',1440,900],
    ['mission-phone',390,844], ['signals-phone',390,844],
    ['mission-laptop',1280,720], ['signals-laptop',1280,720],
  ]
  for (const [frame,w,t] of frames) {
    if (process.env.FRAME && !frame.includes(process.env.FRAME)) continue
    const [host,mode]=frame.split('-')
    const mission=host==='mission'
    const target=mission?orbit:mode==='system'?jool:relay
    let initial
    for(const design of designs) {
      const p=await open(host,design,w,t)
      await setup(p,mode,h)
      const xy=await coords(p,target)
      const before = { plan:await state(p), view:await camera(p), xy }
      assert(before.view)
      if(!initial) initial=before
      assert.deepEqual(before,initial)
      if(w===390) await tap(p,xy)
      else await right(p,xy)
      const label=frame+'-'+design
      await expect(pop(p)).toHaveAccessibleName(mission?'Duna low orbit':mode==='system'?'Jool':'Orbital relay 1')
      assert.deepEqual(await state(p),before.plan)
      assert.equal(await camera(p),before.view)
      await shot(p,label)
      const record=await measure(p,circle(target))
      console.log(label,JSON.stringify(record))
      report[label]=record
      assert(!record.clip && record.buttons>=(w===390 && design!=='a'?48:44))
      if(design==='bplus') {
        assert.equal(record.target,0)
        await expect(pop(p)).toContainText(mission?'60 km':mode==='system'?'Orbits Kerbol':'17 Gm · Kerbol · RA-100')
        await expect(btn(p,'Close actions')).toBeVisible()
      }
      if(mode==='system') await expect(action(p,'Set receiver')).toBeVisible()
      await close(p)
      await expect(p.locator(target)).toBeFocused()
      assert.deepEqual(await state(p),before.plan)
      await done(p)
    }
  }
  await writeFile(out+'/measurements.json',JSON.stringify(report,null,2))
}

async function targets(h) {
  const {out,open,done,check,coords,right,orbit,relay,close,action,pop,btn,mun}=h
  for(const [host,target,second,name,other] of [
    ['mission',orbit,mun,'Duna low orbit','Mun low orbit'],
    ['signals',jool,eeloo,'Jool','Eeloo'],
  ]) {
    for(const label of ['neutral','target']) {
      const p=await open(host,'bplus',1440,900,'',{label,compare:1})
      if(host==='signals') await setup(p,'system',h)
      const shot = async step=>{
        const bar=p.locator('.compare-tools')
        await bar.evaluate(e=>{e.style.visibility='hidden'})
        await p.screenshot({path:out+'/'+host+'-'+label+'-'+step+'.png'})
        await bar.evaluate(e=>{e.style.visibility=''})
      }
      const initial=await state(p),view=await camera(p)
      const entry=p.locator('.plus-trigger')
      const box=await entry.boundingBox()
      if(label==='neutral') await shot('before')
      for(const [sel,title,step] of [[target,name,'open'],[second,other,'retarget'],[target,name,'again']]){
        const xy=await coords(p,sel)
        await right(p,xy)
        await expect(pop(p)).toHaveAccessibleName(title)
        const id=await pop(p).getAttribute('data-popup')
        await expect(p.locator('.act-target')).toHaveAttribute('data-subject',id)
        await expect(entry).toHaveText(label==='neutral'?'Actions':title)
        assert.deepEqual(await entry.boundingBox(),box)
        await check(p,step)
        await expect(action(p,host==='mission'?'Set origin':'Set transmitter')).toBeVisible()
        assert.deepEqual(await state(p),initial)
        assert.equal(await camera(p),view)
        if(step==='open'||step==='retarget'&&label==='neutral') await shot(step)
      }
      if(label==='neutral') {
        const point=await coords(p,target,.59,.5)
        await right(p,point)
        const g=await p.locator('.act-guide span').boundingBox()
        assert(Math.abs(g.x+g.width/2-point[0])<1.1)
        await action(p,host==='mission'?'Add stop':'Set receiver').click()
        await expect(pop(p)).toContainText(name)
        await btn(p,'Cancel').click()
        await expect(p.locator(target)).toBeFocused()
        await expect(p.locator('.act-target,.act-guide')).toHaveCount(0)
        await shot('dismissed')
        await right(p,await coords(p,target))
        for(const [key,d] of [['1','a'],['2','b'],['3','bplus']]){
          await p.keyboard.press('Alt+'+key)
          await expect(p.locator('.act-shell')).toHaveAttribute('data-design',d)
          await expect(pop(p)).toHaveAccessibleName(name)
          assert.deepEqual(await state(p),initial)
          assert.equal(await camera(p),view)
        }
      }
      await close(p)
      await expect(p.locator(target)).toBeFocused()
      assert.deepEqual(await state(p),initial)
      await done(p)
    }
  }
}

async function safety(h) {
  const {open,done,coords,right,orbit,mun,btn,close,action,pop,relay}=h
  const p=await open('mission','bplus',1440,900,'',{compare:1})
  const original=await state(p)
  const heading=p.locator('h1')
  await heading.click({clickCount:3})
  const selection=()=>p.evaluate(()=>getSelection().toString().trim())
  assert.equal(await selection(),'KSP Mission Planner')
  await right(p,await coords(p,'h1'),false)
  assert.equal(await selection(),'KSP Mission Planner')
  await right(p,await coords(p,'.act-mast a'),false)
  // A nonempty browser selection deliberately keeps the native menu.
  await heading.click()
  assert.equal(await selection(),'')
  const trigger=p.locator('.plus-trigger')
  await trigger.press('Space')
  await expect(pop(p)).toHaveAccessibleName('Duna surface')
  await btn(p,'Close actions').click()
  await expect(trigger).toBeFocused()

  // Delay only the study's next SVG observation, never fake its dimensions.
  await p.evaluate(()=>{
    const Native=window.ResizeObserver
    window.ResizeObserver=class extends Native {
      constructor(fn) {
        super((entries,obs)=>{
          window.deliver=()=>fn(entries,obs)
        })
        window.ResizeObserver=Native
      }
    }
  })
  await right(p,await coords(p,orbit))
  await expect.poll(()=>p.evaluate(()=>typeof window.deliver)).toBe('function')
  await p.evaluate(()=>window.deliver())
  await action(p,'Add stop').click()
  await expect(action(p,'Apply stop')).toBeVisible()
  await btn(p,'Replace fixture').click()
  await expect(pop(p)).toHaveCount(0)
  await expect(p.locator('.act-target,.act-guide')).toHaveCount(0)
  await expect(btn(p,'Undo')).toHaveCount(0)
  await expect(btn(p,'Stops (0)')).toBeVisible()
  assert.deepEqual(await state(p),original)
  await right(p,await coords(p,mun))
  await p.locator(mun).evaluate(node=>node.remove())
  await expect(pop(p)).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await done(p)
  console.log('Late SVG delivery, pending Apply invalidation and disconnected origin passed')

  const mobile=await open('mission','bplus',390,844)
  const initial=await state(mobile)
  await btn(mobile,'Pick target').tap()
  const [x,y]=await coords(mobile,orbit)
  const session=await mobile.context().newCDPSession(mobile)
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
  await expect(pop(mobile)).toHaveCount(0)
  await mobile.touchscreen.tap(x,y)
  await expect(pop(mobile)).toHaveAccessibleName('Duna low orbit')
  await btn(mobile,'Close actions').tap()
  assert.deepEqual(await state(mobile),initial)
  await done(mobile)

  const path=await open('signals','bplus',1280,720)
  await expect(path.locator('[data-signal-map-body][aria-pressed=true]')).toHaveCount(0)
  await path.locator('.plus-trigger').click()
  await expect(btn(path,'Cancel pick a target')).toBeVisible()
  await path.keyboard.press('Escape')
  const view=await camera(path)
  await right(path,await coords(path,relay))
  // Genuine scroll in the surrounding analysis invalidates a live target.
  await path.evaluate(()=>{
    for(const node of document.querySelectorAll('*')) {
      if(node.closest('.actions-pop') || !/auto|scroll/.test(getComputedStyle(node).overflowY)) continue
      if(node.scrollHeight > node.clientHeight) { node.scrollBy(0,40);return }
    }
    throw Error('Expected a scrollable surface')
  })
  await expect(pop(path)).toHaveCount(0)
  assert.equal(await camera(path),view)
  await done(path)
  console.log('Cancelled contact, explicit unselected picker and external scroll passed')
  await gestures(h)
}

async function extra(h) {
  const {open,done,right,coords,orbit,shot,pop,close,action,field}=h
  const p=await open('mission','bplus',1440,900,'',{context:'brief'})
  await right(p,await coords(p,orbit))
  await expect(pop(p)).toContainText('Current destination · Duna surface')
  await shot(p,'mission-brief')
  await close(p)
  await done(p)
  const phase=await open('signals','bplus',1440,900,'phase')
  await expect(phase.getByTestId('signals-strength-chart')).toHaveAccessibleName('Signal strength by relative phase')
  await expect(phase.getByTestId('dated-signal-chart')).toHaveCount(0)
  await phase.getByTestId('signals-strength-chart').scrollIntoViewIfNeeded()
  await right(phase,await coords(phase,'[data-testid=signals-strength-chart]'),false)
  await expect(pop(phase)).toHaveCount(0)
  await done(phase)
  const library=await open('bodies','bplus',1440,900,'outer')
  await expect(field(library)).toHaveValue('noi')
  await expect(library.locator('.body-choice')).toHaveText([
    'NoiraKerbol › Kcalbeloh › Sunorc › Simetra–Simeht system',
    'NoiKerbol › Kcalbeloh › Sunorc',
  ])
  await right(library,await coords(library,'input[type=search]'),false)
  await right(library,await coords(library,'.body-choice[aria-current=true]'))
  await action(library,'Copy reference radius').click()
  await expect(pop(library)).toContainText('Noira')
  await close(library)
  await expect(field(library)).toHaveValue('noi')
  await done(library)
  console.log('Destination-only comparison, undated phase and distinct library names passed')
}

async function gestures({open,map,coords,relay,right,pop,check,close,done,btn}) {
  const p=await open('signals','bplus')
  const before=await camera(p)
  const [x,y]=await coords(p,map,.18,.38)
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+18,y+15,{steps:10})
  await p.mouse.up()
  await expect(p.locator(map)).not.toHaveAttribute('data-camera',before)
  // Cursor placement can legitimately cover the relay after opening Kerbin.
  // Prove the panel owns that point, then zoom there to replay the original three
  // consecutive clicks on exposed glyphs. The original placement keeps its camera.
  if (process.argv[2] === 'cursor-regressions') {
    const relayPoint=await coords(p,relay)
    await right(p,relayPoint)
    await expect(pop(p)).toHaveAccessibleName('Orbital relay 1')
    await right(p,await coords(p,'[data-chain-node="a"]'))
    await expect(pop(p)).toHaveAccessibleName('Kerbin')
    assert(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y).closest('[data-popup]'),relayPoint))
    await right(p,relayPoint)
    await expect(pop(p)).toHaveAccessibleName('Kerbin')
    await close(p)
    const panned=await camera(p)
    await p.mouse.move(...relayPoint)
    await p.mouse.wheel(0,-130)
    await expect(p.locator(map)).not.toHaveAttribute('data-camera',panned)
  }
  const moved=await camera(p)
  for(const [sel,title] of [[relay,'Orbital relay 1'],['[data-chain-node="a"]','Kerbin'],[relay,'Orbital relay 1']]) {
    await right(p,await coords(p,sel))
    await expect(pop(p)).toHaveAccessibleName(title)
    await expect(p.locator('.act-target')).toHaveCount(1)
    await check(p,title)
    assert.equal(await camera(p),moved)
  }
  await close(p)
  await expect(p.locator(relay)).toBeFocused()
  await p.mouse.move(x,y)
  await p.mouse.wheel(0,-110)
  await expect(p.locator(map)).not.toHaveAttribute('data-camera',moved)
  await expect(pop(p)).toHaveCount(0)
  await done(p)

  const mobile=await open('mission','bplus',390,844)
  const session=await mobile.context().newCDPSession(mobile)
  const svg=mobile.locator('svg[data-map-presentation]')
  const old=await svg.getAttribute('viewBox')
  const touches=dx=>[{x:190-dx,y:260,id:1},{x:190+dx,y:260,id:2}]
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches(18)})
  for(const dx of [24,36,48]) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touches(dx)})
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(svg).not.toHaveAttribute('viewBox',old)
  await expect(btn(mobile,'Stops (0)')).toBeVisible()
  await expect(pop(mobile)).toHaveCount(0)
  console.log('Mission pinch',old,await svg.getAttribute('viewBox'))
  await done(mobile)
}
