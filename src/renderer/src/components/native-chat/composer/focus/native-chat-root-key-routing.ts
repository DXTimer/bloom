import { BOT_ITEM_CHOICES_ATTRIBUTE } from '@/components/bots/items/comments/bot-item-comment-typing'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { pasteNativeChatPlainTextOnMacChord } from '@/components/native-chat/paste/native-chat-plain-text-paste-chord'
import type { NativeChatComposerHandle } from '@/store/native-chat/mounted-composers/native-chat-composer-handle'
import {
  shouldFocusNativeChatComposerFromEditingKey,
  shouldFocusNativeChatInputForPaste,
  shouldRedirectNativeChatTyping,
  type KeyboardRedirectEvent
} from '@/lib/text-input/focus/native-chat-typing-redirect'

type NativeChatRootKeyEvent = KeyboardRedirectEvent & {
  preventDefault: () => void
  stopPropagation: () => void
}

/** A digit on a focused question card that names one of its rows: the card's own listener takes it. */
function picksQuestionReply(event: NativeChatRootKeyEvent): boolean {
  if (!/^[1-9]$/.test(event.key) || event.metaKey || event.ctrlKey || event.altKey) {
    return false
  }
  const card =
    event.target instanceof Element ? event.target.closest('[data-bot-question-card]') : null
  const rows = card?.querySelector<HTMLElement>(`[${BOT_ITEM_CHOICES_ATTRIBUTE}]`)
  return Number(event.key) <= Number(rows?.getAttribute(BOT_ITEM_CHOICES_ATTRIBUTE) ?? 0)
}

export function routeNativeChatRootKeyToInput(
  event: NativeChatRootKeyEvent,
  composer: NativeChatComposerHandle | null,
  questionAnswerInput: HTMLInputElement | HTMLTextAreaElement | null
): void {
  // A focused transcript or code box owns Space paging; typing elsewhere still reaches the composer.
  if (
    event.key === ' ' &&
    event.target instanceof HTMLElement &&
    event.target.matches('[data-native-chat-scroll], [data-native-chat-code-content]') &&
    event.target.ownerDocument.activeElement === event.target
  ) {
    return
  }
  if (picksQuestionReply(event)) {
    return
  }
  // Editing keys outside inputs focus the composer without inserting text.
  if (shouldFocusNativeChatComposerFromEditingKey(event)) {
    composer?.focus()
    return
  }
  const platform = getShortcutPlatform()
  if (shouldFocusNativeChatInputForPaste(event, platform)) {
    ;(composer ?? questionAnswerInput)?.focus()
    pasteNativeChatPlainTextOnMacChord(event)
    return
  }
  if (!shouldRedirectNativeChatTyping(event, platform === 'darwin')) {
    return
  }
  // Let Chromium deliver the first character or IME composition to the newly focused editor.
  if (composer?.focus()) {
    event.stopPropagation()
  }
}
