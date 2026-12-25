'use client'

import type { User } from 'auth'
import { CircleUserRound, LogOut, MailCheck } from 'lucide-react'
import { Icon } from 'ui/icon'
import { MenuDescription, MenuItem, MenuLabel, MenuSeparator, MenuText } from 'ui/menu'
import { useIntl } from 'ui/primitives/intl'
import { signOut } from './account'
import { menuMessages } from './menu-messages'
import { useSendVerification } from './use-send-verification'

/**
 * The user menu item that sends a verification link, and a separator below it.
 * It renders nothing when the email of the user is verified.
 *
 * @remarks The item stays open when you select it, and its label shows the
 * result. While the request runs, and after the link is sent, the item is
 * disabled. Thus a second press sends no second request, which the gateway
 * refuses. Put it directly above
 * {@link AccountMenuItem}.
 */
export function VerifyEmailMenuItem({ user }: { user: User }) {
	const intl = useIntl()

	const { send, disabled, result } = useSendVerification()

	if (user.is_verified) return null

	return (
		<>
			<MenuItem onAction={send} disabled={disabled} closeOnAction={false}>
				<Icon icon={<MailCheck />} />
				<MenuLabel>{result ?? intl.formatMessage(menuMessages.verifyMenu)}</MenuLabel>
			</MenuItem>

			<MenuSeparator />
		</>
	)
}

/**
 * The user menu item that opens the account page of the app, at `/account`. The
 * email of the user shows below the label, so the menu tells which account is
 * signed in. Put it directly above {@link SignOutMenuItem}.
 */
export function AccountMenuItem({ user }: { user: User }) {
	const intl = useIntl()

	return (
		<MenuItem href="/account">
			<Icon icon={<CircleUserRound />} />
			<MenuText>
				<MenuLabel>{intl.formatMessage(menuMessages.account)}</MenuLabel>
				<MenuDescription>
					<span className="truncate">{user.email}</span>
				</MenuDescription>
			</MenuText>
		</MenuItem>
	)
}

/**
 * The user menu item that signs out.
 *
 * @remarks Sign-out loads `/login` as a full page, so no data of the user stays
 * in the query cache.
 */
export function SignOutMenuItem() {
	const intl = useIntl()

	return (
		<MenuItem onAction={signOut}>
			<Icon icon={<LogOut />} />
			<MenuLabel>{intl.formatMessage(menuMessages.signOut)}</MenuLabel>
		</MenuItem>
	)
}
