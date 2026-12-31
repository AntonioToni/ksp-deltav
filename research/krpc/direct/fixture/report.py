"""Summarize synthetic benchmark output only, with an explicit CSV allowlist."""
import csv
import json
import math
from pathlib import Path
import re
import sys

INPUT = Path(sys.argv[1])
OUTPUT = Path(sys.argv[2])
OUTPUT.mkdir(exist_ok=True, parents=True)
PHASES = ('dispatch flight opening axes identity bodies vessels markers closing '
          'validation decode delivery render schedule').split()


def read(name):
    with (INPUT / (name + '.jsonl')).open() as source:
        for line in source:
            yield json.loads(line)


def fields(row, names):
    return {key: row.get(key) for key in names.split()}


def save(name, rows):
    columns = list(dict.fromkeys(key for row in rows for key in row))
    assert rows and columns
    with (OUTPUT / ('hybrid-' + name + '.csv')).open('w', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=columns, lineterminator='\n')
        writer.writeheader()
        for row in rows:
            for value in row.values():
                if value is None:
                    continue
                if isinstance(value, str):
                    assert re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9. /:+_-]*', value)
                else:
                    assert math.isfinite(value) and value >= 0
            writer.writerow(row)
    print(name, len(rows))


channels = []
timings = []


def channel(key, name, data):
    if not data:
        return
    assert data['n'] == data['accepted'] + data['rejected']
    assert data['rejected'] == sum(data[k] for k in ('skew', 'duration', 'timeout', 'expired'))
    assert data['peak'] <= 16 and data['unavailableMs'] <= data['elapsed'] + .01
    if data['accepted']:
        assert 0 <= data['maxAge'] < 3000
        assert data.get('limit', 0) < 50000 and data.get('speedLimit', 0) < 100
        if not data['rejected']:
            assert data['span'] <= 1
    index = dict(run=key, channel=name)
    channels.append({
        **index, **fields(data, 'n accepted rejected skew duration timeout expired median p95 max '
                          'medianAge age maxAge span peak cadence calls requested actual elapsed '
                          'unavailableMs scoped verified position velocity limit speedLimit'),
    })
    for phase in PHASES:
        if phase in data['timings']:
            stats = data['timings'][phase]
            assert 0 < stats['n'] <= 120 and stats['median'] <= stats['p95'] <= stats['max']
            timings.append({**index, 'phase': phase, **fields(stats, 'n median p95 max')})


def local(row):
    model = row.get('model', {})
    return {'modelMs': model.get('cpu'), 'evaluations': model.get('runs'), 'modelMaxMs': model.get('max'),
            'graphMs': model.get('graphMs'), 'points': model.get('points')}


def paired():
    discovery = []
    runs = []
    # Each protocol/strategy pair has 4, 3, 1, 1, 12 and 12 setups respectively.
    for group, count, setups in [('body', 48, 16), ('fleet', 56, 12), ('mixed', 32, 4),
                                 ('sustained', 4, 4), ('discovery', 0, 48), ('warp', 60, 48)]:
        if '--partial' in sys.argv and group not in sys.argv[3:]:
            continue
        before = len(discovery)
        keys = set()
        for r in read(group):
            common = {'group': group, **fields(r, 'protocol strategy B n region warp stall')}
            assert r['protocol'] in (2, 3) and r['strategy'] in ('hybrid', 'baseline')
            if 'task' not in r:
                v = r['n']
                fixed = 207 if r['B'] == 17 else 848
                if v == 1001:
                    assert r['mode'] == 'capacity-rejected' and r['wire'] == 846
                else:
                    assert r['calls'] == r['wire'] == fixed + (6 if fixed + v * 6 <= 6207 else 5) * v
                    assert r['peak'] <= 16
                discovery.append({**common, **fields(r, 'trial mode wire peak durationMs inventoryMs modelMs')})
                continue
            key = 'R' + str(1 + len(runs))
            cell = tuple(r[k] for k in 'protocol strategy B n region warp stall task s t delay'.split())
            assert cell not in keys, (group, cell)
            keys.add(cell)
            runs.append({'run': key, **common, **fields(r, 'task mode s t delay seconds checks measured wire requested '
                         'bodyCalls wall perSecond perMinute browserMs coreMs rssKiB heapBefore heapAfter '
                         'frames p95Frame maxFrame stallAccepted stallSpan recovered'), **local(r)})
            if r['strategy'] == 'hybrid' and r['task'] in ('model', 'system', 'clock'):
                assert not r['bodyCalls'] and r['primary']['calls'] == 7
            if r['stall']:
                assert r['primary']['n'] == 4 and r['recovered'] <= 3
            if not r['seconds']:
                # One warmup and four complete brackets. Check the two
                # independent counters even on skew and recovery runs.
                bodies = r['measured']
                expected = 12 + 2 * bodies + 19 * r['s'] if bodies else 7
                assert r['wire'] == r['requested'] == 5 * expected
                assert r['bodyCalls'] == 5 * 2 * bodies
            for name in ('primary', 'background', 'validation'):
                channel(key, name, r.get(name))
        assert len(keys) == count, (group, len(keys))
        assert len(discovery) - before == setups, (group, len(discovery) - before)
    if '--partial' not in sys.argv:
        assert len(discovery) == 132 and len(runs) == 200
    save('discovery', discovery)
    save('runs', runs)


def interaction():
    reports = []
    seen = set()
    for name in ('chromium-base', 'chromium', 'firefox'):
        for r in read(name):
            engine = r['engine'].lower().split()[0].split('/')[0]
            assert engine == ('firefox' if name == 'firefox' else 'chromium')
            assert r['strategy'] in ('hybrid', 'baseline') and r['protocol'] in (2, 3)
            assert type(r['compact']) is bool
            if 'control' in r:
                assert r['control'] in ('idle', 'disconnected', 'scrub')
                assert r['control'] != 'scrub' or r['strategy'] == 'hybrid'
                condition = r['control']
            else:
                assert r['rendering'] in ('normal', 'reduced') and type(r['moving']) is bool
                condition = (r['rendering'], r['moving'])
            cell = (engine, r['strategy'], r['protocol'], r['compact'], condition)
            assert cell not in seen, cell
            seen.add(cell)
            key = 'I' + str(1 + len(reports))
            row = {'run': key, **fields(r, 'engine compact protocol strategy control rendering moving generated '
                   'wall frames frameMedian frameP95 frameMax heap endHeap calls wire browserMs'), **local(r)}
            if r.get('control') == 'scrub':
                for metric in ('switch', 'scrub', 'fit'):
                    row[metric + 'MedianMs'] = r[metric]['median']
                    row[metric + 'MaxMs'] = r[metric]['max']
            elif 'rendering' in r:
                assert r['n'] == 4 and r['wire'] == 5 * r['calls']
                assert r['calls'] == (37 if r['strategy'] == 'hybrid' else 161)
                row['perSecond'] = round(1000 * r['wire'] / r['wall'], 5)
                row['perMinute'] = round(60000 * r['wire'] / r['wall'], 5)
                channel(key, 'input', r)
            else:
                assert r['calls'] == 0
            reports.append(row)
    assert len(reports) == 104
    save('input', reports)


if __name__ == '__main__':
    paired()
    if '--paired-only' not in sys.argv and '--partial' not in sys.argv:
        interaction()
    save('channels', channels)
    save('phases', timings)
    save('geometry', [fields(row, 'protocol profile dates bodies compared blocked unknown positionM velocityMps '
                             'distanceM signal efficiency scienceBps') for row in read('geometry')])
