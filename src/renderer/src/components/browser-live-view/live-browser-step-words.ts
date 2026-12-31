import type { Translate } from '@/i18n/use-translate'
import type { BrowserAgentStep } from '#shared/browser/automation/browser-agent-activity-contract'

/** What the agent does on the page, for a person. */
export function liveBrowserStepWords(t: Translate, { kind, target }: BrowserAgentStep): string {
  if (target) {
    const on = { target }
    switch (kind) {
      case 'open':
        return t('components.browserLiveView.step.openTarget', 'Opening {{target}}', on)
      case 'click':
        return t('components.browserLiveView.step.clickTarget', 'Clicking “{{target}}”', on)
      case 'type':
        return t('components.browserLiveView.step.typeTarget', 'Typing in “{{target}}”', on)
      case 'choose':
        return t('components.browserLiveView.step.chooseTarget', 'Choosing in “{{target}}”', on)
      case 'tick':
        return t('components.browserLiveView.step.tickTarget', 'Ticking “{{target}}”', on)
      case 'untick':
        return t('components.browserLiveView.step.untickTarget', 'Unticking “{{target}}”', on)
      case 'press':
        return t('components.browserLiveView.step.pressTarget', 'Pressing {{target}}', on)
      case 'point':
        return t('components.browserLiveView.step.pointTarget', 'Pointing at “{{target}}”', on)
      case 'drag':
        return t('components.browserLiveView.step.dragTarget', 'Dragging “{{target}}”', on)
      default:
    }
  }
  switch (kind) {
    case 'open':
      return t('components.browserLiveView.step.open', 'Opening a page')
    case 'back':
      return t('components.browserLiveView.step.back', 'Going back')
    case 'forward':
      return t('components.browserLiveView.step.forward', 'Going forward')
    case 'reload':
      return t('components.browserLiveView.step.reload', 'Loading the page again')
    case 'click':
      return t('components.browserLiveView.step.click', 'Clicking')
    case 'type':
      return t('components.browserLiveView.step.type', 'Typing')
    case 'choose':
      return t('components.browserLiveView.step.choose', 'Choosing from a list')
    case 'tick':
      return t('components.browserLiveView.step.tick', 'Ticking a box')
    case 'untick':
      return t('components.browserLiveView.step.untick', 'Unticking a box')
    case 'press':
      return t('components.browserLiveView.step.press', 'Pressing a key')
    case 'scroll':
      return t('components.browserLiveView.step.scroll', 'Scrolling')
    case 'point':
      return t('components.browserLiveView.step.point', 'Pointing at something')
    case 'drag':
      return t('components.browserLiveView.step.drag', 'Dragging something')
    case 'upload':
      return t('components.browserLiveView.step.upload', 'Adding a file')
    case 'download':
      return t('components.browserLiveView.step.download', 'Downloading a file')
    case 'look':
      return t('components.browserLiveView.step.look', 'Taking a picture of the page')
    case 'read':
      return t('components.browserLiveView.step.read', 'Reading the page')
    case 'wait':
      return t('components.browserLiveView.step.wait', 'Waiting for the page')
    case 'work':
      return t('components.browserLiveView.step.work', 'Working on the page')
  }
}
