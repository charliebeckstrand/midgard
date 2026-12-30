import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from 'auth'
import { getSession, requireSession } from 'auth'
import { seed } from 'shared/queries'
import { AppearanceProvider } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, vi } from 'vitest'
import Page, { generateMetadata } from '../../app/collection/[id]/page'
import { readOwnCollection, readSharedCollection } from '../server/collection'
import type { VinylRecord } from '../types'
import { FOLDERS, makeRecord } from './fixtures'

export { generateMetadata, readOwnCollection }

vi.mock('auth', () => ({
	getSession: vi.fn(),
	requireSession: vi.fn(),
}))

vi.mock('@/server/collection', () => ({
	readOwnCollection: vi.fn(),
	readSharedCollection: vi.fn(),
}))

const missingError = vi.hoisted(() => new Error('not found'))

/** The address of the request, after its path. */
const requestAddress = vi.hoisted(() => ({ search: '' }))

/** The collection of the user `ann`. */
const collectionId = vi.hoisted(() => 'ann')

vi.mock('next/navigation', () => ({
	usePathname: () => `/collection/${collectionId}`,
	useSearchParams: () => new URLSearchParams(requestAddress.search),
	notFound: () => {
		throw missingError
	},
}))

/** The cookies of the request, by name. */
const cookies = vi.hoisted(() => new Map<string, { value: string }>())

vi.mock('next/headers', () => ({ cookies: async () => cookies }))

export const missing = missingError
export const address = requestAddress
export const ID = collectionId
export const requestCookies = cookies

const ann = {
	user: { id: 'u1', email: 'ann@example.com', name: null, is_verified: true },
} as Session

/** Who asks for the page. */
export type Reader = 'the owner' | 'another user' | 'a guest'

/** What the collection at the address has, or that no collection is there. */
type Stored = { records?: VinylRecord[]; exists?: boolean }

/** Answers the reads of the page for `reader`, as the server does. */
export function answer(reader: Reader, { records = [makeRecord()], exists = true }: Stored = {}) {
	const session = reader === 'a guest' ? undefined : ann

	vi.mocked(getSession).mockResolvedValue(session)

	vi.mocked(requireSession).mockImplementation(async (returnTo) => {
		if (session) return session

		throw new Error(`redirect to /login for ${returnTo}`)
	})

	const lists = { records, folders: FOLDERS }

	vi.mocked(readOwnCollection).mockResolvedValue(
		reader === 'the owner'
			? { records: seed(records), folders: seed(FOLDERS), user: ann.user }
			: undefined,
	)

	vi.mocked(readSharedCollection).mockResolvedValue(exists ? lists : undefined)
}

export const open = (query = {}) =>
	Page({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve(query) })

/** The page in the providers of the root layout, because its settings read the appearance when they load. */
export const page = async (client = new QueryClient()) => (
	<QueryClientProvider client={client}>
		<AppearanceProvider>
			<UIProvider>{await open()}</UIProvider>
		</AppearanceProvider>
	</QueryClientProvider>
)

beforeEach(() => {
	requestCookies.clear()

	address.search = ''

	// The tests of the server markup write the document themselves, and the tests run in any order.
	document.body.replaceChildren()
})
