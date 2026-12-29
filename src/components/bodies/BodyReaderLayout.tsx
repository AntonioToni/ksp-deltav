import { styled } from '@mui/material/styles'
import { workspaceSheets } from '../../responsive'
import { surfaces } from '../../theme'

// Scope the native list, disclosure and reference typography to this workspace.
const BodyReaderLayout = styled('section')`
  --accent: ${({ theme }) => theme.palette.primary.main};
  --muted: ${({ theme }) => theme.palette.text.secondary};
  --text: ${({ theme }) => theme.palette.text.primary};
  --line: 1px solid ${surfaces.border};
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-columns: clamp(294px, 24vw, 360px) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  color: var(--text);
  background: ${surfaces.canvas};
  font-size: .9375rem;
  line-height: 1.42;
  overflow-wrap: anywhere;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  h2, h3, ul, dl, dd, p { margin: 0; }
  h2, h3 { font-weight: 500; line-height: 1.3; }
  ul { padding: 0; list-style: none; }
  small { display: block; font-size: .875rem; color: var(--muted); font-weight: 400; }
  svg { font-size: 20px; }
  button, a {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 44px; min-height: 44px; max-width: 100%; gap: 8px;
    padding: 0; border: 0; border-radius: 10px;
    background: transparent; color: var(--accent); cursor: pointer;
    font: inherit; font-weight: 500; text-align: left; overflow-wrap: anywhere;
    &:hover { background: ${surfaces.overlay}; }
  }
  a { text-underline-offset: 3px; font-weight: 400; }
  button:focus-visible, a:focus-visible, h2:focus-visible, .body-search:focus-within {
    outline: 2px solid ${surfaces.focus};
    outline-offset: 2px;
  }
  .record-status, .jump:not(:focus) {
    position: absolute; clip-path: inset(50%); overflow: hidden;
    width: 1px; height: 1px; min-width: 0; min-height: 0;
  }
  .jump:focus {
    position: absolute; inset: 5px auto auto 5px; z-index: 1;
    padding: 0 12px; background: ${surfaces.overlay};
  }
  .body-notice {
    grid-column: 1 / -1; padding: 10px 16px; max-height: 25dvh; overflow-y: auto;
    background: ${surfaces.overlay}; border-bottom: var(--line);
  }
  aside, article { grid-row: 2; min-width: 0; min-height: 0; }
  article, .body-list, aside header {
    overscroll-behavior: contain; overflow-y: auto; overflow-anchor: none; scroll-padding: 6px;
  }
  aside {
    display: flex; flex-direction: column;
    background: ${surfaces.panel}; border-right: var(--line);
  }
  aside header {
    flex: none; max-height: 65%; padding: 12px 18px 16px;
    border-bottom: var(--line);
    small:not(:empty)[role="status"] { margin-top: 10px; }
  }
  .browser-title {
    display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-height: 44px;
    margin-bottom: 8px;
    h2 { font-size: 1.25rem; margin-right: auto; }
  }
  .body-search {
    min-height: 46px; display: flex; border-radius: 12px; margin-top: 6px;
    background: ${surfaces.inset}; border: 1px solid ${surfaces.controlBorder};
    label { position: relative; display: flex; align-items: center; flex: 1; min-width: 0; color: var(--muted); }
    svg { margin-inline: 12px; }
    span { position: absolute; left: 44px; pointer-events: none; font-size: 1rem; }
    input {
      flex: 1; min-width: 0; min-height: 44px; padding: 4px 6px 4px 0;
      font: inherit; font-size: 1rem; color: var(--text); background: transparent; outline: none; border: none;
      &::-webkit-search-cancel-button { display: none; }
    }
    input:focus + span, input:not(:placeholder-shown) + span {
      left: 12px; top: -.72em; background: ${surfaces.inset}; padding-inline: 3px; font-size: .8125rem;
    }
  }
  .body-list {
    flex: 1; padding: 12px 12px max(16px, env(safe-area-inset-bottom));
  }
  .body-row {
    display: flex; align-items: center; min-height: 48px; margin-bottom: 3px; border-radius: 10px;
    &:hover { background: ${surfaces.overlay}; }
    &[data-current="true"] { background: ${surfaces.selected}; color: ${surfaces.focus}; }
    .branch { width: 44px; flex: none; color: var(--muted); }
    button:hover { background: ${surfaces.control}; }
    .body-choice {
      justify-content: flex-start; flex: 1; min-width: 0; min-height: 48px;
      color: inherit; gap: 10px; padding: 7px 10px 7px 2px;
      svg { margin-left: auto; }
      small { margin-top: 3px; }
    }
    &[data-current="true"] small { color: var(--text); }
  }
  .empty-search { padding: 10px; }

  article {
    --gutter: clamp(20px, 3.2vw, 56px);
    padding: 14px max(var(--gutter), (100% - 1120px) / 2) max(24px, env(safe-area-inset-bottom));
  }
  .trail, .trail nav, .trail nav > span {
    display: flex; align-items: center; gap: 6px;
    color: var(--muted); min-width: 0; max-width: 100%;
  }
  .trail, .trail nav { flex-wrap: wrap; }
  .trail {
    min-height: 56px; padding-bottom: 10px; border-bottom: var(--line);
    nav > span > button { padding: 0 4px; }
    nav > span > svg { font-size: 16px; }
  }
  .identity {
    display: flex; flex-wrap: wrap; align-items: center;
    gap: 16px clamp(36px, 6vw, 96px); margin-block: 24px;
    color: var(--muted);
  }
  .body-name {
    min-width: 0; display: flex; align-items: center; gap: 24px; font-size: 1.0625rem;
    h2 { color: var(--text); font-size: 2.375rem; margin-bottom: 4px; }
    img { width: 144px; height: 144px; flex: none; object-fit: contain; }
  }
  .children, .children ul {
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
    min-width: 0;
  }
  .children {
    gap: 10px 14px;
    > span { color: var(--text); }
    li { min-width: 0; }
    button {
      background: ${surfaces.panel}; border: var(--line); padding: 0 10px; border-radius: 12px;
      &:hover { background: ${surfaces.selected}; }
    }
  }
  .fact-panels {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start; gap: 20px;
  }
  .facts {
    padding: 18px 20px 10px; background: ${surfaces.inset}; border: var(--line); border-radius: 12px;
    h3 {
      display: flex; gap: 10px; align-items: center;
      padding-bottom: 13px; font-size: 1.125rem;
      svg { color: var(--accent); }
    }
    section + section { margin-top: 18px; }
    dl { border-bottom: var(--line); }
    dl > div {
      display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px;
      border-top: var(--line); padding-block: 10px;
    }
    dt, p { color: var(--muted); }
    p { margin-bottom: 10px; }
    dd { font-weight: 500; text-align: right; margin-left: auto; }
    dd small { margin-top: 2px; }
  }
  .body-sources {
    margin-top: 4px; font-size: .875rem;
    button[aria-expanded="true"] svg:last-of-type { transform: rotate(180deg); }
    a { display: flex; justify-content: flex-start; padding-block: 6px; }
    p { margin-block: 8px; }
  }
  .effective {
    margin-top: 20px;
    h3 { color: ${({ theme }) => theme.palette.warning.main}; }
    dl { border: none; }
  }
  footer {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    color: var(--muted); gap: 6px 16px; margin-top: 16px; font-size: .875rem;
    .credits { display: flex; align-items: center; flex-wrap: wrap; column-gap: 12px; }
  }
  .find-end { display: none; }
  .empty-reader { margin: 20px 0; p { margin-top: 12px; } }

  @media (max-width: 1279px) {
    article { --gutter: 20px; }
    .fact-panels { gap: 14px; }
    .facts { padding: 14px 14px 8px; }
  }
  ${workspaceSheets} {
    grid-template-columns: minmax(0, 1fr);
    aside { border-right: none; }
    aside header { padding: 6px 14px 12px; }
    article { padding-top: 6px; }
    .trail { justify-content: space-between; padding-bottom: 6px; }
    .identity { margin-block: 18px; gap: 12px 36px; }
    .body-name { gap: 16px; }
    .body-name img { width: 110px; height: 110px; }
  }
  @media (max-width: 760px) {
    article { --gutter: 16px; }
    .body-name {
      font-size: .9375rem;
      h2 { font-size: clamp(1.375rem, 7.5vw, 1.8125rem); }
      img { width: 96px; height: 96px; }
    }
    .children { width: 100%; justify-content: space-between; }
    .fact-panels { grid-template-columns: minmax(0, 1fr); gap: 20px; }
    .facts h3 { font-size: 1.0625rem; }
  }
  @media (max-height: 600px) {
    .find-end { display: inline-flex; margin-top: 16px; }
  }
  @media (max-width: 359px) {
    article { --gutter: 12px; }
    .body-name img { width: 80px; height: 80px; }
    .body-name { gap: 10px; }
    .body-list { padding-inline: 8px; }
  }
`

export default BodyReaderLayout
