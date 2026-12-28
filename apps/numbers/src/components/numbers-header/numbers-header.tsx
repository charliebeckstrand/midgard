import type { User } from 'auth'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import type { Route } from '../../utilities/seed'
import { ROUTE_LABELS } from '../../utilities/seed'
import { HowToPlay } from '../how-to-play'
import { NumbersMenu } from '../numbers-menu'
import { DifficultyField, SettingField } from '../setting-field'
import { NumbersHeaderLink } from './numbers-header-link'

/** The tabs of the settings of the game, after the "UI" tab of the appearance pickers. */
const TABS = [
	{
		label: 'Game',
		children: (
			<>
				<DifficultyField />
				<SettingField name="autoDraw" label="Auto-draw" />
				<SettingField name="placementOrder" label="Placement order" />
				<SettingField name="showScore" label="Show score" />
			</>
		),
	},
]

/** Props for {@link NumbersHeader}. */
export type NumbersHeaderProps = {
	/** The signed-in user, or none. */
	user?: User
	/** The route of the page, which ends the trail and which the menu marks. */
	route: Route
}

/**
 * The bar at the top of the page: the trail, and on its right the How to play
 * button, the settings, and the menu. The solo route (Standard in the menu) is
 * the home of the app, so its trail is only `Numbers`, the current page. On
 * another route, the trail adds the route, such as `Numbers › Vs CPU`, which is
 * the current page. There, Numbers leads to the solo route, as the Standard
 * item of the menu does, so it starts the run of a new seed. The trail gives
 * way from the left, as the trails of Places and Elections do. The heading of
 * the page is "Numbers", for a screen reader only.
 *
 * The How to play button, the settings button, and the menu button are
 * `flush`, so the last icon ends in line with the slots. The least height keeps
 * the height of the bar, because a `flush` button gives it none.
 *
 * A segment in the settings switches the "UI" tab of the appearance pickers
 * and the "Game" tab, with the picker of the level of the CPU above the
 * Auto-draw, the Placement order, and the Show score switches.
 */
export function NumbersHeader({ user, route }: NumbersHeaderProps) {
	return (
		<div className="border-b border-zinc-950/5 dark:border-white/5">
			<Flex align="center" gap="lg" className="mx-auto max-w-md px-4 py-2.5">
				<h1 className="sr-only">Numbers</h1>

				{/* `min-w-0` lets the trail give way, and `flex-1` gives it the room of its fit. */}
				<div className="min-w-0 flex-1">
					<Breadcrumb collapse>
						<BreadcrumbList className="text-lg/7">
							{route === 'solo' ? (
								<BreadcrumbItem>
									<BreadcrumbLink current className="font-semibold">
										Numbers
									</BreadcrumbLink>
								</BreadcrumbItem>
							) : (
								<>
									<BreadcrumbItem>
										<BreadcrumbLink
											href="/"
											render={<NumbersHeaderLink href="/" />}
											className="font-semibold"
										>
											Numbers
										</BreadcrumbLink>
									</BreadcrumbItem>

									<BreadcrumbSeparator />

									<BreadcrumbItem>
										<BreadcrumbLink current className="font-semibold">
											{ROUTE_LABELS[route]}
										</BreadcrumbLink>
									</BreadcrumbItem>
								</>
							)}
						</BreadcrumbList>
					</Breadcrumb>
				</div>

				<Flex
					align="center"
					gap="lg"
					className="density-min-h-[6.5,8,9.5,11,12.5] density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
				>
					<HowToPlay />

					<AppearanceSettings variant="flush" tabs={TABS} animate="slide" />

					<NumbersMenu user={user} route={route} />
				</Flex>
			</Flex>
		</div>
	)
}
