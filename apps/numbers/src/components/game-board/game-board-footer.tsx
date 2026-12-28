import { CircleCheck } from 'lucide-react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Difficulty, Game, Outcome } from '../../utilities/game'
import { DIFFICULTY_LABELS, SLOTS, countPlaced, getStatus } from '../../utilities/game'
import { SETTINGS } from '../../utilities/settings'
import { GameBoardShare } from './game-board-share'

/**
 * The color of a score number: green for a win, and amber for a tie or a
 * loss. The `color` of Text gives the shade that clears AA on the page.
 */
type Tint = 'green' | 'amber' | undefined

/** The color of the score of the player and of the CPU, while the game goes on and for each result. */
const TINTS: Record<Outcome | 'playing', { player: Tint; cpu: Tint }> = {
	playing: { player: undefined, cpu: undefined },
	win: { player: 'green', cpu: 'amber' },
	loss: { player: 'amber', cpu: 'green' },
	tie: { player: 'amber', cpu: 'amber' },
}

/** The name of the CPU in its label: "CPU" at the default level, and "CPU (Easy)" or "CPU (Hard)" else. */
function cpuName(difficulty: Difficulty): string {
	return difficulty === SETTINGS.difficulty.fallback
		? 'CPU'
		: `CPU (${DIFFICULTY_LABELS[difficulty]})`
}

/** Props for {@link ScoreCell}. */
type ScoreCellProps = {
	label: string
	/**
	 * Shows the label. A hidden label is only for a screen reader, and the
	 * score is then at the start of the cell.
	 */
	showLabel?: boolean
	game: Game
	/** The color of the score number. The slash and the 20 after it stay muted. */
	tint?: Tint
	/** Shows a check before the label: green for the winner, and muted grey for the loser. */
	check?: boolean
}

/**
 * One score: a label, and the count of the filled slots of `game`, of 20. The
 * cell has no paint and no padding, so the score is flush with the slots, as
 * the drawn number is. At the end of a run, the number of the score is green
 * for a win, and amber for a tie or a loss.
 */
function ScoreCell({ label, showLabel = true, game, tint, check = false }: ScoreCellProps) {
	return (
		<Flex align="center" justify={showLabel ? 'between' : 'start'} gap="sm">
			{(check || showLabel) && (
				<Flex align="center" gap="sm" className="min-w-0">
					{check && (
						<Icon
							icon={<CircleCheck />}
							label={tint === 'green' ? 'Winner' : undefined}
							className={cn(
								'shrink-0',
								tint === 'green'
									? 'text-green-600 dark:text-green-500'
									: 'text-zinc-500 dark:text-zinc-400',
							)}
						/>
					)}

					{showLabel && (
						<Text as="span" tone="muted" className="truncate font-medium text-sm">
							{label}
						</Text>
					)}
				</Flex>
			)}

			{/* A hidden label is a sibling of the score, so the line of the score holds only its text. */}
			{!showLabel && <span className="sr-only">{label}</span>}

			{/* The score is one value, so it does not wrap. Safari wrapped it after its slash. */}
			<Text as="span" color={tint} className="font-semibold text-xl tabular-nums whitespace-nowrap">
				{countPlaced(game.slots)}
				<Text as="span" tone="muted" className="font-medium text-base">
					{` / ${SLOTS}`}
				</Text>
			</Text>
		</Flex>
	)
}

/** Props for {@link GameBoardFooter}. */
export type GameBoardFooterProps = {
	game: Game
	/** Shows the score of the player. Against the CPU, the scores show at each setting. */
	showScore: boolean
	/** The game of the CPU, against the player. The bar then shows both scores, the player above the CPU. */
	cpu?: Game | null
	/** The level of the CPU, which its label names, so a screenshot shows it. */
	difficulty: Difficulty
	/** The result against the CPU, after the game of the player ends. */
	outcome?: Outcome | null
}

/**
 * The bar at the bottom of the view, under the box of the slots: the score, and
 * the share menu at the right, with a gap between them. The score is the count
 * of the filled slots, of 20, at the start of the bar. The bar has no paint,
 * as the bar of the number at the top has none. The label "Score" is only for
 * a screen reader. Against the CPU, the bar has the score of the player above the
 * score of the CPU. Away from the default level, the label of the CPU names
 * its level, such as "CPU (Hard)". When one side wins, each label gets a
 * check before it: the score and the check of the winner are green, the score
 * of the loser is amber, and its check is grey. A tie makes both scores amber,
 * with no check. A solo win makes the score green, with a green check, as the
 * winner against the CPU. A solo bust makes the score amber, with no check.
 * With Show score off, the bar holds only the share menu.
 *
 * @remarks
 * A border at the top of the bar spans the width of the view, as the border
 * under the header does. The page box is the height of the visible area
 * (`h-dvh`), so the bottom of the box is above the toolbar of Safari and of
 * Chrome. The bar has 1rem of space at each side and 0.5rem above and below,
 * as the bar of the number has. The bottom padding is the inset of the home
 * indicator when that is larger.
 */
export function GameBoardFooter({
	game,
	showScore,
	cpu,
	difficulty,
	outcome,
}: GameBoardFooterProps) {
	const tints = TINTS[outcome ?? 'playing']

	// A win or a loss puts a check before each label.
	const decided = outcome === 'win' || outcome === 'loss'

	// A solo run ends in a win, which fills each slot, or in a bust.
	const status = getStatus(game)

	const won = status === 'won'

	const soloTint: Tint = won ? 'green' : status === 'bust' ? 'amber' : undefined

	return (
		<div className="shrink-0 border-t border-zinc-950/5 dark:border-white/5">
			<Flex
				align="center"
				gap="sm"
				className="mx-auto w-full max-w-md px-4 pt-2 pb-[max(--spacing(2),env(safe-area-inset-bottom))]"
			>
				{/* The height of a button, so the bar keeps its height with no score. */}
				<Stack justify="center" className="density-min-h-[6.5,8,9.5,11,12.5] min-w-0 flex-1">
					{cpu ? (
						// The two scores have no space between them.
						<Stack>
							<ScoreCell label="You" tint={tints.player} game={game} check={decided} />
							<ScoreCell label={cpuName(difficulty)} tint={tints.cpu} game={cpu} check={decided} />
						</Stack>
					) : (
						showScore && (
							<ScoreCell label="Score" showLabel={false} game={game} tint={soloTint} check={won} />
						)
					)}
				</Stack>

				<GameBoardShare />
			</Flex>
		</div>
	)
}
