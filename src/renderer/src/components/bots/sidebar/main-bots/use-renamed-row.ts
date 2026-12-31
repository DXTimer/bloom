import { useState } from 'react'

/** The row renamed from the search results: from behind a main row it stays listed, so the new name can be
 *  seen, until something else opens or the next search. */
export function useRenamedRow(
  searchOpen: boolean,
  /** What is open now. */
  place: string | null
): [id: string | null, renamed: (id: string) => void] {
  const [row, setRow] = useState<{ id: string; place: string | null } | null>(null)
  if (row !== null && (searchOpen || row.place !== place)) {
    setRow(null)
  }
  return [row?.id ?? null, (id) => setRow({ id, place })]
}
