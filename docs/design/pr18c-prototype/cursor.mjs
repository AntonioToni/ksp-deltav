// Browser evidence from the disposable archive. No app instrumentation or synthetic clicks.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { camera, setup, state } from './comparison.mjs'

const jool = '[data-signal-map-body="stock:jool"]'
const eeloo = '[data-signal-map-body="stock:eeloo"]'
const rect = el => {
  const {left,top,width,height} = el.getBoundingClientRect()
  return [left,top,width,height]
}
const gap = (p,start,width) => Math.max(start-p, p-start-width, 0)
const near = (a,b) => assert(Math.abs(a-b)<=1, a+' vs '+b)
const distance = ([x,y],[l,t,w,h]) => Math.hypot(gap(x,l,w),gap(y,t,h))

// Independent oracle. Client bounds use the 10 px desktop inset and zero safe
// areas in this emulation. The pure tests exercise nonzero viewport offsets.
function axis(p,start,size,extent,forward,back) {
  const before=p-10, after=extent-10-p
  const fits=Math.max(before,after)>=size+8
  const positive=after>=size+8 || (!fits && after>=before)
  assert(start>=9 && start+size<=extent-9)
  if (fits) near(positive ? start-p : p-start-size,8)
  else near(positive ? start+size : start,positive ? extent-10 : 10)
  return (positive ? forward : back)+(fits?'':' clamped')
}

async function evidence(page,xy,h,placement) {
  await page.evaluate(()=>{
    document.addEventListener('contextmenu', event=>{
      window.clickPoint=[event.clientX,event.clientY]
      window.firstFrame=new Promise(resolve=>{
        requestAnimationFrame(()=>{
          const r=document.querySelector('[data-popup]')?.getBoundingClientRect()
          resolve(r && [r.left,r.top,r.width,r.height])
        })
      })
    },{once:true,capture:true})
  })
  await h.right(page,xy)
  const menu=h.pop(page)
  await expect(menu).toHaveAttribute('data-placement',placement)
  await h.check(page,placement)
  const point=await page.evaluate(()=>window.clickPoint)
  const firstFrame=await page.evaluate(()=>window.firstFrame)
  const bounds=await menu.evaluate(rect)
  assert.deepEqual(firstFrame,bounds,'First frame must already have the final bounds')
  const [x,y]=point,[l,t,w,height]=bounds
  const view=page.viewportSize()
  const direction=placement==='cursor' ? [
    axis(x,l,w,view.width,'right','left'),
    axis(y,t,height,view.height,'below','above'),
  ] : [x<l?'right':x>l+w?'left':'across', y<t?'below':y>t+height?'above':'across']
  const first=menu.locator('[data-command][aria-disabled=false]').first()
  const row=await first.evaluate(rect)
  const record={point,bounds,direction,gaps:[gap(x,l,w),gap(y,t,height)],
    command:await first.getAttribute('data-command'),travel:distance(point,row),
    center:Math.hypot(row[0]+row[2]/2-x,row[1]+row[3]/2-y)}
  await page.mouse.move(2,2)
  assert.deepEqual(await menu.evaluate(rect),bounds)
  return record
}

async function annotate(page,point) {
  await page.evaluate(([x,y])=>{
    const dot=document.createElement('div')
    dot.setAttribute('aria-hidden','true')
    dot.style.cssText='position:fixed;z-index:2000;pointer-events:none;width:24px;height:24px;transform:translate(-50%,-50%);filter:drop-shadow(0 1px 1px #000)'
    dot.style.left=x+'px'
    dot.style.top=y+'px'
    dot.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="6" stroke="#ffb84c"/><path d="M12 0v9m0 6v9M0 12h9m6 0h9"/></svg>'
    document.body.append(dot)
  },point)
}

async function pairs(h) {
  const {open,coords,orbit,relay,done,out,pop,close}=h
  const rows={}
  for (const [prefix,width,height] of [['',1440,900],['laptop-',1280,720],['large-',1920,1080]]) {
    for(const [name,target,title] of [['mission',orbit,'Duna low orbit'],['path',relay,'Orbital relay 1'],['system',jool,'Jool']]){
      if(prefix==='large-' && name!=='system') continue
      let initial,reference
      for(const placement of ['original','cursor']){
        const p=await open(name==='mission'?'mission':'signals','bplus',width,height,'',{placement})
        await setup(p,name,h)
        const xy=await coords(p,target)
        const plan=await state(p),view=await camera(p)
        assert(view)
        if(name==='mission') await expect(p.locator('[data-node-id="stock:duna:surface"]')).toHaveAttribute('aria-pressed','true')
        const result=await evidence(p,xy,h,placement)
        await expect(pop(p)).toHaveAccessibleName(title)
        await expect(p.locator('.plus-trigger')).toHaveText('Actions')
        await expect(p.locator('.act-target')).toHaveAttribute('data-subject',await pop(p).getAttribute('data-popup'))
        assert.deepEqual(await state(p),plan)
        assert.equal(await camera(p),view)
        const match={point:result.point,plan,view,xy,content:await pop(p).ariaSnapshot(),size:result.bounds.slice(2)}
        if(!initial) {
          initial=match
          reference=result
        } else {
          assert.deepEqual(match,initial)
          if(!prefix) {
            assert(reference.gaps.some(n=>Math.abs(n-8)>1),'Expected original to miss proximity')
            result.gaps.forEach(n=>near(n,8))
          }
        }
        const id=prefix+name+'-'+placement
        rows[id]=result
        console.log(id,JSON.stringify(result))
        if(prefix!=='large-') {
          await p.screenshot({path:out+'/'+id+'-clean.png'})
          await annotate(p,result.point)
          await p.screenshot({path:out+'/'+id+'.png'})
          assert.deepEqual(await pop(p).evaluate(rect),result.bounds)
        }
        await close(p)
        await expect(p.locator(target)).toBeFocused()
        assert.deepEqual(await state(p),plan)
        await done(p)
      }
    }
  }
  await writeFile(out+'/positions.json',JSON.stringify(rows,null,2))
}

export async function cursor(group,h) {
  if(group==='cursor-pairs') return pairs(h)
  if(group==='cursor-edges') return edges(h)
  if(group==='cursor-sheets') return sheets(h)
  if(group==='cursor-input') return input(h)
  throw Error('Unknown group '+group)
}

async function edges(h) {
  const {open,coords,orbit,done,out,pop,btn}=h
  const frames=[]
  for(const [id,title,height,expected] of [
    [orbit,'Duna low orbit',900,'right below'],
    ['pol','Pol surface',900,'left below'],
    ['kerbin','Kerbin surface',900,'right above'],
    ['eeloo','Eeloo surface',900,'left above'],
    [orbit,'Duna low orbit',340,'clamped'],
  ]) {
    const narrow=height<400
    const width=narrow?1280:1440
    const p=await open('mission','bplus',width,height,narrow?'visits':'')
    const xy=await coords(p,id===orbit?id:'[data-node-id="stock:'+id+':surface"]')
    const info=await evidence(p,xy,h,'cursor')
    console.log(title,JSON.stringify(info))
    await expect(pop(p)).toHaveAccessibleName(title)
    assert(info.direction.join(' ').includes(expected))
    await annotate(p,info.point)
    const [left,top,w,t]=info.bounds
    const x=Math.floor(Math.max(0,Math.min(width-384,left-48)))
    const y=Math.floor(Math.max(0,Math.min(height-380,top-38)))
    const shot=await p.screenshot({clip:{x,y,width:384,height:Math.min(height,380)}})
    frames.push({title,info,image:shot.toString('base64')})
    if(narrow) {
      assert(await pop(p).evaluate(el=>el.clientHeight<el.scrollHeight))
      await p.keyboard.press('End')
      await expect(h.action(p,'View body information')).toBeInViewport()
      await p.keyboard.press('Home')
      await expect(btn(p,'Close actions')).toBeInViewport()
    }
    await btn(p,'Close actions').click()
    await expect(pop(p)).toHaveCount(0)
    await done(p)
  }
  const doc=await h.browser.newPage({viewport:{width:830,height:1450}})
  await doc.setContent('<style>body{background:#080f1c;color:#cde7fa;font:500 19px/1.5 Roboto,sans-serif;margin:0}main{display:grid;grid-template-columns:repeat(2,384px);gap:20px;padding:20px}img{margin-top:5px;display:block}small{color:#93b1cc}aside{align-self:center;padding:30px}</style><main>'+
    frames.map(({title,info,image})=>'<section>'+info.direction.join(' · ')+'<br><small>'+title+' · ('+info.point.join(', ')+')</small><img alt="" src="data:image/png;base64,'+image+'"></section>').join('')+
    '<aside><b>Mission · B+</b><p>The crosshair marks the click. Each crop is at 1:1.</p><p>First four · 1440 × 900</p><p>Last · 1280 × 340<br>Neither side fits vertically. Scroll inside the panel.</p></aside></main>')
  await doc.locator('main').screenshot({path:out+'/edges.png'})
  await doc.close()
}

async function sheets(h) {
  for(const [host,target,width,height] of [
    ['mission',h.orbit,390,844],['signals',h.relay,390,844],['mission',h.orbit,320,568],
  ]) {
    let before
    for(const placement of ['original','cursor']){
      const p=await h.open(host,'bplus',width,height,'',{placement})
      await h.tap(p,await h.coords(p,target))
      const menu=h.pop(p)
      await expect(menu).toHaveAttribute('data-placement','sheet')
      await h.check(p,host+' '+width+' '+placement)
      const metrics=await menu.evaluate(el=>[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height))
      assert(Math.min(...metrics)>=48)
      const sheet=await menu.screenshot()
      const current={box:await menu.evaluate(rect),metrics,content:await menu.ariaSnapshot(),view:await camera(p)}
      if (before) {
        assert.deepEqual(current,before.current)
        assert(sheet.equals(before.sheet),'Rendered sheet pixels changed')
      } else before={current,sheet}
      await h.btn(p,'Close actions').tap()
      await expect(p.locator(target)).toBeFocused()
      await h.done(p)
    }
  }
}

async function input(h) {
  const {open,coords,orbit,mun,done,pop,action,btn,close,right}=h
  const p=await open('mission','bplus')
  const before=await state(p),view=await camera(p)
  const trigger=p.locator('.plus-trigger')
  const glyph=selector=>p.locator(selector).locator('circle').first()
  for (const key of ['ContextMenu','Shift+F10','Space']) {
    const button=key==='Space'
    const origin=button?trigger:p.locator(orbit)
    const shape=await glyph(button?'[data-node-id="stock:duna:surface"]':orbit).evaluate(rect)
    const anchor=button?await trigger.evaluate(rect):shape
    await origin.press(key)
    await expect(pop(p)).toHaveAccessibleName(button?'Duna surface':'Duna low orbit')
    await expect(pop(p)).toHaveAttribute('data-placement','cursor')
    const [x,y,w,t]=await pop(p).evaluate(rect)
    near(button?anchor[0]-x-w:x-anchor[0]-anchor[2],8)
    near(button?anchor[1]-y-t:y-anchor[1]-anchor[3],8)
    const mark=await p.locator('.act-target').evaluate(rect)
    near(mark[0],shape[0]-4)
    near(mark[1],shape[1]-4)
    await close(p)
    await expect(origin).toBeFocused()
  }

  // Real clicks, including two distinct positions inside the same marker.
  const a=await coords(p,orbit,.31,.52),b=await coords(p,orbit,.67,.40),c=await coords(p,mun)
  for(const point of [a,b]) {
    const result=await evidence(p,point,h,'cursor')
    near(result.point[0],point[0])
    near(result.point[1],point[1])
    await expect(pop(p)).toHaveAccessibleName('Duna low orbit')
  }
  for(let n=0;n<3;n++) {
    await action(p,'Add stop').click()
    await expect(action(p,'Apply stop')).toBeVisible()
    const preview=await pop(p).evaluate(rect)
    near(preview[0],b[0]+8)
    near(preview[1],b[1]+8)
    await btn(p,'Back').click()
    await expect(action(p,'Add stop')).toBeFocused()
    const again=await pop(p).evaluate(rect)
    near(again[0],b[0]+8)
    near(again[1],b[1]+8)
  }
  await close(p)
  assert.deepEqual(await state(p),before)
  assert.equal(await camera(p),view)

  // No layout waits or intermediate actionability steps between the three presses.
  for(const xy of [a,b,c]) await p.mouse.click(...xy,{button:'right'})
  await expect(pop(p)).toHaveAccessibleName('Mun low orbit')
  await expect(action(p,'Set origin')).toBeFocused()
  await expect(p.locator('.act-target')).toHaveAttribute('data-subject','stock:mun:orbit')
  await expect(p.locator('.act-guide')).toHaveCount(1)
  await action(p,'Add stop').click()
  await expect(pop(p)).toHaveAccessibleName('Add Mun low orbit?')
  await action(p,'Apply stop').click()
  await expect(p.locator(mun)).toHaveAttribute('data-waypoint-indexes','1')
  await expect(btn(p,'Stops (1)')).toBeVisible()
  await expect(p.locator(mun)).toBeFocused()
  await btn(p,'Undo').click()
  await expect(btn(p,'Stops (0)')).toBeVisible()
  assert.deepEqual(await state(p),before)
  assert.equal(await camera(p),view)
  await done(p)

  const s=await open('signals','bplus')
  await setup(s,'system',h)
  const selected=await state(s),cameraBefore=await camera(s)
  for (const [object,title] of [[jool,'Jool'],[eeloo,'Eeloo'],[jool,'Jool']]) {
    await right(s,await coords(s,object))
    await expect(pop(s)).toHaveAccessibleName(title)
    await expect(s.locator('.act-target')).toHaveAttribute('data-subject',await pop(s).getAttribute('data-popup'))
    await expect(action(s,'Set receiver')).toBeVisible()
    await expect(s.locator(h.relay)).toHaveAttribute('aria-pressed','true')
    assert.deepEqual(await state(s),selected)
    assert.equal(await camera(s),cameraBefore)
    if(object===eeloo) {
      // The new menu intentionally occludes Jool. Never tunnel through a command.
      const covered=await coords(s,jool)
      assert(await s.evaluate(([x,y])=>!!document.elementFromPoint(x,y).closest('[data-popup]'),covered))
      await right(s,covered)
      await expect(pop(s)).toHaveAccessibleName('Eeloo')
      await close(s)
      await expect(s.locator(eeloo)).toBeFocused()
    }
  }
  const kerbin='[data-chain-node="a"]'
  await right(s,await coords(s,kerbin))
  await expect(pop(s)).toHaveAccessibleName('Choose a marker')
  await expect(action(s,'Eve')).toBeVisible()
  const chooser=await pop(s).evaluate(rect)
  for(let n=0;n<2;n++) {
    await action(s,'Kerbin').click()
    await expect(pop(s)).toHaveAccessibleName('Kerbin')
    await expect(action(s,'Reverse route')).toBeVisible()
    await btn(s,'Back').click()
    assert.deepEqual(await pop(s).evaluate(rect),chooser)
  }
  await right(s,await coords(s,jool))
  await expect(pop(s)).toHaveAccessibleName('Jool')
  await expect(action(s,'Reverse route')).toHaveCount(0)
  await action(s,'Set receiver').click()
  await expect(pop(s)).toContainText('Jool')
  await btn(s,'Cancel').click()
  await expect(s.locator(jool)).toBeFocused()
  assert.deepEqual(await state(s),selected)
  assert.equal(await camera(s),cameraBefore)
  await done(s)
  console.log('Keyboard, trigger, Back, rapid commit, undo and selected relay checks passed')
}
