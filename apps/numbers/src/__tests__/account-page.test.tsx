import { AccountFrame } from 'shared/account'
import { AccountPage } from 'shared/account/page'
import { expect, it, vi } from 'vitest'
import Page from '../../app/account/page'

vi.mock('shared/account', () => ({ AccountFrame: () => null }))

vi.mock('shared/account/page', () => ({ AccountPage: () => null, accountMetadata: {} }))

it('shows the account page in the frame of the app, with no new GitHub or Google account', () => {
	const searchParams = Promise.resolve({})

	expect(Page({ searchParams })).toEqual(
		<AccountFrame app="Numbers">
			<AccountPage searchParams={searchParams} />
		</AccountFrame>,
	)
})
