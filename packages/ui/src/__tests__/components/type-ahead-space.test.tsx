import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption } from '../../components/listbox'
import {
	Menu,
	MenuContent,
	MenuItem,
	MenuLabel,
	MenuShortcut,
	MenuTrigger,
} from '../../components/menu'
import { Tree, TreeItem } from '../../components/tree'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../utilities/media-query'
import { act, renderUI, screen, setupUser, stubMatchMedia } from '../helpers'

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

	it('picks the row when only its suffix comes after the typed label', async () => {
		const pick = vi.fn()

		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Alpha" onAction={() => pick('Alpha')} />
				<TreeItem label="Reports" suffix="3 files" onAction={() => pick('Reports')} />
			</Tree>,
		)

		// The name of the row has a space after the label.
		expect(screen.getByRole('treeitem', { name: 'Reports 3 files' })).toBeInTheDocument()

		act(() => screen.getByRole('treeitem', { name: 'Alpha' }).focus())

		await setupUser().keyboard('reports ')

		expect(pick).toHaveBeenCalledExactlyOnceWith('Reports')
	})

	it('picks the option when only its description comes after the typed label', async () => {
		const pick = vi.fn()

		renderUI(
			<Listbox<string> open aria-label="Plan" onValueChange={pick}>
				<ListboxOption value="free">
					<ListboxLabel>Free</ListboxLabel>
				</ListboxOption>
				<ListboxOption value="team">
					<ListboxLabel>Team</ListboxLabel> <ListboxDescription>For groups</ListboxDescription>
				</ListboxOption>
			</Listbox>,
		)

		act(() => screen.getByRole('option', { name: 'Free' }).focus())

		await setupUser().keyboard('team ')

		expect(pick).toHaveBeenCalledExactlyOnceWith('team')
	})

	/** A menu whose first label is also the start of a name with a shortcut after it. */
	const shortcutMenu = (pick: Pick) => (
		<Menu defaultOpen sheet placement="bottom-start">
			<MenuTrigger>
				<button type="button">Open</button>
			</MenuTrigger>
			<MenuContent>
				<MenuItem onAction={() => pick('Cut')}>
					<MenuLabel>Cut</MenuLabel> <MenuShortcut>⌘X</MenuShortcut>
				</MenuItem>
				<MenuItem onAction={() => pick('Copy all')}>
					<MenuLabel>Copy all</MenuLabel>
				</MenuItem>
				<MenuItem onAction={() => pick('Copy as')}>
					<MenuLabel>Copy as</MenuLabel>
				</MenuItem>
			</MenuContent>
		</Menu>
	)

	it('picks the row when only its shortcut comes after the typed label', async () => {
		const pick = vi.fn()

		renderUI(shortcutMenu(pick))

		act(() => screen.getByRole('menuitem', { name: 'Copy as' }).focus())

		await setupUser().keyboard('cut ')

		expect(pick).toHaveBeenCalledExactlyOnceWith('Cut')
	})

	// The sheet mounts its rows after the roving hook runs its effects.
	it('goes on with the name in the sheet of a Menu', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const pick = vi.fn()

		renderUI(shortcutMenu(pick))

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		act(() => screen.getByRole('menuitem', { name: /^Cut/ }).focus())

		await setupUser().keyboard('copy as')

		expect(pick).not.toHaveBeenCalled()

		expect(screen.getByRole('menuitem', { name: 'Copy as' })).toHaveFocus()
	})
})
