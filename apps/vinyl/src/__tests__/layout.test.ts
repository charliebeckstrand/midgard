import { describe, expect, it, vi } from 'vitest'
import { metadata } from '../../app/layout'

vi.mock('shared/providers', () => ({ AppProviders: () => null }))

describe('the metadata of the layout', () => {
	it('names the app in the preview of a link that needs a session, as a message app gets the sign-in page', () => {
		expect(metadata.openGraph?.title).toBe('Vinyl')
	})

	it('gives the picture of a link preview a full address', () => {
		expect(String(metadata.metadataBase)).toBe('https://vinyl.ivoryimage.dev/')
	})
})
