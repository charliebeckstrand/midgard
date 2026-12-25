import Image from 'next/image'
import type { ReactNode } from 'react'
import { Badge } from 'ui/badge'
import { Card } from 'ui/card'
import { cn } from 'ui/core'
import { StatusDot } from 'ui/status'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Game, Pick, Team } from '../../types'
import { gradePick, pickPoints, scoredLine } from '../../utilities/grade'
import { isOff } from '../../utilities/locks'
import { KickoffTime } from '../kickoff-time'
import { PickLine } from '../pick-line'
import { PickMark } from '../pick-mark'

/**
 * One side of a game: the logo, the name, and the score. In a final game the
 * score of the winner is bold and the score of the loser is muted.
 */
function TeamRow({ team, final, mark }: { team: Team; final: boolean; mark: ReactNode }) {
	const lost = final && !team.winner

	return (
		<Flex align="center" gap="md">
			{team.logo === null ? (
				<span aria-hidden="true" className="size-8 shrink-0" />
			) : (
				<Image
					src={team.logo}
					alt=""
					width={32}
					height={32}
					unoptimized
					className="size-8 shrink-0"
				/>
			)}

			<Flex align="center" gap="sm" className="min-w-0 flex-1">
				<Text as="span" tone={lost ? 'muted' : 'default'} className="truncate">
					{team.name}
				</Text>

				{mark}
			</Flex>

			<Text
				as="span"
				tone={lost ? 'muted' : 'default'}
				className={cn('tabular-nums', team.winner && 'font-bold')}
			>
				{team.score ?? ''}
			</Text>
		</Flex>
	)
}

/** The badge of a game that is off. */
const OFF_BADGES = {
	postponed: { label: 'Postponed', color: 'zinc' },
	canceled: { label: 'Canceled', color: 'red' },
} as const

/**
 * The status of a game: its kickoff, its clock with a live mark, `Final`, or
 * a badge that says why it is off: `Postponed`, or `Canceled` in red.
 * The kickoff reads `TBD` while the league has not set the time.
 */
export function GameStatus({ game }: { game: Game }) {
	if (game.state === 'scheduled') {
		if (game.kickoff === null) return <span className="block truncate">TBD</span>

		return <KickoffTime kickoff={game.kickoff} className="block truncate" />
	}

	if (game.state === 'live') {
		return (
			<Flex align="center" gap="sm" className="min-w-0 text-green-600 dark:text-green-500">
				<StatusDot status="active" pulse label="Live" />
				<span className="truncate font-medium">{game.detail ?? 'Live'}</span>
			</Flex>
		)
	}

	if (isOff(game)) {
		const badge = OFF_BADGES[game.state]

		return (
			<Badge variant="soft" color={badge.color}>
				{badge.label}
			</Badge>
		)
	}

	return <span className="block truncate">{game.detail ?? 'Final'}</span>
}

/**
 * The last line of a game card, under a rule. Its height is one line of
 * text, and a badge goes over it, so a game that is off keeps the height of its card.
 */
export function GameCardFooter({ children }: { children: ReactNode }) {
	return (
		<Flex
			justify="between"
			align="center"
			gap="md"
			className="h-8.25 border-t border-zinc-950/5 pt-3 text-sm dark:border-white/10"
		>
			{children}
		</Flex>
	)
}

/**
 * One game of a week: the away team over the home team, then a footer with the
 * status of the game and the pick with its line. Without a pick, the footer
 * holds only the status, so each card of a week has the same shape. A mark
 * beside the picked team shows whether it won, and its tooltip gives the points.
 */
export function GameCard({ game, pick }: { game: Game; pick: Pick | undefined }) {
	const final = game.state === 'final'

	const picked = [game.away, game.home].find((team) => team.id === pick?.team)

	const line = pick === undefined ? null : scoredLine(game, pick)

	// A postponed or a canceled game scores no pick, so its mark gives no points.
	const points = line === null || isOff(game) ? null : pickPoints(line)

	const mark = <PickMark grade={gradePick(game, pick)} points={points} />

	return (
		<Card>
			<Stack gap="md">
				<Stack gap="sm">
					<TeamRow team={game.away} final={final} mark={picked === game.away ? mark : null} />

					<TeamRow team={game.home} final={final} mark={picked === game.home ? mark : null} />
				</Stack>

				<GameCardFooter>
					<Text as="span" tone="muted" className="min-w-0 text-sm">
						<GameStatus game={game} />
					</Text>

					{picked === undefined || pick === undefined ? null : (
						<Flex
							as="span"
							align="center"
							gap="sm"
							className="shrink-0 whitespace-nowrap tabular-nums"
						>
							<PickLine game={game} pick={pick} team={picked.abbreviation} />
						</Flex>
					)}
				</GameCardFooter>
			</Stack>
		</Card>
	)
}

/** The grid of the game cards of a week: one column on a phone, up to three on a wide screen. */
export function GameGrid({ children }: { children: ReactNode }) {
	return <Columns columns={{ initial: 1, sm: 2, lg: 3 }}>{children}</Columns>
}
