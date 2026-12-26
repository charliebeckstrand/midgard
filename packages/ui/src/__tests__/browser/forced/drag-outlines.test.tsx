import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Card } from '../../../components/card'
import { FileUploadDrop, FileUploadGrid } from '../../../components/file-upload'
import { cn } from '../../../core/cn'
import { ChatPrompt } from '../../../modules/chat'
import { Kanban, KanbanColumn, KanbanColumnBody } from '../../../modules/kanban'
import { QueryBuilder, createGroup } from '../../../modules/query'
import { k as grid } from '../../../recipes/kata/grid'
import { k as kanban } from '../../../recipes/kata/kanban'
import { k as queryBuilder } from '../../../recipes/kata/query-builder'
import { present, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The outlines of a drag under forced colors. Forced colors remove the fill of a drop target and
 * the shadow of a lift, so a target draws a 2 px `Highlight` outline, and a lift draws one of 4 px.
 * Each outline is inside the box, so a list that clips its content does not cut it. A QueryBuilder
 * node and a photo of a FileUploadGrid have no padding, so their outlines are outside the box and do
 * not cover their parts.
 */

/** A builder that reorders, with a nested group. */
const builder = (
	<QueryBuilder
		fields={[{ name: 'name', label: 'Name', type: 'text' }]}
		value={createGroup('and', [{ ...createGroup('or', []), id: 'g' }])}
		onValueChange={() => {}}
		reorder
	/>
)

const targets: [name: string, ui: ReactElement, state: string, host: string, painted?: string][] = [
	[
		'a Kanban column',
		<Kanban key="kanban" columns={[{ id: 'todo', items: [] }]} getKey={String} aria-label="Board">
			<KanbanColumn value="todo" aria-label="To do">
				<KanbanColumnBody />
			</KanbanColumn>
		</Kanban>,
		'data-over',
		'[data-column-id="todo"]',
	],
	['a QueryBuilder group', builder, 'data-over', '[data-group-id="g"]'],
	[
		'a FileUpload zone',
		<FileUploadDrop key="upload" aria-label="Files" />,
		'data-drag-over',
		'[data-slot="file-upload"]',
	],
	[
		'the field of a ChatPrompt',
		<ChatPrompt key="prompt" value="" onValueChange={() => {}} onSubmit={() => {}} />,
		'data-drag-over',
		'[data-slot="chat-prompt-drop"]',
		'[data-slot="control-frame"]',
	],
]

const lifts: [name: string, ui: ReactElement, state: string, host: string, offset: string][] = [
	['a QueryBuilder node', builder, 'data-lifted', '[data-slot="query-sortable"]', '2px'],
	[
		'a photo of a FileUploadGrid',
		<FileUploadGrid key="photos" defaultValue={[{ key: 'a', url: 'data:,' }]} />,
		'data-lifted',
		'[data-slot="file-upload-tile"]',
		'2px',
	],
	[
		'the copy of a QueryBuilder node',
		<div key="copy" data-slot="copy" className={cn(queryBuilder().sortable.copy)} />,
		'data-overlay',
		'[data-slot="copy"]',
		'2px',
	],
	[
		'a Kanban column',
		<Card key="column" bg="tint" className={cn(kanban().column.base)} />,
		'data-dragging',
		'[data-slot="card"]',
		'-4px',
	],
	[
		'the copy of a Kanban card',
		<Card key="card" bg="surface" className={cn(kanban().card.active)} />,
		'data-overlay',
		'[data-slot="card"]',
		'-4px',
	],
	[
		'a Grid row',
		<div key="row" data-slot="row" className={cn(grid.row.reorder.dragging)} />,
		'data-dragging',
		'[data-slot="row"]',
		'-4px',
	],
	[
		'a Grid column',
		<div key="column" data-slot="column" className={cn(grid.reorder.cell.base)} />,
		'data-dragging',
		'[data-slot="column"]',
		'-4px',
	],
]

/** Renders `ui`, puts the drag state on `host`, and reads the outline of the painted element. */
function outline(ui: ReactElement, state: string, host: string, painted?: string) {
	const { container } = renderUI(ui)

	const target = present(container.querySelector<HTMLElement>(host), host)

	target.setAttribute(state, '')

	const element = painted ? present(target.querySelector<HTMLElement>(painted), painted) : target

	const { outlineStyle, outlineWidth, outlineOffset, outlineColor } = getComputedStyle(element)

	return { outlineStyle, outlineWidth, outlineOffset, outlineColor }
}

describe('drag outlines under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it.each(targets)('outlines %s that a drag is over', (_name, ui, state, host, painted) => {
			expect(outline(ui, state, host, painted)).toEqual({
				outlineStyle: 'solid',
				outlineWidth: '2px',
				outlineOffset: '-2px',
				outlineColor: systemColor('Highlight'),
			})
		})

		it.each(lifts)('outlines %s that a drag lifts', (_name, ui, state, host, offset) => {
			expect(outline(ui, state, host)).toEqual({
				outlineStyle: 'solid',
				outlineWidth: '4px',
				outlineOffset: offset,
				outlineColor: systemColor('Highlight'),
			})
		})
	})
})
