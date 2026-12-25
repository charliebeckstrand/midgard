'use client'

import type { User } from 'auth'
import { Bot, ChartColumn, LogIn, Menu as MenuIcon, Numbers } from 'lucide-react'
import { useState } from 'react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { Button } from 'ui/button'
import { useIdleLoad } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from 'ui/menu'
import { useNewRunClick } from '../../hooks/use-new-run-click'
import { usePrefetchStats } from '../../queries/stats-queries'
import type { Route } from '../../utilities/seed'
import { ROUTE_LABELS, VS_SEGMENT } from '../../utilities/seed'

/** The code of the Stats dialog and its bar chart, which only a signed-in reader opens. */
const loadStatsDialog = () => import('../stats-dialog')

/**
 * The props of the item of `route`, when it is the route of the page: it is
 * the current item, and its label is extra bold (800). The token is `true`, not `page`,
 * because the link of the item opens another page: a new seed.
 */
function currentProps(route: Route, current: Route) {
	return route === current ? ({ 'aria-current': 'true', className: 'font-extrabold' } as const) : {}
}

/** Props for {@link NumbersMenu}. */
export type NumbersMenuProps = {
	/** The signed-in user, or none. Sign-in is optional. */
	user?: User
	/** The route of the page, which the menu marks. */
	route: Route
}

/**
 * The menu at the right of the header. Standard starts the solo run of a new
 * seed, and Vs CPU starts the run of a new seed against the CPU. Under a
 * divider are the items of the account: a reader with no session gets Sign in,
 * and a
 * signed-in reader gets Verify email (until the email is verified), Stats,
 * which opens the stats of the reader on the tab of the route of the page,
 * Account, which opens the account page, and Sign out.
 *
 * A plain click on Standard or Vs CPU goes to the address of a new seed at
 * once, with no redirect (`useNewRunClick`). The item of the mode of the page
 * is a Reset of the board, so it asks the reader to confirm while the run goes
 * on with a placed number. The address of each item, `/` or `/vs`, is for a new
 * tab.
 *
 * The item of the route of the page is bold, and it is the current item
 * (`aria-current`). The route comes from the props of the page, not from the
 * address after the hydration, so the item is marked at the first open.
 *
 * When the menu opens, it reads the stats of a signed-in reader with a
 * verified email, so Stats opens with its stats. The stats of any other reader
 * are not read.
 *
 * The Stats dialog and its bar chart load in idle time after the mount, and
 * only for a signed-in reader (`useIdleLoad`). Thus the chart is not in the
 * first code of a run page, and a reader with no session never loads it. A
 * press on Stats before the load opens the dialog when its code arrives.
 *
 * The menu itself is not lazy: the share menu of the score bar keeps the menu
 * code of ui in the first code of a run page.
 */
export function NumbersMenu({ user, route }: NumbersMenuProps) {
	const [statsOpen, setStatsOpen] = useState(false)

	const statsDialog = useIdleLoad(user ? loadStatsDialog : null)

	const prefetchStats = usePrefetchStats()

	const startSolo = useNewRunClick(false)

	const startVsCpu = useNewRunClick(true)

	return (
		<>
			<Menu
				placement="bottom-end"
				onOpenChange={(open) => {
					if (open && user?.is_verified) prefetchStats()
				}}
			>
				<MenuTrigger>
					<Button variant="plain" aria-label="Menu">
						<Icon icon={<MenuIcon />} />
					</Button>
				</MenuTrigger>

				<MenuContent aria-label="Menu">
					<MenuItem href="/" onClick={startSolo} {...currentProps('solo', route)}>
						<Icon icon={<Numbers />} />
						<MenuLabel>{ROUTE_LABELS.solo}</MenuLabel>
					</MenuItem>

					<MenuItem href={`/${VS_SEGMENT}`} onClick={startVsCpu} {...currentProps('vsCpu', route)}>
						<Icon icon={<Bot />} />
						<MenuLabel>{ROUTE_LABELS.vsCpu}</MenuLabel>
					</MenuItem>

					<MenuSeparator />

					{user ? (
						<>
							<VerifyEmailMenuItem user={user} />

							<MenuItem onAction={() => setStatsOpen(true)}>
								<Icon icon={<ChartColumn />} />
								<MenuLabel>Stats</MenuLabel>
							</MenuItem>

							<AccountMenuItem user={user} />

							<SignOutMenuItem />
						</>
					) : (
						<MenuItem href="/login">
							<Icon icon={<LogIn />} />
							<MenuLabel>Sign in</MenuLabel>
						</MenuItem>
					)}
				</MenuContent>
			</Menu>

			{user && statsDialog && (
				<statsDialog.StatsDialog
					open={statsOpen}
					onOpenChange={setStatsOpen}
					user={user}
					mode={route}
				/>
			)}
		</>
	)
}
