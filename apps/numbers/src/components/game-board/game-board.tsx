'use client'

import type { User } from 'auth'
import { usePathname } from 'next/navigation'
import type { MouseEvent } from 'react'
import { useEffect, useEffectEvent, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useConfirm } from 'ui/confirm'
import { writeCookie } from 'ui/core'
import { useA11yAnnouncements, useHydrated } from 'ui/hooks'
import { useIntl } from 'ui/primitives/intl'
import { Columns } from 'ui/structure/columns'
import { useGame } from '../../hooks/use-game'
import { useGameSetting, useGameSettingChange } from '../../hooks/use-game-setting'
import { useRunRecorder } from '../../hooks/use-run-recorder'
import {
	SLOTS,
	countPlaced,
	getOutcome,
	getStatus,
	isEnded,
	isUnfinished,
	playCpu,
} from '../../utilities/game'
import type { SavedRun } from '../../utilities/saved-run'
import { SAVED_RUN_MAX_AGE, formatSavedRun, savedRunCookie } from '../../utilities/saved-run'
import { createSeed, isSeed, runPath } from '../../utilities/seed'
import { useProvideRunReset } from '../run-reset'
import { describeStatus } from './describe-status'
import { GameBoardFooter } from './game-board-footer'
import { GameBoardSlots } from './game-board-slots'
import { GameBoardToolbar } from './game-board-toolbar'

/** Props for {@link GameBoard}. */
export type GameBoardProps = {
	/** The seed of the address, which the run of the page starts from. */
	seed: string
	/** The run that a reload restores, or none. Only a load of the page uses it. */
	saved?: SavedRun
	/** Plays against the CPU: the page of a `/vs` address. */
	vsCpu?: boolean
	/** The signed-in user, whose stats count each finished run, or none. */
	user?: User
}

/**
 * The game: the bar with the drawn number and its action at the top, the
 * column of slots, and the bar of the score at the bottom. Against the CPU, a
 * second column beside the slots holds the game of the CPU on the same deck,
 * and the bar shows both scores, also with Show score off, because it names
 * the columns and gives the result. The game fills the body, and only the slots scroll, between the two bars. The bars do not cover
 * the slots, so a slot that gets the focus scrolls into view clear of them.
 * The box of the slots has the full width of the body, so a wheel at the side
 * of the column scrolls it too.
 *
 * A Reset starts the run of a new seed in place, in the same mode, and adds the
 * address of the seed to the history, so the reader can send the run. While
 * the run goes on and has a placed number, Reset asks the reader to confirm,
 * because the reset discards the run. After a bust or a win, Reset does not
 * ask. The item of the mode of the page in the menu is the same Reset
 * (`useProvideRunReset`). A link, Back, and Forward go to the run of the seed of
 * the address, from its start.
 *
 * A reload restores the run. While the board shows a run with a placed number,
 * a cookie holds the run (`saved-run.ts`), and the server renders it. The board
 * removes the cookie when a Reset, a link, Back, or Forward leaves the run in
 * the app. A navigation that loads a page does not, so the run then goes on.
 *
 * @remarks
 * An action can turn off the control that the reader pressed: Draw is off
 * while a number waits, and a filled slot is off. The focus then moves to the
 * next control to use: the first slot that can take the number, or else Draw,
 * or else Reset after a bust or a win. The move happens only when the pressed control had the focus.
 * Safari does not give the focus to a pressed button, so it moves no focus.
 * Chrome and Firefox give the focus to a pressed button, so a pointer press
 * also moves the focus, but the page does not scroll to it: the reader looks at
 * the pressed control. A key press (`detail` 0) scrolls the next control into
 * view. One press of a key acts once, so a held Enter does not act on the next
 * control.
 */
export function GameBoard({ seed, saved, user, vsCpu = false }: GameBoardProps) {
	const [autoDraw] = useGameSetting('autoDraw')

	const [showScore] = useGameSetting('showScore')

	const [difficulty] = useGameSetting('difficulty')

	const [placementOrder] = useGameSetting('placementOrder')

	const mode = vsCpu ? 'vsCpu' : 'solo'

	const recordRun = useRunRecorder(user, mode)

	// Only a load of the page hydrates. A link, Back, and Forward render the board
	// in the browser, and start the run from its start.
	const hydrated = useHydrated()

	const { game, status, level, draw, place, reset } = useGame(
		seed,
		autoDraw,
		difficulty,
		recordRun,
		hydrated ? undefined : saved,
	)

	// The cookie holds the run on the screen. The cleanup runs when the reader
	// leaves the run in the app, and not when the browser unloads the page.
	useEffect(() => {
		const cookie = savedRunCookie(game.seed, vsCpu)

		const remove = () => writeCookie(cookie, '', 0)

		if (countPlaced(game.slots) === 0) {
			remove()

			return
		}

		writeCookie(cookie, formatSavedRun({ game, difficulty: level }), SAVED_RUN_MAX_AGE)

		return remove
	}, [game, level, vsCpu])

	// When Auto-draw comes on during a run, the run draws. The change comes from
	// the store of the settings, so a held route that shows again does not draw
	// in the run that the reader left (`useGameSettingChange`).
	useGameSettingChange('autoDraw', (on) => {
		if (on && status === 'ready') draw()
	})

	const ended = isEnded(status)

	// The CPU places each number after the player places it, so the player
	// chooses first. When the game of the player ends, the CPU plays the rest of
	// its deck.
	const cpu = vsCpu ? playCpu(game.seed, ended ? SLOTS : countPlaced(game.slots), level) : null

	const outcome = cpu && ended ? getOutcome(game, cpu) : null

	// The order of the placements shows when the run ends, in each column.
	const showOrder = placementOrder && ended

	const drawRef = useRef<HTMLButtonElement>(null)

	const resetRef = useRef<HTMLButtonElement>(null)

	const slotsRef = useRef<HTMLDivElement>(null)

	const intl = useIntl()

	useA11yAnnouncements(describeStatus(game, status, cpu, intl.formatNumber))

	/**
	 * Gives the focus to the next control to use: the first slot that can take
	 * the number, or else Draw, or else Reset. After a bust or a win, the bar has
	 * no Draw, so the focus goes to Reset.
	 */
	const focusNext = (options: FocusOptions) => {
		// The pressed slot holds the focus, so `Button` keeps it enabled and marks it
		// `aria-disabled` until the focus leaves it.
		const slot = slotsRef.current?.querySelector<HTMLButtonElement>(
			'button:enabled:not([aria-disabled])',
		)

		;(slot ?? drawRef.current ?? resetRef.current)?.focus(options)
	}

	/** Runs `action`, then gives the focus to the next control when the pressed control had it. */
	const act = (event: MouseEvent<HTMLButtonElement>, action: () => void) => {
		const focused = event.currentTarget === document.activeElement

		// The update commits before the focus moves, so the next control is on.
		flushSync(action)

		if (focused) focusNext({ preventScroll: event.detail > 0 })
	}

	/** Starts the run of a new seed, and writes its address. */
	const restart = () => {
		// A bust or a win counted when it ended. A Reset after the first placement
		// counts the run with its score. A link to the other mode, Back, or Forward
		// leaves the run, and the run does not count.
		if (isUnfinished(game)) recordRun(game, level)

		const next = createSeed()

		window.history.pushState(null, '', runPath(next, vsCpu))

		reset(next)
	}

	const confirm = useConfirm()

	// The run on the screen, which an answer after the question compares with
	// the run that the question named.
	const shownGame = useRef(game)

	useEffect(() => {
		shownGame.current = game
	}, [game])

	/**
	 * Starts the next run. A run that goes on with a placed number asks first,
	 * because the reset discards it. The question stays open across a
	 * navigation, so a link, Back, or Forward during the question leaves the run
	 * that it names. The answer then does nothing: the left run does not count,
	 * and the address of the page stays. Two checks find a left run. A board
	 * that a navigation hid keeps its run, but the address changed. Back and
	 * Forward to the same address give the address back, but the board started
	 * a new run.
	 */
	const resetRun = async () => {
		const address = window.location.pathname

		if (
			isUnfinished(game) &&
			!(await confirm({
				title: 'Reset the run?',
				description: 'The numbers that you placed clear, and a new run starts.',
				confirm: { label: 'Reset', color: 'red' },
			}))
		) {
			return
		}

		if (window.location.pathname !== address || shownGame.current !== game) return

		restart()
	}

	useProvideRunReset(vsCpu, resetRun)

	// The address of the page. Next gives each change of it: a link, Back,
	// Forward, and the `pushState` of a Reset.
	const pathname = usePathname()

	// The game that the load of the page restored, until the reader leaves its address.
	const restored = useRef(hydrated || !saved ? null : game)

	/**
	 * Starts the run of the seed of the address from its start. A run that the
	 * load of the page restored goes on, with its next draw when Auto-draw came
	 * on after the save. A board that holds that run with no
	 * placement already is at its start, so it keeps its run: the mount keeps the run of the server render. A run with no draw
	 * while Auto-draw is on is not at its start: the setting came on while its
	 * route was held, so the run starts again with its first draw.
	 */
	const follow = useEffectEvent((next: string) => {
		if (!isSeed(next)) return

		if (next === game.seed && game === restored.current) {
			if (autoDraw && status === 'ready') draw()

			return
		}

		const atStart = countPlaced(game.slots) === 0 && (!autoDraw || game.drawn !== null)

		if (next !== game.seed || !atStart) reset(next)
	})

	// The effect runs at each change of the address. Cache Components holds a
	// route that the reader leaves, and shows it again on a return. The effect
	// also runs at each show, so a return to a held route starts its run again.
	// The seed is the last segment, also of a `/vs` address.
	useEffect(() => {
		follow(pathname.split('/').at(-1) ?? '')

		return () => {
			// Strict Mode also runs this cleanup, with the address in place.
			if (window.location.pathname !== pathname) restored.current = null
		}
	}, [pathname])

	return (
		<div className="flex min-h-0 grow flex-col">
			<GameBoardToolbar
				game={game}
				status={status}
				drawRef={drawRef}
				onDraw={(event) => act(event, draw)}
				resetRef={resetRef}
				onReset={resetRun}
				showDraw={!autoDraw}
			/>

			{/* `relative` keeps each positioned element in the box that scrolls. */}
			<div className="relative min-h-0 flex-1 scroll-py-4 overflow-y-auto print:overflow-visible">
				{/* The slots have 1rem of space under the border of the number bar and above the border of the score bar. */}
				<Columns columns={cpu ? 2 : 1} gap="sm" className="mx-auto w-full max-w-md p-4">
					<GameBoardSlots
						ref={slotsRef}
						game={game}
						status={status}
						label={cpu ? 'You' : undefined}
						showOrder={showOrder}
						onPlace={(index, event) => act(event, () => place(index))}
					/>

					{cpu && (
						<GameBoardSlots game={cpu} status={getStatus(cpu)} label="CPU" showOrder={showOrder} />
					)}
				</Columns>
			</div>

			<GameBoardFooter
				game={game}
				showScore={showScore}
				cpu={cpu}
				difficulty={level}
				outcome={outcome}
			/>
		</div>
	)
}
