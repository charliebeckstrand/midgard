import { takeLinkSecrets } from 'shared/link-secrets'
import { expect, it, vi } from 'vitest'

vi.mock('shared/link-secrets', () => ({ takeLinkSecrets: vi.fn() }))

it('takes the secret of an emailed link out of the address before the page hydrates', async () => {
	await import('../../instrumentation-client')

	expect(takeLinkSecrets).toHaveBeenCalledOnce()
})
