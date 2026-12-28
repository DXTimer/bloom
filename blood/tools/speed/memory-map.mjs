// Where a running program's memory goes on Linux: node blood/tools/speed/memory-map.mjs PID
import { readFileSync } from 'node:fs'
const sums = new Map()
let name = ''
for (const line of readFileSync(`/proc/${process.argv[2]}/smaps`, 'utf8').split('\n')) {
  const head = /^[0-9a-f]+-[0-9a-f]+ \S+ \S+ \S+ \S+\s*(.*)$/.exec(line)
  if (head) {
    name = head[1].split('/').pop() || 'anonymous'
  } else if (line.startsWith('Pss:')) {
    sums.set(name, (sums.get(name) ?? 0) + Number(line.split(/\s+/)[1]) / 1024)
  }
}
for (const [each, mb] of [...sums].toSorted((a, b) => b[1] - a[1]).slice(0, 12)) {
  console.log(`${mb.toFixed(1).padStart(7)} MB  ${each}`)
}
