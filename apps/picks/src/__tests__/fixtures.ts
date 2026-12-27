import type { ReactElement, ReactNode } from 'react'
import { Children, isValidElement } from 'react'
import type { Game, Team } from '../types'

/** A team with the fields that a test does not set filled in. */
export function team(overrides: Partial<Team> = {}): Team {
	return {
		id: '12',
		abbreviation: 'KC',
		name: 'Kansas City Chiefs',
		logo: null,
		score: null,
		winner: false,
		...overrides,
	}
}

/** A game with the fields that a test does not set filled in. */
export function game(overrides: Partial<Game> = {}): Game {
	return {
		id: '401',
		kickoff: '2026-09-10T00:20Z',
		state: 'scheduled',
		detail: null,
		spread: null,
		away: team({ id: '2', abbreviation: 'BUF', name: 'Buffalo Bills' }),
		home: team(),
		...overrides,
	}
}

/** Finds the elements of `type` in `node`, the tree that a page returns before React renders it. */
export function findElements(node: ReactNode, type: unknown): ReactElement[] {
	return Children.toArray(node).flatMap((child) => {
		if (!isValidElement<{ children?: ReactNode }>(child)) return []

		return child.type === type ? [child] : findElements(child.props.children, type)
	})
}
