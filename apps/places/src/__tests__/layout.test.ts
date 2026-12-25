import { describe, expect, it, vi } from 'vitest'
import { metadata } from '../../app/layout'

vi.mock('shared/providers', () => ({ AppProviders: () => null }))

describe('the metadata of the layout', () => {
	it('names the app in each link preview, as a message app gets the sign-in page', () => {
		expect(metadata.openGraph?.title).toBe('Places')
	})

	it('gives the picture of a link preview a full address', () => {
		expect(String(metadata.metadataBase)).toBe('https://places.ivoryimage.dev/')
	})
})
