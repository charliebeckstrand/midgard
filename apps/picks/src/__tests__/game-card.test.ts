import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Badge } from 'ui/badge'
import { expect, it } from 'vitest'
import { GameCard, GameCardSkeleton } from '../components/game-card'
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

it('rules off the status under the teams with no pick, as with one', () => {
	const html = renderToStaticMarkup(
		createElement(GameCard, { game: game({ kickoff: null }), pick: undefined }),
	)

	expect(html.indexOf('border-t')).toBeGreaterThan(-1)

	expect(html.indexOf('TBD')).toBeGreaterThan(html.indexOf('border-t'))
})

it('rules off the status of a card that loads', () => {
	expect(renderToStaticMarkup(createElement(GameCardSkeleton))).toContain('border-t')
})

it('shows a soft badge for a postponed game', () => {
	const html = renderToStaticMarkup(
		createElement(GameCard, { game: game({ state: 'postponed' }), pick: undefined }),
	)

	expect(html).toContain(
		renderToStaticMarkup(createElement(Badge, { variant: 'soft', color: 'zinc' }, 'Postponed')),
	)
})
