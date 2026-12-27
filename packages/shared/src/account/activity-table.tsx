'use client'

import type { Schema } from 'auth'
import { DateTime } from 'ui/date-time'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Text } from 'ui/text'
import { signInProviderNames } from '../auth/account'
import { dateFormat } from './date-format'

/** One event in the history of an account, as the gateway lists it. */
export type Activity = Schema<'Activity'>

/** Props for {@link ActivityTable}. */
export type ActivityTableProps = {
	/** The events, newest first. */
	activity: Activity[]
}

const methodNames: Record<string, string> = {
	password: 'a password',
	passkey: 'a passkey',
	...signInProviderNames,
}

const providerNames: Record<string, string> = signInProviderNames

const actionLabels: Record<string, string> = {
	signed_out_elsewhere: 'Signed out on the other devices',
	email_verified: 'Verified the email',
	email_changed: 'Changed the email',
	email_restored: 'Undid a change of the email',
	password_added: 'Added a password',
	password_changed: 'Changed the password',
	password_removed: 'Removed the password',
	password_reset: 'Reset the password',
	passkey_added: 'Added a passkey',
	passkey_removed: 'Removed a passkey',
	authenticator_added: 'Added an authenticator app',
	authenticator_removed: 'Removed the authenticator app',
	email_codes_on: 'Enabled email codes',
	email_codes_off: 'Disabled email codes',
	recovery_codes_created: 'Created new recovery codes',
	deactivated: 'Deactivated by an admin',
	reactivated: 'Reactivated by an admin',
	promoted: 'Made an admin by the operator',
	demoted: 'Removed from the admins by the operator',
}

/**
 * Gives the text for one event. An action that the gateway adds later shows its
 * raw name, so the table never hides an event.
 *
 * @internal
 */
function describe({ action, actor_id, detail }: Activity): string {
	const name = detail ? (providerNames[detail] ?? detail) : ''

	switch (action) {
		case 'signed_in':
			return detail ? `Signed in with ${methodNames[detail] ?? detail}` : 'Signed in'
		case 'account_connected':
			return `Connected a ${name} account`
		case 'account_disconnected':
			return `Disconnected a ${name} account`
		case 'second_factors_reset':
			// The operator has no account, so only a user is an actor.
			return actor_id
				? 'Removed the other ways to sign in'
				: 'Second factors removed by the operator'
		default:
			return actionLabels[action] ?? action
	}
}

/** Each column takes one third of the table. @internal */
const COLUMN_WIDTH = 'calc(100% / 3)'

const columns: GridColumn<Activity>[] = [
	{ id: 'activity', title: 'Activity', width: COLUMN_WIDTH, value: describe, cell: describe },
	{
		id: 'ip',
		title: 'IP address',
		width: COLUMN_WIDTH,
		value: (event) => event.ip ?? '',
		cell: (event) => event.ip ?? '',
	},
	{
		id: 'time',
		title: 'Time',
		width: COLUMN_WIDTH,
		value: (event) => event.created_at,
		cell: (event) => <DateTime value={event.created_at} format={dateFormat} />,
	},
]

const PAGE_SIZE = 10

/**
 * The recent activity of one account: the sign-ins, the changes to how the
 * account signs in, and the changes that an admin or the operator made. Each
 * column sorts, newest first by default, and a page has at most ten events.
 *
 * @remarks With one page of events, the table shows no page controls.
 */
export function ActivityTable({ activity }: ActivityTableProps) {
	if (activity.length === 0) return <Text tone="muted">No activity yet.</Text>

	return (
		<Grid
			columns={columns}
			phoneColumns={['activity', 'time', 'ip']}
			rows={activity}
			getKey={(event) => event.id}
			// The fixed layout keeps the columns equal, whatever they hold. Below the
			// least width, the table scrolls sideways, so the text of a column keeps its
			// room. On a phone, each event is a row of two lines.
			tableProps={{ 'aria-label': 'Recent activity', className: 'table-fixed sm:min-w-208' }}
			resizable={false}
			// The unsorted order is newest first too, so a click that clears the sort
			// would change nothing.
			sort={{ defaultValue: [{ column: 'time', direction: 'desc' }], cycle: 'toggle' }}
			pagination={
				activity.length > PAGE_SIZE
					? { defaultValue: { pageIndex: 0, pageSize: PAGE_SIZE } }
					: undefined
			}
		/>
	)
}
