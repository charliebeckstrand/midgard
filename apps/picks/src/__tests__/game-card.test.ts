import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { GameCard } from '../components/game-card'
import { game } from './fixtures'

it('shows TBD for a game with no kickoff time', () => {
	const html = renderToStaticMarkup(
		createElement(GameCard, { game: game({ kickoff: null }), pick: undefined }),
	)

	expect(html).toContain('TBD')
})

it('gives the status and then the pick in the footer', () => {
	const html = renderToStaticMarkup(
		createElement(GameCard, {
			game: game({ kickoff: null, spread: { favorite: '12', points: 7 } }),
			pick: { team: '2', line: 7 },
		}),
	)

	expect(html.indexOf('TBD')).toBeGreaterThan(-1)

	expect(html.indexOf('+7')).toBeGreaterThan(html.indexOf('TBD'))
})
