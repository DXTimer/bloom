import { useEffect, useRef, useState } from 'react'
import type { Suggestion } from '#shared/bots/look-around/bot-look-around'

/** Whether the pointer or the focus is in the list. Asked of the page again on every move: a row that
 *  goes away under them sends no leave or blur. */
function useInList() {
  const ref = useRef<HTMLDivElement>(null)
  const [inList, setInList] = useState(false)
  useEffect(() => {
    if (!inList) {
      return undefined
    }
    const check = (): void => {
      const list = ref.current
      setInList(
        list !== null &&
          (list.querySelector(':hover') !== null || list.contains(document.activeElement))
      )
    }
    const events = ['pointermove', 'focusin'] as const
    events.forEach((name) => document.addEventListener(name, check))
    document.documentElement.addEventListener('pointerleave', check)
    return () => {
      events.forEach((name) => document.removeEventListener(name, check))
      document.documentElement.removeEventListener('pointerleave', check)
    }
  }, [inList])
  const enter = (): void => setInList(true)
  return { inList, props: { ref, onPointerEnter: enter, onFocus: enter } }
}

/** The suggestions as they stand, but while the pointer or the focus is in the list one that goes by
 *  itself stays in its place. One the owner started or dismissed goes at once. */
export function useHeldSuggestions(items: readonly Suggestion[]): {
  shown: readonly Suggestion[]
  acted: (id: string) => void
  listProps: ReturnType<typeof useInList>['props']
} {
  const { inList, props } = useInList()
  const [drawn, setDrawn] = useState(items)
  const [actedOn, setActedOn] = useState<ReadonlySet<string>>(new Set())
  if (!inList && drawn !== items) {
    setDrawn(items)
  }
  const listed = new Map(items.map((item) => [item.id, item]))
  const kept = drawn.flatMap((item) => listed.get(item.id) ?? (actedOn.has(item.id) ? [] : item))
  const keptIds = new Set(kept.map(({ id }) => id))
  return {
    shown: inList ? [...kept, ...items.filter(({ id }) => !keptIds.has(id))] : items,
    acted: (id) => setActedOn((ids) => new Set(ids).add(id)),
    listProps: props
  }
}
