import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Listbox, ListboxOption } from '../../components/listbox'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../components/menu'
import { Tree, TreeItem } from '../../components/tree'
import { act, renderUI, screen, setupUser } from '../helpers'

type Pick = (name: string) => void

const names = ['Alpha', 'New file', 'New folder']

/**
 * A name with a space, typed into a list. Each kind of row activates on Space in
 * its own key handler, so each host has a case.
 */
describe('a Space in a typed name', () => {
	const hosts: [string, string, (pick: Pick) => ReactElement][] = [
		[
			'Tree',
			'treeitem',
			(pick) => (
				<Tree aria-label="Files">
					{names.map((name) => (
						<TreeItem key={name} label={name} onAction={() => pick(name)} />
					))}
				</Tree>
			),
		],
		[
			'Menu',
			'menuitem',
			(pick) => (
				<Menu defaultOpen>
					<MenuTrigger>
						<button type="button">Open</button>
					</MenuTrigger>
					<MenuContent>
						{names.map((name) => (
							<MenuItem key={name} onAction={() => pick(name)}>
								{name}
							</MenuItem>
						))}
					</MenuContent>
				</Menu>
			),
		],
		[
			'Listbox',
			'option',
			(pick) => (
				<Listbox<string> open aria-label="File" onValueChange={(name) => pick(name ?? '')}>
					{names.map((name) => (
						<ListboxOption key={name} value={name}>
							{name}
						</ListboxOption>
					))}
				</Listbox>
			),
		],
	]

	it.each(hosts)('goes on with the name in a %s and picks no row', async (_, role, host) => {
		const pick = vi.fn()

		renderUI(host(pick))

		const row = (name: string) => screen.getByRole(role, { name })

		act(() => row('Alpha').focus())

		const user = setupUser()

		await user.keyboard('new fo')

		expect(pick).not.toHaveBeenCalled()

		expect(row('New folder')).toHaveFocus()

		// No name goes on with a Space here, so it picks the row.
		await user.keyboard(' ')

		expect(pick).toHaveBeenCalledExactlyOnceWith('New folder')
	})

	it('picks the row when no name goes on with a Space', async () => {
		const pick = vi.fn()

		renderUI(
			<Tree aria-label="Files">
				{names.map((name) => (
					<TreeItem key={name} label={name} onAction={() => pick(name)} />
				))}
			</Tree>,
		)

		act(() => screen.getByRole('treeitem', { name: 'New file' }).focus())

		await setupUser().keyboard('a ')

		expect(pick).toHaveBeenCalledExactlyOnceWith('Alpha')
	})
})
