"""Install the local review only in a clean disposable PR 18B archive."""
from hashlib import sha256
from pathlib import Path
import shutil
import sys
from signals import install

root = Path(sys.argv[1]).resolve(strict=True)
if any((p / '.git').is_file() or (p / '.git/HEAD').exists() for p in (root, *root.parents)):
    raise SystemExit('Use git archive outside all worktrees.')
src = root / 'src'
entry = src / 'main.tsx'
if entry.resolve() != entry or sha256(entry.read_bytes()).hexdigest() != 'aae8510af87f2e2053c69a68a5716a74a8baf9c24b7982d8e9879104db09b954':
    raise SystemExit('Expected the original main entry at b556f71.')
study = src / 'study'
study.mkdir()
for name in ['Study.tsx', 'Popup.tsx', 'contract.ts', 'placement.ts', 'mission.ts', 'signals.ts', 'review.css']:
    shutil.copyfile(Path(__file__).parent / name, study / name)
# Keep communication view changes local. No preference access, App, restore or history owner.
(src / 'utils/relayMode.ts').write_text("""export type RelayMode = 'basic' | 'advanced'
export const RELAY_MODE_STORAGE_KEY = 'unused'
export function readRelayModePreference(...args: unknown[]): RelayMode { void args; return 'basic' }
export function writeRelayModePreference(...args: unknown[]) { void args }
""")
m = src / 'components/DeltaVMap.tsx'
m.write_text(m.read_text().replace('data-body-label={body.id}', 'data-body-label={body.id} tabIndex={0}')
             .replace("pointerEvents: 'none', filter: 'brightness(1.11)", "pointerEvents: 'visiblePainted', filter: 'brightness(1.11)"))
install(root)
entry.write_text(entry.read_text().replace("import App from './App'", "import App from './study/Study'"))
