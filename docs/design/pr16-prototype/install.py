"""Mount the two mockups in an untracked git archive of 1560ed7. Never run on deployment."""
import hashlib
from pathlib import Path
import shutil
import sys

here = Path(__file__).resolve().parent
root = Path(sys.argv[1]).resolve()
if any((p / '.git').is_file() or (p / '.git/HEAD').exists() for p in (root, *root.parents)):
    raise SystemExit('Use git archive outside all worktrees.')
src = root / 'src'
app = src / 'App.tsx'
map_view = src / 'components/signals/SignalOrbitMap.tsx'
types = src / 'components/RelayBodyCharacteristics.tsx'
for file, digest in [
    (app, '761d644f26167a7547cb7d2c1a5560e71c542fc2965eca6b0e0d26871a5aa857'),
    (map_view, '65ae08e8c5430438b043f097b6b47a38a2024f32f11d0aba8d6e93f03a9d45ee'),
    (types, '1ae0ffd7a4e95446c902e8dbe84e5178aaacd67461ae976c70a48963f5ab6616'),
]:
    if file.is_symlink() or file.resolve() != file or hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        raise SystemExit(f'Expected an unmodified archive of 1560ed7 at {file}')

for name in ('BodiesReview.tsx', 'review.css'):
    target = src / 'workspaces' / name
    if target.resolve() != target or target.exists():
        raise SystemExit('Use a fresh archive.')
    shutil.copyfile(here / name, target)

# Reuse the current labels without maintaining a second type or portrait registry.
types.write_text(types.read_text().replace('const referenceTypes:', 'export const referenceTypes:'))
app.write_text(app.read_text().replace("lazy(() => import('./workspaces/Bodies'))",
    "lazy(() => new URLSearchParams(location.search).has('study')"
    " ? import('./workspaces/BodiesReview') : import('./workspaces/Bodies'))"))
legend = '{states.map(state => <Typography'
map_view.write_text("import { BodyInfo } from '../../workspaces/BodiesReview'\n" +
    map_view.read_text().replace(legend, '<BodyInfo scene={scene} />\n        ' + legend)
    .replace("py: .75, gap: 1.25, flexWrap: 'wrap'", "py: .75, gap: 1.25, alignItems: 'center', flexWrap: 'wrap'"))
