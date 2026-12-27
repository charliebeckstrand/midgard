// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { ElectionList } from '../components/election-list'
import { ELECTIONS, electionPath } from '../elections/registry'

describe('ElectionList', () => {
	it('gives each election a card that links to it, with a focus ring that no box clips', () => {
		render(h(ElectionList, { elections: ELECTIONS, flags: {}, days: {} }))

		const cards = screen.getAllByRole('link')

		expect(cards.map((card) => card.getAttribute('href'))).toEqual(ELECTIONS.map(electionPath))

		for (const card of cards) expect(card).toHaveClass('focus-visible:-outline-offset-2')
	})
})
