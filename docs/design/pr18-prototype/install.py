"""Mount the review in a disposable archive, outside any Git checkout."""
from hashlib import sha256
from pathlib import Path
import shutil
import sys

root = Path(sys.argv[1]).resolve()
if any((p / '.git').is_file() or (p / '.git/HEAD').exists() for p in (root, *root.parents)):
    raise SystemExit('Use git archive outside all worktrees.')
entry = root / 'src/main.tsx'
if entry.resolve() != entry or sha256(entry.read_bytes()).hexdigest() != 'aae8510af87f2e2053c69a68a5716a74a8baf9c24b7982d8e9879104db09b954':
    raise SystemExit('Expected the original main entry at ab63dfa.')
for name in ['TimelineReview.tsx', 'Chart.tsx', 'scenario.ts', 'probes.ts', 'review.css']:
    dest = root / 'src/workspaces' / name
    if dest.resolve() != dest or dest.exists():
        raise SystemExit('Use a fresh archive.')
    shutil.copyfile(Path(__file__).parent / name, dest)
# Never mount App or PlanningLifecycle. Only the theme and presentation components are shared.
entry.write_text(entry.read_text().replace("import App from './App'", "import App from './workspaces/TimelineReview'"))
