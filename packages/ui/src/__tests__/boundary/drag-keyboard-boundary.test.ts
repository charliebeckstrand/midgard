import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Drag-keyboard boundary.
//
// A drag has two parts that the keyboard reaches: the keyboard reorder, and the
// Escape that cancels a pointer drag. Each part has one home.
//
//   1. A keyboard reorder is the APG lift, `useKeyboardLifted`. dnd-kit moves
//      an item only for the pointer: each call of `useSortableContext` passes
//      `keyboard: 'lift'`. A file on KEYBOARD_SENSOR still lets dnd-kit read the
//      keys. Each entry is backlog, and its reason names what the move to the
//      lift needs.
//
//   2. A live gesture claims Escape only through `claimEscape` in
//      `utilities/layer-stack.ts`. The claim holds the top of the layer stack,
//      so a dialog around the gesture stays open. A file that starts a drag adds
//      no keydown listener of its own. Only the layer stack, `useLayer`, and
//      the layer of an `Overlay` put a layer on the stack.

/** What starts a drag: a pointer capture, a pointer listener that tracks moves, a dnd-kit context or its sensors, or the drag controls of Motion. */
const DRAG_START =
	/\.setPointerCapture\??\.?\(|addEventListener\(\s*['"]pointermove['"]|<DndContext\b|\buseSortable(?:Context|Sensors)\(|\bDragControls\b/

/** A keydown listener that script adds. */
const KEYDOWN_LISTENER = /addEventListener\(\s*['"]keydown['"]/

/** A call of the sortable setup that does not pass a literal `keyboard: 'lift'`. */
const KEYBOARD_SENSORS = /\buseSortableContext\((?![^)]*\bkeyboard:\s*'lift')/

/** The files that put a layer on the layer stack. */
const LAYER_HOMES = new Set([
	'utilities/layer-stack.ts',
	'hooks/use-layer.ts',
	'primitives/overlay/use-overlay-layer.ts',
])

/** The files that define the sensors and the sortable setup that arms them. */
const SENSOR_HOMES = new Set([
	'primitives/sortable/use-sortable-sensors.ts',
	'primitives/sortable/use-sortable-context.ts',
])

/** A call of the sensors. Only the sortable setup arms them. */
const SENSORS_CALL = /\buseSortableSensors\(/

/** Files whose drag still reads the keys through dnd-kit, each with what the lift needs. */
const KEYBOARD_SENSOR: Record<string, string> = {
	'primitives/sortable/use-sortable-list.ts':
		'the lift must give the auto-scroll and the announcements that dnd-kit gives each sortable list',
	'modules/grid/grid-group-manager.tsx':
		'the lift must step between the group and the column zones of one context',
}

describe('drag-keyboard boundary', () => {
	const files = [...sourceFiles([srcDir], srcRelative)]

	const keyboardSensors = new Set(
		files
			.filter(([key, code]) => !SENSOR_HOMES.has(key) && KEYBOARD_SENSORS.test(code))
			.map(([key]) => key),
	)

	it('reorders with the keyboard only through the lift', () => {
		const violations = [...keyboardSensors].filter((key) => !(key in KEYBOARD_SENSOR))

		expect(
			violations,
			`files that let dnd-kit read the keys (pass \`keyboard: 'lift'\` to \`useSortableContext\`, and reorder with \`useKeyboardLifted\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('arms the sensors only through the sortable setup', () => {
		const violations = files
			.filter(([key, code]) => !SENSOR_HOMES.has(key) && SENSORS_CALL.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that call \`useSortableSensors\` (call \`useSortableContext\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('names the keyboard sensor of dnd-kit only in the sensors', () => {
		const violations = files
			.filter(([key, code]) => !SENSOR_HOMES.has(key) && /\bKeyboardSensor\b/.test(code))
			.map(([key]) => key)

		expect(violations, `files that name \`KeyboardSensor\`:\n  ${violations.join('\n  ')}`).toEqual(
			[],
		)
	})

	it('claims Escape for a drag only through claimEscape', () => {
		const violations = files
			.filter(([, code]) => DRAG_START.test(code) && KEYDOWN_LISTENER.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that start a drag and listen for keys (claim Escape with \`claimEscape\` from \`utilities/layer-stack\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('puts a layer on the layer stack only in its homes', () => {
		const violations = files
			.filter(([key, code]) => !LAYER_HOMES.has(key) && /\bregisterLayer\(/.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that call \`registerLayer\` (use \`useLayer\` for a surface, or \`claimEscape\` for a gesture):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('lists only files that still need an entry', () => {
		const stale = Object.keys(KEYBOARD_SENSOR).filter((key) => !keyboardSensors.has(key))

		expect(stale, `entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})
})
