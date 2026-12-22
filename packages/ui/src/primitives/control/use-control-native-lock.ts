'use client'

import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'

/** A native field: an `<input>` that writes a value, a `<select>`, or a `<textarea>`. */
type NativeField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

/** The state of a native field before a user edit. */
type NativeFieldState = {
	value: string
	checked: boolean
	files: FileList | null
	/** The selected flag of each option of a `<select>`, so a multiple select returns whole. */
	selected: readonly boolean[] | undefined
}

/** The input types that act as a button or hold no edit. They write no field, so the lock leaves them live. */
const BUTTON_TYPES = new Set(['button', 'submit', 'reset', 'image', 'hidden'])

/** The input types whose click toggles the field or opens a picker. */
const CLICK_TYPES = new Set(['checkbox', 'radio', 'file'])

/** The input types that take the native `readonly`: the text fields, whose edit the lock cancels. */
const TEXT_TYPES = new Set([
	'text',
	'search',
	'url',
	'tel',
	'email',
	'password',
	'number',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
])

/** The selector of each element that can be a native field. */
const FIELD_SELECTOR = 'input, select, textarea'

/**
 * The root element of each mounted scope that locks its native fields. A
 * native field belongs to the nearest root around it in the DOM tree.
 */
const roots = new WeakSet<Element>()

/** Whether the field is a text field, which tells a screen reader that it is read-only. */
function isTextField(field: NativeField): field is HTMLInputElement | HTMLTextAreaElement {
	return (
		field instanceof HTMLTextAreaElement ||
		(field instanceof HTMLInputElement && TEXT_TYPES.has(field.type))
	)
}

function isNativeField(element: unknown): element is NativeField {
	if (element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) return true

	return element instanceof HTMLInputElement && !BUTTON_TYPES.has(element.type)
}

/** The nearest root around the element, or `null` when no root holds it. */
function findRoot(element: Element): Element | null {
	for (let node = element.parentElement; node !== null; node = node.parentElement) {
		if (roots.has(node)) return node
	}

	return null
}

/**
 * The target as a native field of the root, or `null`. A field in a nested
 * scope belongs to that scope, which applies its own lock.
 */
function findField(root: Element, target: EventTarget | null): NativeField | null {
	return isNativeField(target) && findRoot(target) === root ? target : null
}

/** Each native field of the root in the subtree of the node, the node included. */
function fieldsIn(root: Element, node: Node): NativeField[] {
	if (!(node instanceof Element)) return []

	const candidates = [node, ...Array.from(node.querySelectorAll(FIELD_SELECTOR))]

	return candidates.filter((element): element is NativeField => findField(root, element) !== null)
}

/**
 * The field, or each radio of its group in the root. A radio that becomes
 * checked clears the other radios of its group, so the lock records and puts
 * back the whole group.
 */
function findGroup(root: Element, field: NativeField): NativeField[] {
	if (!(field instanceof HTMLInputElement) || field.type !== 'radio' || !field.name) return [field]

	return fieldsIn(root, root).filter(
		(other) =>
			other instanceof HTMLInputElement && other.type === 'radio' && other.name === field.name,
	)
}

function readState(field: NativeField): NativeFieldState {
	return {
		value: field.value,
		checked: field instanceof HTMLInputElement && field.checked,
		files: field instanceof HTMLInputElement ? field.files : null,
		selected:
			field instanceof HTMLSelectElement
				? Array.from(field.options, (option) => option.selected)
				: undefined,
	}
}

/**
 * Writes the recorded state back through the setters of the element. The value
 * tracker of React reads those setters, so it holds the same value as the DOM.
 */
function writeState(field: NativeField, state: NativeFieldState): void {
	if (field instanceof HTMLSelectElement) {
		for (const [index, option] of Array.from(field.options).entries()) {
			option.selected = state.selected?.[index] ?? false
		}

		return
	}

	if (field instanceof HTMLInputElement) {
		if (field.type === 'checkbox' || field.type === 'radio') {
			field.checked = state.checked

			return
		}

		// A file input takes a new value only as a file list.
		if (field.type === 'file') {
			if (state.files) field.files = state.files

			return
		}
	}

	field.value = state.value
}

/**
 * Locks the native fields of a scope while the scope is locked. A bound control
 * reads the lock from the Control scope, but a native element reads no context.
 * So the root of the scope refuses the edits of each native field that it holds,
 * and disables nothing, so the focused field keeps the focus.
 *
 * The root records the state of each field when the lock starts, when the field
 * mounts, and before each pointer press and key press on the field. So the
 * record holds each value that the app writes while the lock runs. While the
 * scope is locked, the root does these steps:
 *
 * - It cancels each text edit before the edit lands (`beforeinput`).
 * - It cancels the click that toggles a check box or a radio, or opens a file
 *   picker.
 * - It puts back the state of a field that changes another way, such as a
 *   `<select>`, a range, or a composition of an input method.
 *
 * The cancel also stops the event, so no handler of the app or of React sees
 * an edit that does not occur.
 *
 * Each text field also takes `aria-readonly="true"` while the scope is locked,
 * so a screen reader tells why an edit does nothing, as for a bound control.
 * When the lock ends, it puts back the earlier value of each attribute that it
 * wrote. It does not write to a field that has the mark already, such as the
 * input of a bound Combobox.
 *
 * @param rootRef - The element of the scope, or `undefined` for a scope that
 * renders no element. The hook then does nothing.
 * @param locked - Whether the scope is locked: the value that
 * `useControlLock` gives to the children of the scope.
 * @remarks The lock reads the DOM tree, not the React tree. A native field
 * belongs to the nearest root around it, so a nested scope, such as a filter
 * bar inside a `Form` that submits, applies its own lock. A native field in a
 * portal is outside the root, so it stays live. A bound control is read-only in
 * the scope already, so the lock changes nothing for it.
 * @internal
 */
export function useControlNativeLock(
	rootRef: RefObject<HTMLElement | null> | undefined,
	locked: boolean,
): void {
	// The root registers while it mounts, locked or not. So an unlocked scope
	// inside a locked scope keeps its fields live.
	useLayoutEffect(() => {
		const root = rootRef?.current

		if (!root) return

		roots.add(root)

		return () => {
			roots.delete(root)
		}
	}, [rootRef])

	useLayoutEffect(() => {
		const root = rootRef?.current

		if (!locked || !root) return

		const states = new WeakMap<NativeField, NativeFieldState>()

		// The earlier `aria-readonly` of each text field that the lock marks, or
		// `null` when it had none.
		const readOnlyMarks = new Map<HTMLElement, string | null>()

		const track = (field: NativeField) => {
			states.set(field, readState(field))

			if (!isTextField(field)) return

			const previous = field.getAttribute('aria-readonly')

			// A field that has the mark already keeps its own, such as the input of a
			// bound Combobox. React removes that mark when the scope unlocks, so the
			// lock must not write it back.
			if (previous === 'true') return

			readOnlyMarks.set(field, previous)

			field.setAttribute('aria-readonly', 'true')
		}

		for (const field of fieldsIn(root, root)) track(field)

		// A field that mounts while the scope is locked locks too. The observer
		// runs before the next event, so the field has a record before an edit.
		const observer = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of Array.from(record.addedNodes)) {
					for (const field of fieldsIn(root, node)) track(field)
				}
			}
		})

		observer.observe(root, { childList: true, subtree: true })

		// A press comes before each edit by the user, so the record holds the
		// value that the app wrote last.
		const record = (event: Event) => {
			const field = findField(root, event.target)

			if (!field) return

			for (const member of findGroup(root, field)) states.set(member, readState(member))
		}

		const cancelEdit = (event: Event) => {
			if (findField(root, event.target)) event.preventDefault()
		}

		const cancelClick = (event: Event) => {
			const field = findField(root, event.target)

			if (!(field instanceof HTMLInputElement) || !CLICK_TYPES.has(field.type)) return

			event.preventDefault()

			// React reads the toggle of a check box from the click, before the
			// browser undoes the cancel. Stopped here, the click reaches no handler.
			event.stopPropagation()
		}

		const restore = (event: Event) => {
			const field = findField(root, event.target)

			if (!field) return

			event.stopPropagation()

			for (const member of findGroup(root, field)) {
				const state = states.get(member)

				if (state) writeState(member, state)
			}
		}

		root.addEventListener('pointerdown', record, true)

		root.addEventListener('keydown', record, true)

		root.addEventListener('beforeinput', cancelEdit, true)

		root.addEventListener('click', cancelClick, true)

		root.addEventListener('input', restore, true)

		root.addEventListener('change', restore, true)

		return () => {
			observer.disconnect()

			root.removeEventListener('pointerdown', record, true)

			root.removeEventListener('keydown', record, true)

			root.removeEventListener('beforeinput', cancelEdit, true)

			root.removeEventListener('click', cancelClick, true)

			root.removeEventListener('input', restore, true)

			root.removeEventListener('change', restore, true)

			for (const [field, previous] of readOnlyMarks) {
				if (previous === null) field.removeAttribute('aria-readonly')
				else field.setAttribute('aria-readonly', previous)
			}
		}
	}, [rootRef, locked])
}
