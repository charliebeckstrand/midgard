import { describe, expect, it, vi } from 'vitest'
import { generateMetadata } from '../../app/[year]/page'

vi.mock('next/navigation', () => ({
	notFound: () => {
		throw new Error('not found')
	},
}))

vi.mock('../components/level-page', () => ({ LevelPage: () => null }))

describe('generateMetadata of the page of a year', () => {
	it('gives the year as the title', async () => {
		const { title } = await generateMetadata({ params: Promise.resolve({ year: '2026' }) })

		expect(title).toBe('2026 elections')
	})

	it('gives no title for a year with no election', async () => {
		await expect(generateMetadata({ params: Promise.resolve({ year: '1999' }) })).rejects.toThrow(
			'not found',
		)
	})
})
