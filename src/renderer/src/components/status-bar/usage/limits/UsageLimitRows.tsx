import { UsageMeterRow } from './UsageMeterRow'
import { usePercentText } from './use-percent-text'
import type { UsageLimit } from './usage-limits'

/** An agent's limits, the same in Studio's Usage panel and in the status bar's Usage menu. */
export function UsageLimitRows({ limits }: { limits: readonly UsageLimit[] }): React.JSX.Element {
  const percentText = usePercentText()
  return (
    <>
      {limits.map((limit) => (
        <UsageMeterRow
          key={limit.id}
          label={limit.label}
          remark={limit.reset}
          value={limit.usedPercent === null ? null : percentText(limit.usedPercent)}
          usedPercent={limit.usedPercent}
          high={limit.high}
          passedPercent={limit.passedPercent}
          blocked={limit.blocked}
        />
      ))}
    </>
  )
}
