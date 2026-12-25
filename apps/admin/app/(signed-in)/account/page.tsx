import type { AccountPageProps } from 'shared/account/page'
import { AccountPage } from 'shared/account/page'

export { accountMetadata as metadata } from 'shared/account/page'

/**
 * Account page of each signed-in user, from `shared`. The sign-in page of the
 * app shows the GitHub and Google sign-in, so a user can connect an account.
 */
export default function Page({ searchParams }: Pick<AccountPageProps, 'searchParams'>) {
	return <AccountPage searchParams={searchParams} connect />
}
