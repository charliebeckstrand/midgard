// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { ReportingRow } from '../components/race-summary'

describe('ReportingRow', () => {
	it('never rounds a count that is not full up to 100%', () => {
		const { container } = render(h(ReportingRow, { reporting: 99.97, called: false }))

		expect(container.textContent).toContain('99.9%')
	})

	it('truncates an exact tenth to itself', () => {
		const { container } = render(h(ReportingRow, { reporting: 53.3, called: false }))

		expect(container.textContent).toContain('53.3%')
	})

	it('mutes its text', () => {
		const { container } = render(h(ReportingRow, { reporting: 50, called: false }))

		expect(container.firstElementChild).toHaveClass('text-zinc-500')
	})

	it('shows no decimal before the first votes', () => {
		const { container } = render(h(ReportingRow, { reporting: 0, called: false }))

		expect(container.textContent).toContain('0%')

		expect(container.textContent).not.toContain('0.0%')
	})

	it('shows 100% when the count is full', () => {
		const { container } = render(h(ReportingRow, { reporting: 100, called: true }))

		expect(container.textContent).toContain('100%')
	})
})
