// The item page's one side gutter (16px by default, as the lists; callers like the Activity popover set
// `--bot-item-gutter`). A classic scrollbar's width comes off the right, so both edges sit at the
// gutter inset from the pane (`100cqw` is the pane, `100%` the scroller's content box).
export const BOT_ITEM_GUTTER =
  'pl-[var(--bot-item-gutter,16px)] pr-[max(0px,calc(var(--bot-item-gutter,16px)_-_(100cqw_-_100%)))]'

// The comment box's and arrows row's narrow tier, every class of it here so its one width (288px) stays
// together. Above it they sit on the gutter, their edges on the cards', padded 12px (border and padding
// 66px); the touch tool row (+, arrows and divider, mic, send) needs 221px, so under 288px they keep 12px
// sides and 8px padding.
export const BOT_ITEM_BOX_INSET = 'mx-[var(--bot-item-gutter,16px)] @max-[288px]/item-pane:mx-3'
export const BOT_ITEM_BOX_PADDING = 'p-3 @max-[288px]/item-pane:p-2'
/** The comment box's own: one line of text and Send, close to its border. */
export const BOT_ITEM_COMMENT_BOX_PADDING = 'py-1 pr-1 pl-2'
/** The box's border and padding, for the arrows row with no box. */
export const BOT_ITEM_BOX_PLAIN_PADDING =
  'px-[13px] pb-[13px] @max-[288px]/item-pane:px-[9px] @max-[288px]/item-pane:pb-[9px]'
/** Text with nothing above it, in the 8px padding: 2px lower, as far below the border as chat's composer text. */
export const BOT_ITEM_BOX_NARROW_LEAD = '@max-[288px]/item-pane:pt-0.5'
