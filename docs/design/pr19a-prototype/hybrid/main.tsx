import { createRoot } from 'react-dom/client'
import { CssBaseline, ThemeProvider } from '@mui/material'
import '@fontsource/roboto/latin-400.css'
import '@fontsource/roboto/latin-500.css'
import '@fontsource/roboto/latin-700.css'
import { theme } from '../../../../src/theme'
import '../../../../src/timeline/timeline.css'
import '../study.css'
import './hybrid.css'
declare const ISOLATED_STUDY: boolean
if (typeof ISOLATED_STUDY === 'undefined' || !ISOLATED_STUDY) throw Error('Run the local study builder.')
const { default: Study } = await import('./Hybrid')
const { seed } = await import('./model')

const root = createRoot(document.getElementById('root')!)
root.render(<ThemeProvider theme={theme}><CssBaseline /><Study initial={await seed()} /></ThemeProvider>)
