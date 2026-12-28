'use client'

import { Download, Ellipsis } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'
import { useGridExportActions } from 'ui/modules/grid'
import { useHeldFolders } from '../../queries/folders-queries'
import type { VinylRecord } from '../../types'
import { exportColumns } from '../../utilities/export-columns'

/** Props for {@link RecordsMenu}. */
export type RecordsMenuProps = {
	/** What the records are, such as the name of their folder. It is the title of the menu and the name of the file. */
	title: string
	/** The records to export, in the order of the file. */
	records: readonly VinylRecord[]
	/** The rows before the exports. */
	children?: ReactNode
	/** The rows after the exports. */
	after?: ReactNode
	/** Whether the menu cannot open. */
	disabled?: boolean
}

/** The menu of a bar, which exports its records. Its button shows a spinner while a file is on its way. */
export function RecordsMenu({ title, records, children, after, disabled }: RecordsMenuProps) {
	const folders = useHeldFolders() ?? []

	const { actions, pending } = useGridExportActions({
		exportable: [{ csv: { filename: `${title}.csv` } }, { excel: { filename: `${title}.xlsx` } }],
		columns: exportColumns(folders),
		rows: () => [...records],
	})

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="flush" aria-label="More" disabled={disabled} loading={pending}>
					<Icon icon={<Ellipsis />} />
				</Button>
			</MenuTrigger>

			<MenuContent title={title}>
				{children}

				{actions.map(({ type, label, run }) => (
					<MenuItem key={type} disabled={records.length === 0} onAction={() => void run()}>
						<Icon icon={<Download />} />
						<MenuLabel>
							{label} ({records.length})
						</MenuLabel>
					</MenuItem>
				))}

				{after}
			</MenuContent>
		</Menu>
	)
}
