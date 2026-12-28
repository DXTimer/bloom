// Turns run.mjs's raw lines into tables: node blood/tools/speed/report.mjs RAW.jsonl
import { readFileSync } from 'node:fs'

const rows = readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
const pick = (want) =>
  rows.filter((row) => Object.entries(want).every(([key, value]) => row[key] === value))
const at = (sorted, part) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]
const show = (value) => (value >= 100 ? value.toFixed(0) : value.toFixed(1))
// macOS may refuse to count one thread; the driver then answers -1.
const known = (values) => values.filter((value) => value >= 0)
/** Median, 95th percentile and worst. */
const three = (values) => {
  const s = known(values).toSorted((a, b) => a - b)
  return s.length ? `${show(at(s, 0.5))} / ${show(at(s, 0.95))} / ${show(s.at(-1))}` : '-'
}
/** Median and the middle half. */
const middle = (values) => {
  const s = known(values).toSorted((a, b) => a - b)
  return s.length
    ? `${show(at(s, 0.5))} (${show(at(s, 0.25))}-${show(at(s, 0.75))}, max ${show(s.at(-1))})`
    : '-'
}
const table = (head, body) => {
  console.log(`| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|`)
  for (const line of body) {
    console.log(`| ${line.join(' | ')} |`)
  }
  console.log()
}
const SIZES = [10, 100, 1000, 5000]

console.log('## Start, ms: median (middle half, max)\n')
table(
  ['kind', 'threads', 'side', 'first change', '99% of the picture', 'complete', 'CPU', 'runs'],
  ['cold', 'warm'].flatMap((kind) =>
    [...SIZES.flatMap((n) => ['A', 'B'].map((side) => [side, n])), ['empty', 0]].map(
      ([side, n]) => {
        const set = pick({ test: 'start', kind, side, n })
        return [
          kind,
          n,
          side,
          ...['first', 'near', 'complete', 'cpu'].map((key) => middle(set.map((row) => row[key]))),
          set.length
        ]
      }
    )
  )
)

console.log('## Actions, ms: median / 95th / worst\n')
table(
  [
    'action',
    'threads',
    'side',
    'first redraw',
    'last redraw',
    'redraws',
    'CPU all',
    'CPU own thread',
    'CPU rest',
    'CPU all per redraw',
    'own per redraw',
    'n'
  ],
  ['wheel', 'hover', 'select', 'fold', 'unfold', 'status'].flatMap((name) =>
    SIZES.flatMap((n) =>
      ['A', 'B'].map((side) => {
        const set = pick({ test: 'action', name, side, n }).filter((row) => row.redraws > 0)
        const of = (get) => three(set.map(get))
        return [
          name,
          n,
          side,
          of((r) => r.first),
          of((r) => r.last),
          of((r) => r.redraws),
          of((r) => r.cpu),
          of((r) => r.ui),
          of((r) => (r.ui < 0 ? -1 : r.cpu - r.ui)),
          of((r) => r.cpu / r.redraws),
          of((r) => r.ui / r.redraws),
          `${set.length}/${pick({ test: 'action', name, side, n }).length}`
        ]
      })
    )
  )
)

console.log('## Scrolling without a pause, 60 steps a second: median / 95th / worst\n')
table(
  [
    'threads',
    'side',
    'time between redraws',
    'CPU all per step',
    'CPU own thread per step',
    'steps with own thread over 16.7',
    'redraws a second'
  ],
  SIZES.slice(1).flatMap((n) =>
    ['A', 'B'].map((side) => {
      const set = pick({ test: 'scroll', side, n })
      const ui = set.flatMap((row) => row.ui)
      return [
        n,
        side,
        three(set.flatMap((row) => row.gaps)),
        three(set.flatMap((row) => row.cpu)),
        three(ui),
        `${ui.filter((each) => each > 16.67).length} of ${ui.length}`,
        middle(set.map((row) => (row.redraws / row.ms) * 1000))
      ]
    })
  )
)

console.log('## Memory of the process tree, PSS MB: median (middle half, max)\n')
table(
  ['threads', 'side', 'after start', 'after use', 'processes'],
  [...SIZES.flatMap((n) => ['A', 'B'].map((side) => [side, n])), ['empty', 0]].map(([side, n]) => {
    const set = pick({ test: 'memory', side, n })
    return [
      n,
      side,
      ...['start', 'used'].map((when) =>
        middle(set.filter((row) => row.when === when).map((row) => row.mb))
      ),
      set[0]?.processes
    ]
  })
)

console.log('## Nothing touched, % of one core: median (middle half, max)\n')
table(
  ['threads', 'spinner', 'side', 'CPU all', 'CPU own thread', 'redraws a second'],
  [
    ...[100, 5000].flatMap((n) => [0, 1].flatMap((w) => ['A', 'B'].map((side) => [side, n, w]))),
    ['empty', 0, 0]
  ].map(([side, n, working]) => {
    const set = pick({ test: 'idle', side, n, working })
    const part = (get) => middle(set.map((row) => (get(row) / row.ms) * 100))
    return [
      n,
      working ? 'yes' : 'no',
      side,
      part((r) => r.cpu),
      part((r) => r.ui),
      middle(set.map((row) => (row.redraws / row.ms) * 1000))
    ]
  })
)

if (pick({ test: 'gpu' }).length) {
  console.log('## Graphics card in use, whole Mac, %: median (middle half, max)\n')
  table(
    [
      'spinner',
      'side',
      'with the program',
      'just before, neither open',
      'difference of medians, each round'
    ],
    [0, 1].flatMap((working) =>
      ['A', 'B'].map((side) => {
        const open = pick({ test: 'gpu', side, working })
        const none = pick({ test: 'gpu', side: 'none', before: side, working })
        const median = (values) =>
          at(
            values.toSorted((a, b) => a - b),
            0.5
          )
        return [
          working ? 'yes' : 'no',
          side,
          middle(open.flatMap((row) => row.gpu)),
          middle(none.flatMap((row) => row.gpu)),
          open.map((row, i) => median(row.gpu) - median(none[i].gpu)).join(', ')
        ]
      })
    )
  )
}

const busy = rows.map((row) => row.busy).filter((each) => each !== undefined)
console.log(`Other work on the machine before each run, in cores: ${three(busy)}`)
