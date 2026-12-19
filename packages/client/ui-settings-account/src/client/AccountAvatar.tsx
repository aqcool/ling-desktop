/** Shared account picture with an icon fallback for missing or unavailable images. */
import { IconUserOutlineMedium } from '@deepseek-ai/dsh-client-ui-components/client'
import type { AccountAvatarSnapshot } from './account-avatar.ts'

/**
 * Render a decorative avatar next to the account identity.
 * @param props - shared browser load outcome and rendered-image failure reporter; absent data uses the default icon.
 * @returns picture or the default account icon.
 */
export function AccountAvatar({ avatar, avatarFailed }: {
  avatar: AccountAvatarSnapshot | undefined
  avatarFailed: (snapshot: AccountAvatarSnapshot) => void
}) {
  return avatar?.status === 'ready'
    ? <img className="size-4 shrink-0 rounded-full object-cover" src={avatar.url} alt="" referrerPolicy="no-referrer"
      onError={() => { avatarFailed(avatar) }} />
    : <IconUserOutlineMedium size={16} />
}
