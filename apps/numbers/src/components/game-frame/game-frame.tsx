import type { User } from 'auth'
import { StackedLayout } from 'ui/layouts'
import { FRAME_ID } from '../../utilities/frame'
import type { SavedRun } from '../../utilities/saved-run'
import type { GameSettings } from '../../utilities/settings'
import { GameBoard } from '../game-board'
import { GameSettingsProvider } from '../game-settings'
import { NumbersHeader } from '../numbers-header'
import { RunPreloadProvider } from '../run-preload'
import { RunResetProvider } from '../run-reset'

/** Props for {@link GameFrame}. */
export type GameFrameProps = {
	/** The seed of the run. */
	seed: string
	/** The settings of the cookies of the request. */
	settings: GameSettings
	/** The run of the cookie of the request, which a reload restores, or none. */
	saved?: SavedRun
	/** Plays against the CPU: the page of a `/vs` address. */
	vsCpu?: boolean
	/** The signed-in user, or none. Sign-in is optional. */
	user?: User
}

/**
 * The page of a run: the header, and the game in the body, under the settings
 * of the request. The column has the
 * height of the viewport, and the board fills the body under the header, so
 * the game fills the screen (see `GameBoard`). Share
 * screenshot draws this box ({@link FRAME_ID}). The header preloads the run of
 * a new seed in the other mode, which its links go to (`RunPreloadProvider`).
 * A link of the header to the mode of the page goes through the Reset of the
 * board (`RunResetProvider`).
 */
export function GameFrame({ seed, settings, saved, vsCpu = false, user }: GameFrameProps) {
	return (
		<GameSettingsProvider settings={settings}>
			<RunResetProvider>
				<StackedLayout
					id={FRAME_ID}
					className="h-dvh print:h-auto"
					header={
						<RunPreloadProvider vsCpu={vsCpu}>
							<NumbersHeader user={user} route={vsCpu ? 'vsCpu' : 'solo'} />
						</RunPreloadProvider>
					}
				>
					<GameBoard seed={seed} saved={saved} user={user} vsCpu={vsCpu} />
				</StackedLayout>
			</RunResetProvider>
		</GameSettingsProvider>
	)
}
