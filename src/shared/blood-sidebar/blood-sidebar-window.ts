/** What the Blood sidebar's own window tells the Orca window; `told` numbers are in blood/sidebar/feed.blood. */
export type BloodWindowNews =
  | { kind: 'told'; what: number; at: number; x: number; y: number }
  /** The person closed it. */
  | { kind: 'closed' }
  /** It could not start, or stopped by itself. */
  | { kind: 'failed' }

export type BloodMenuLine = {
  label?: string
  line?: boolean
  checked?: boolean
  danger?: boolean
  off?: boolean
  /** Opens another menu in its place. */
  more?: boolean
}
export type BloodWindowMenu = { x: number; y: number; items: BloodMenuLine[] }
