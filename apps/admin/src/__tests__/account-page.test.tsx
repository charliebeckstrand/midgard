import { AccountPage } from 'shared/account/page'
import { expect, it, vi } from 'vitest'
import Page from '../../app/(signed-in)/account/page'

vi.mock('shared/account/page', () => ({ AccountPage: () => null, accountMetadata: {} }))

it('lets a user connect a GitHub or Google account', () => {
	const searchParams = Promise.resolve({})

	expect(Page({ searchParams })).toEqual(<AccountPage searchParams={searchParams} connect />)
})
