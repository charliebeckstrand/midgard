// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { CountryFlag } from '../components/country-flag'

describe('CountryFlag', () => {
	// The SVG of a flag has no size of its own. With no height, the flag grows
	// to the width of its line.
	it('gives the flag the height of a capital letter', () => {
		const { container } = render(h(CountryFlag, { country: 'us' }))

		const classes = container.querySelector('svg')?.getAttribute('class')?.split(' ') ?? []

		expect(classes).toContain('h-[1cap]')
	})
})
