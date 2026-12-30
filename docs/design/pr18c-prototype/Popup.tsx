import { useLayoutEffect, useRef } from 'react'
import Add from '@mui/icons-material/AddRounded'
import To from '@mui/icons-material/FlagOutlined'
import From from '@mui/icons-material/TripOriginRounded'
import Edit from '@mui/icons-material/EditOutlined'
import Info from '@mui/icons-material/InfoOutlined'
import Remove from '@mui/icons-material/DeleteOutlineRounded'
import Pin from '@mui/icons-material/MyLocationRounded'
import Time from '@mui/icons-material/AccessTimeRounded'
import Copy from '@mui/icons-material/ContentCopyRounded'
import Antenna from '@mui/icons-material/CellTowerRounded'
import Zoom from '@mui/icons-material/ZoomInRounded'
import Move from '@mui/icons-material/SwapVertRounded'
import Close from '@mui/icons-material/CloseRounded'
import Back from '@mui/icons-material/ArrowBackRounded'
import { beside, place } from './placement'
import { variants, type Design, type Action, type Point, type Target } from './contract'

const icons = { from: From, to: To, add: Add, edit: Edit, remove: Remove, locate: Pin,
  info: Info, copy: Copy, antenna: Antenna, zoom: Zoom, time: Time, move: Move }

interface Props {
  item: Target
  anchor: Point
  invoker: DOMRect
  design: Design
  source: Element
  sheet: boolean
  close: () => void
  returnTo?: string
  back?: () => void
  choose: (action: Action) => void
}

export default function Popup({ item, anchor, invoker, design, source, sheet, close, back, returnTo, choose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const layout = variants[design]
  const menu = layout.menu && !back
  const plus = design === 'bplus'
  const detail = plus && item.compact
  const params = new URLSearchParams(location.search)
  const summary = detail ? params.get('context') === 'brief' && detail.brief || detail.context : item.summary
  const cursor = plus && !sheet && params.get('placement') !== 'original'
  const fit = params.get('fit')
  const cap = plus && (fit === '288' || fit === '304' || fit === '296') ? Number(fit)
    : design === 'a' && back ? variants.b.width : layout.width
  const buttons = () => [...box.current!.querySelectorAll<HTMLButtonElement>('button')]
  useLayoutEffect(() => {
    const node = box.current!
    const vv = window.visualViewport
    const style = plus ? getComputedStyle(node.closest('.act-shell')!) : undefined
    const l = (vv?.offsetLeft ?? 0) + 10 + parseFloat(style?.paddingLeft ?? '0')
    const t = (vv?.offsetTop ?? 0) + 10 + parseFloat(style?.paddingTop ?? '0')
    const w = (vv?.width ?? innerWidth) - (l - (vv?.offsetLeft ?? 0)) - 10 - parseFloat(style?.paddingRight ?? '0')
    const h = (vv?.height ?? innerHeight) - (t - (vv?.offsetTop ?? 0)) - 10 - parseFloat(style?.paddingBottom ?? '0')
    node.style.maxHeight = h + 'px'
    node.style.width = (sheet ? w : Math.min(w, cap)) + 'px'
    const { width, height } = node.getBoundingClientRect()
    if (plus) {
      const viewport = new DOMRect(l, t, w, h)
      const rect = cursor ? beside(invoker, viewport, width, height)
        : place(source, anchor, viewport, width, height, sheet)
      node.style.left = rect.left + 'px'
      node.style.top = rect.top + 'px'
    } else {
      const { x, y } = anchor
      const left = x + width + 30 <= l + w ? x + 30 : x - width - 30
      // Leave the incoming and outgoing strokes visible when there is room below a relay.
      const top = item.id.startsWith('relay:') && y + height + 28 <= t + h ? y + 28
        : y + height <= t + h ? y - 22 : y - height + 22
      const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
      const tx = sheet ? l : clamp(left, l, l + w - width)
      let ty = sheet ? t + h - height : clamp(top, t, t + h - height)
      if (x >= tx - 12 && x <= tx + width + 12 && y >= ty - 12 && y <= ty + height + 12) {
        if (y - height - 18 >= t) ty = y - height - 18
        else if (y + height + 18 <= t + h) ty = y + 18
        else if (sheet && y > t + h / 2) ty = t
      }
      node.style.left = tx + 'px'
      node.style.top = ty + 'px'
    }
    const first = item.confirm && item.actions[0]?.icon === 'remove'
      ? node.querySelector<HTMLButtonElement>('.act-foot button:last-child')
      : buttons().find(b => b.dataset.command === returnTo && returnTo) ?? node.querySelector<HTMLButtonElement>('[data-command]')
    node.scrollTop = 0
    first?.focus({ preventScroll: true })
    if (first && first.offsetTop + first.offsetHeight > node.clientHeight) node.scrollTop = first.offsetTop
  }, [anchor, invoker, cap, cursor, plus, source, sheet, returnTo, item])
  return <div ref={box} className={'actions-pop' + (plus ? ' rich plus' : design === 'b' ? ' rich' : '') + (sheet ? ' sheet' : '')}
    data-placement={plus ? sheet ? 'sheet' : cursor ? 'cursor' : 'original' : undefined}
    data-popup={item.id} role={menu ? 'menu' : 'dialog'} aria-label={item.title}
    aria-describedby={!menu && summary ? 'act-summary' : undefined}
    aria-modal={menu ? undefined : true}
    onMouseDown={e => { if (e.button === 2 && !e.shiftKey) e.preventDefault() }}
    onContextMenu={e => { if (!e.shiftKey) e.preventDefault() }}
    onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
      const all = buttons()
      const i = all.indexOf(document.activeElement as HTMLButtonElement)
      if (e.key === 'Tab' && menu) { close(); return }
      const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1
        : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1
        : e.key === 'Tab' ? i + (e.shiftKey ? -1 : 1) : undefined
      if (next !== undefined) {
        e.preventDefault()
        all[(next + all.length) % all.length]?.focus()
      }
    }}>
    <div className="act-heading" role="presentation">
      <div><strong>{item.title}</strong><span>{detail ? detail.fact : item.kind}</span></div>
      {!menu && <button aria-label="Close actions" onClick={close}><Close /></button>}
    </div>
    {(!menu || item.confirm) && summary && <p id="act-summary" className="act-summary">{summary}</p>}
    <div className="act-list" role="presentation">
      {item.actions.map((a, i) => {
        const Icon = icons[a.icon]
        const group = i > 0 && (a.icon === 'info' || a.icon === 'remove')
        return <button key={i} data-command={a.label} data-group={group} data-icon={a.icon}
          tabIndex={menu ? i === 0 ? 0 : -1 : 0} role={menu ? 'menuitem' : undefined}
          aria-disabled={!!a.disabled} onClick={() => { if (!a.disabled) choose(a) }}>
          <Icon /><span>{a.label}{a.disabled && <small>{a.disabled}</small>}</span>
        </button>
      })}
    </div>
    {back && <div className="act-foot">
      <button onClick={back}><Back />Back</button>
      <button onClick={close}>Cancel</button>
    </div>}
  </div>
}
