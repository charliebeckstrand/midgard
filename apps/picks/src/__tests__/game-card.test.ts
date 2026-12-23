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
