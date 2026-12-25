import { AccountFrame } from 'shared/account'
import type { AccountPageProps } from 'shared/account/page'
import { AccountPage } from 'shared/account/page'

export { accountMetadata as metadata } from 'shared/account/page'

/** Account page of the signed-in user, from `shared`. */
export default function Page({ searchParams }: Pick<AccountPageProps, 'searchParams'>) {
	return (
		<AccountFrame app="Numbers">
			<AccountPage searchParams={searchParams} />
		</AccountFrame>
	)
}
