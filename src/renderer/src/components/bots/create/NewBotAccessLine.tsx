import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '#shared/bot-types'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import { botStartingPermission } from '#shared/bots/access/bot-access-reach'
import { botAgentLabel } from '../core/bot-presentation'
import { useBotNewChatPermission } from '../settings-view/use-bot-new-chat-permission'

/** What the new bot may do on this computer, in words; the picker shows it only as an icon. */
export function NewBotAccessLine({
  bot
}: {
  bot: Pick<Bot, 'agent' | 'permissionMode'> & { hostId: ExecutionHostId }
}): React.JSX.Element {
  const t = useTranslate()
  const { mode, fixed } = botStartingPermission(bot, useBotNewChatPermission(bot))
  const agent = botAgentLabel(bot.agent)
  const Icon = mode === 'full-access' ? ShieldAlert : ShieldCheck
  const words = fixed
    ? t(
        'bloom.newBot.access.cannotAsk',
        'Access: everything you can do here. {{agent}} has no way to ask first.',
        { agent }
      )
    : mode === 'full-access'
      ? t(
          'bloom.newBot.access.full',
          'Access: runs commands and changes files without asking. Change it under Agent.'
        )
      : mode === 'auto'
        ? t(
            'bloom.newBot.access.auto',
            'Access: does what looks safe by itself, and asks you before the rest.'
          )
        : mode === 'accept-edits'
          ? t(
              'bloom.newBot.access.edits',
              'Access: changes files by itself, and asks you before other commands.'
            )
          : mode === 'ask'
            ? t(
                'bloom.newBot.access.ask',
                'Access: asks you before it runs commands or changes files.'
              )
            : t('bloom.newBot.access.own', 'Access: as set in {{agent}} itself.', { agent })
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden />
      {words}
    </p>
  )
}
