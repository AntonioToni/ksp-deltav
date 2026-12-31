// Adapt components in memory only. Fail closed if a host changes.
import { build, preview } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const outDir = resolve('node_modules/.tmp/hybrid')
const replace = (code, before, after) => {
  if (code.split(before).length !== 2) throw Error('Review adapter against current base: ' + before)
  return code.replace(before, after)
}

function entry(host, extra = '', guard = 'false', label = 'Add to Timeline') {
  return `{!location.search.includes('control') && <button className="local-add" type="button" aria-haspopup="dialog"
    disabled={${guard}} onClick={e => {e.currentTarget.focus({preventScroll:true})
      window.dispatchEvent(new CustomEvent('local-copy',{detail:{host:'${host}'${extra}}}))
    }}>${label}</button>}`
}
const attached = (extra = '') => entry('timeline', extra, 'false', 'Attached plans')

function transform(code, id) {
  if (id.endsWith('/src/App.tsx')) {
    code = replace(code, "const Timeline = lazy(() => import('./workspaces/Timeline'))",
      "import Timeline from '../docs/design/pr19a-prototype/hybrid/Timeline'")
    return replace(code, 'return <PlanningLifecycle planningStore={planningStore} workspace={ApplicationShell} />',
      `const pack = useMemo(() => location.search.includes('long')
        ? {...stockPack, name:'Stock · Interplanetary exploration programme and extended communications'} : stockPack, [])
      const locked = () => window.dispatchEvent(new Event('library-locked'))
      return <ApplicationShell store={planningStore} pack={pack} availablePacks={[pack]}
        customPackState={{packs:[]}} importPack={locked} removePack={locked} openPlans={locked} closePlans={()=>{}}
        previewing={false} replacement={0} mapViewRef={useRef(null)} />`)
  }
  if (id.endsWith('/src/build/runtime.ts')) return replace(replace(code, 'deployment.storagePrefix', '"study-only:"'),
    'import.meta.env.VITE_PREVIEW_PR_NUMBER', "location.search.includes('badge') ? '144' : undefined")
  if (id.endsWith('/src/utils/relayMode.ts')) return code.replaceAll('window.localStorage', 'undefined')
  if (id.endsWith('/src/workspaces/Mission.tsx')) return replace(code, "open: showBreakdown,",
    `header: <>${entry('mission', '', "route?.status !== 'success' || !budget")}</>, open: showBreakdown,`)
  if (id.endsWith('/src/components/NetworkDeploymentCard.tsx')) {
    const title = '<CommNetSection>Deployment</CommNetSection>'
    return replace(code, title, `<div className="local-title">${title}${entry('relay', '', '!result')}</div>`)
  }
  if (id.endsWith('/src/components/InterplanetaryPlanner.tsx')) {
    return replace(code, '<SignalSection>Signal setup</SignalSection>{workspace.modeControl}',
      `<SignalSection>Signal setup</SignalSection>{workspace.modeControl}
      ${entry('signals', '', '!!editingPlacement || !!editingSpacing || playing || !!customEdit || editingArray !== null')}
      {(editingPlacement || editingSpacing || playing || customEdit || editingArray !== null) &&
        <small>Pause playback and finish or cancel the current edit before copying.</small>}`)
  }
  if (id.endsWith('/src/timeline/Workspace.tsx')) {
    code = replace(code, "from './session'", "from '../../docs/design/pr19a-prototype/session'")
    code = replace(code, "import { download } from './backup'", "const download = async () => 'Use the backup in Attached plans.'")
    code = replace(code, '{cue}<button onClick={() => switchTo(\'Agenda\')}>Full agenda',
      `{cue}${attached(',mission:defaultMission')}<button onClick={() => switchTo('Agenda')}>Full agenda`)
    return replace(code, '<h2>{current.title}</h2>', `<h2>{current.title}</h2>
      <div className="local-title">${attached(',event:current.id')}
      ${entry('inspect', ',event:current.id', 'false', 'Inspect Signals')}</div>`)
  }
  if (id.endsWith('/src/timeline/Controls.tsx')) {
    const back = "{m && <button onClick={() => open('')}>All missions</button>}"
    // Retire the existing dialog before opening the mission's copy.
    return replace(code,back,back+`{m && !location.search.includes('control') && <button disabled={busy} onClick={()=>{
      close()
      requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent('local-copy',{detail:{host:'timeline',mission:m.id}})))
    }}>Attached plans</button>}`)
  }
  if (id.endsWith('/src/timeline/Agenda.tsx')) return replace(code,
    '{!checklist && reference !== undefined && <small className="end">{stamp(reference, calendar).date}</small>}',
    `{location.search.includes('control') && !checklist && reference !== undefined && <small className="end">{stamp(reference, calendar).date}</small>}
      ${attached(',event:selected')}`)
}
await build({
  configFile: false, root, define: { ISOLATED_STUDY: 'true' }, publicDir: resolve('public'),
  plugins: [react(), { name:'local-entry-study', enforce:'pre', transform }],
  build: { outDir, emptyOutDir: true, target: 'es2023' },
})
if (process.argv.includes('--serve')) {
  const local = await preview({configFile:false,root,build:{ outDir },preview:{ host:'127.0.0.1', port:4320, strictPort:true }})
  local.printUrls()
}
