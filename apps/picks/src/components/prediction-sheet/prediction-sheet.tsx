'use client'

import { useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { cn } from 'ui/core'
import type { SubmitResult } from 'ui/modules/form'
import { Form, FormError, FormGuard, FormSubmit } from 'ui/modules/form'
import {
	Sheet,
	SheetBody,
	SheetClose,
	SheetFooter,
	SheetHeader,
	SheetPanel,
	SheetTitle,
} from 'ui/sheet'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useWeekGames } from '../../queries/picks-queries'
import type { Game, SeasonPicks, TeamPicks, Week, WeekPicks } from '../../types'
import { isLocked, isOff } from '../../utilities/locks'
import { PickField } from './pick-field'

/** The picked team of each game, by game id. */
type PickValues = Record<string, string | undefined>

/** Props for {@link PredictionSheet}. */
type PredictionSheetProps = {
	season: number
	/** The week the sheet is open on, or `null` while it is closed. */
	week: Week | null
	/** The stored picks of the season, by week number. */
	picks: SeasonPicks
	onOpenChange: (open: boolean) => void
	onSubmit: (week: number, picks: TeamPicks) => Promise<unknown>
}

/**
 * The games of `open` that have no pick in `values`, as field errors. `open`
 * holds the games that have not kicked off, and a prediction picks each one.
 */
function missingPicks(open: Game[], values: PickValues): Record<string, string> | null {
	const missing = open.filter((game) => values[game.id] === undefined)

	if (missing.length === 0) return null

	return Object.fromEntries(missing.map((game) => [game.id, 'Pick a side.']))
}

/**
 * The picks of `values` on `games`, which is what the form sends. A postponed
 * game can move to another week and leave its pick in this one, and the save
 * refuses a pick of a game that is not in the week.
 */
function toPicks(games: Game[], values: PickValues): TeamPicks {
	return Object.fromEntries(
		games.flatMap((game) => {
			const team = values[game.id]

			return team === undefined ? [] : [[game.id, team]]
		}),
	)
}

/**
 * The number of new or changed picks in `values` on the games of `open` that
 * have no line yet. Their points are not known until the closing line.
 */
function linelessPicks(open: Game[], values: PickValues, stored: WeekPicks | undefined): number {
	return open.filter((game) => {
		const team = values[game.id]

		return game.spread === null && team !== undefined && stored?.[game.id]?.team !== team
	}).length
}

/** The words of the question of a save with `count` new picks on games that have no line yet. */
function linelessCopy(count: number): { title: string; body: string } {
	if (count === 1) {
		return {
			title: 'Line still pending',
			body: "The sportsbooks haven't posted a line for one of your picks, so its points can't be estimated yet. It will be scored on the closing line once the game is settled.",
		}
	}

	return {
		title: 'Lines still pending',
		body: `The sportsbooks haven't posted lines for ${count} of your picks, so their points can't be estimated yet. Each will be scored on its closing line once the game is settled.`,
	}
}

/**
 * The fields of a prediction: a note on the points and a {@link PickField} for
 * each game, over the buttons of the sheet. The issue of the whole form, such as
 * a refused save, shows at the buttons, because the list of games scrolls. A
 * close asks before it loses new picks.
 */
function PredictionForm({
	games,
	picks,
	editing,
	action,
	onSubmit,
	onSaved,
}: {
	games: Game[]
	picks: WeekPicks | undefined
	editing: boolean
	/** The label of the button that saves. */
	action: string
	onSubmit: (values: PickValues) => Promise<SubmitResult<PickValues> | undefined>
	/** Runs after a save, unless the reader closed the form before it ended. */
	onSaved: () => void
}) {
	const defaultValues = Object.fromEntries(
		Object.entries(picks ?? {}).map(([id, pick]) => [id, pick.team]),
	)

	return (
		<Form<PickValues>
			defaultValues={defaultValues}
			onSubmit={onSubmit}
			onSettled={(outcome) => {
				if (outcome.ok) onSaved()
			}}
		>
			<FormGuard />

			<SheetBody>
				<Stack gap="lg" className="pb-6">
					<Text tone="muted" size="sm">
						Pick the winner of each game. A favorite is worth 1 point. An underdog is worth 1 more
						for each 3 points, or part of 3, that it gets.
					</Text>

					{/* One grid for all the games, so their sides line up. A week with a game that is off adds a column for its badge. */}
					<Columns gap="md" className={cn(games.some(isOff) && 'grid-cols-[1fr_auto]')}>
						{games.map((game) => (
							<PickField key={game.id} game={game} />
						))}
					</Columns>
				</Stack>
			</SheetBody>

			<SheetFooter>
				<Stack gap="md" className="w-full">
					<FormError />

					<Flex gap="sm" justify="end" full>
						<SheetClose>
							<Button variant="plain" type="button">
								Cancel
							</Button>
						</SheetClose>

						<FormSubmit color={editing ? 'blue' : undefined}>{action}</FormSubmit>
					</Flex>
				</Stack>
			</SheetFooter>
		</Form>
	)
}

/**
 * The form of a prediction, in a sheet: a pick of the winner of each game of
 * the week, in kickoff order. A game that has kicked off keeps its pick. It
 * opens on a week with no prediction to add one, and on a week with one to
 * edit it. A save with new picks on games that have no line yet asks first.
 */
export function PredictionSheet({
	season,
	week,
	picks,
	onOpenChange,
	onSubmit,
}: PredictionSheetProps) {
	const open = week !== null

	const confirm = useConfirm()

	// The week the sheet last opened on, and whether it had a prediction then. A
	// close clears the week of the caller, and the sheet stays mounted while it
	// slides out, so it reads these. A save adds the prediction before the close,
	// so the words stay those of the open.
	const [held, setHeld] = useState<{ week: Week; editing: boolean } | null>(null)

	const [prevWeek, setPrevWeek] = useState<Week | null>(null)

	if (week !== prevWeek) {
		setPrevWeek(week)

		if (week !== null) setHeld({ week, editing: picks[week.number] !== undefined })
	}

	const shown = held?.week ?? null

	const stored = shown === null ? undefined : picks[shown.number]

	const editing = held?.editing ?? false

	const title = `${editing ? 'Edit' : 'Add'} prediction`

	const action = editing ? 'Save changes' : 'Add prediction'

	const games = useWeekGames(season, shown?.number ?? null, open)

	// Saves the picks. Gives the message of a refused save as the issue of the
	// whole form, or nothing after a success. A refusal with no message gets
	// fixed words, because `Form` reads an empty issue as a success, and the
	// sheet would close with the picks not saved.
	const save = async (next: TeamPicks): Promise<SubmitResult<PickValues> | undefined> => {
		if (shown === null) return undefined

		try {
			await onSubmit(shown.number, next)
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)

			return { formError: message || 'The save did not complete. Try again.' }
		}

		return undefined
	}

	const submit = async (values: PickValues): Promise<SubmitResult<PickValues> | undefined> => {
		if (games.data === undefined) return undefined

		const now = Date.now()

		const openGames = games.data.filter((game) => !isLocked(game, now))

		const fieldErrors = missingPicks(openGames, values)

		if (fieldErrors !== null) {
			return { fieldErrors, formError: 'Pick a side in every game that has not kicked off.' }
		}

		const count = linelessPicks(openGames, values, stored)

		const next = toPicks(games.data, values)

		if (count === 0) return save(next)

		const copy = linelessCopy(count)

		const confirmed = await confirm({
			title: copy.title,
			description: copy.body,
			confirm: { label: action },
			cancel: { label: 'Keep editing' },
		})

		return confirmed ? save(next) : { saved: false }
	}

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetPanel aria-label={title}>
				<SheetHeader closable>
					<SheetTitle>{shown === null ? title : `${title}: ${shown.label}`}</SheetTitle>
				</SheetHeader>

				{games.data === undefined ? (
					<SheetBody>
						{games.error === null ? (
							<Text tone="muted">Loading the games…</Text>
						) : (
							<Alert severity="error">
								<Text>{games.error.message}</Text>
							</Alert>
						)}
					</SheetBody>
				) : (
					<PredictionForm
						// Keyed on the week and the open state, so each open seeds from the
						// stored picks and an abandoned entry never comes back.
						key={`${String(open)}:${shown?.number}`}
						games={games.data}
						picks={stored}
						editing={editing}
						action={action}
						onSubmit={submit}
						onSaved={() => onOpenChange(false)}
					/>
				)}
			</SheetPanel>
		</Sheet>
	)
}
