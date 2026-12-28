'use client'

import type { ComponentProps } from 'react'
import { useLayoutEffect, useMemo } from 'react'
import { cn } from '../../core/cn'
import { createContext } from '../../core/create-context'
import type { A11yRelation } from '../../hooks/a11y/use-a11y-scope'
import { useA11yScope } from '../../hooks/a11y/use-a11y-scope'
import { k } from '../../recipes/kata/command-palette'
import { createSlot } from '../../utilities/create-slot'
import type { KbdProps } from '../kbd'
import { Kbd } from '../kbd'

/** The slots of a result row. */
const row = k.item()

/** The slots of the result listbox. */
const list = k()

// A stable reference; an inline literal re-derives the scope every render.
const GROUP_SLOTS = { heading: 'labelledby' } satisfies Record<string, A11yRelation>

type CommandPaletteGroupContextValue = {
	headingId: string
	/** Called by a mounted heading with the id it renders; the group names itself from that id. */
	register: (renderedId?: string) => () => void
}

/**
 * Carries the group's generated heading id down to its {@link CommandPaletteHeading},
 * and the registration that tells the group a heading rendered.
 *
 * @internal
 */
const [CommandPaletteGroupContext, useCommandPaletteGroupContext] = createContext<
	CommandPaletteGroupContextValue | undefined
>('CommandPaletteGroup', {
	default: undefined,
})

/** Props for {@link CommandPaletteGroup}; extends native `<div>` attributes. */
export type CommandPaletteGroupProps = ComponentProps<'div'>

/**
 * A `role="group"` region of palette items within the listbox. Nest a
 * {@link CommandPaletteHeading} to name it, the way `<MenuSection>` pairs with
 * `<MenuHeading>`.
 *
 * @remarks
 * The pair replaces the old `title` prop, so grouping is composition here as it
 * is in Menu. The grouping is a `<div>` with `role="group"`, as in the WAI-ARIA
 * listbox pattern, so the props and the ref are those of a `<div>`.
 */
export function CommandPaletteGroup({ className, children, ...props }: CommandPaletteGroupProps) {
	// The library's slot-registration scope, which Panel and Control also build
	// on. It reference-counts, so a remounting heading cannot drop the name, and
	// it takes the id the heading renders rather than assuming the derived one.
	const scope = useA11yScope({ slots: GROUP_SLOTS })

	const value = useMemo<CommandPaletteGroupContextValue>(
		() => ({ headingId: scope.ids.heading, register: scope.register.heading }),
		[scope.ids.heading, scope.register.heading],
	)

	return (
		// biome-ignore lint/a11y/useSemanticElements: the public props and ref of this part are those of a <div>. A <fieldset> changes both.
		<div
			data-slot="command-palette-group"
			{...scope.ariaProps}
			className={cn(list.group, className)}
			{...props}
			role="group"
		>
			<CommandPaletteGroupContext value={value}>{children}</CommandPaletteGroupContext>
		</div>
	)
}

/** Props for {@link CommandPaletteHeading}; extends native `<div>` attributes. */
export type CommandPaletteHeadingProps = ComponentProps<'div'>

/**
 * The heading of the enclosing {@link CommandPaletteGroup}, which renders the
 * group's visible title and registers as its `aria-labelledby` target.
 */
export function CommandPaletteHeading({ className, id, ...props }: CommandPaletteHeadingProps) {
	const group = useCommandPaletteGroupContext()

	const register = group?.register

	// The id the element renders, which a caller's own `id` wins. It is the id
	// registered too, so the group's `aria-labelledby` always names the element
	// that is there.
	const headingId = id ?? group?.headingId

	useLayoutEffect(() => register?.(headingId), [register, headingId])

	return (
		<div
			id={headingId}
			data-slot="command-palette-heading"
			className={cn(list.title, className)}
			{...props}
		/>
	)
}

/** Props for {@link CommandPaletteLabel}; extends native `<span>` attributes. */
export type CommandPaletteLabelProps = ComponentProps<'span'>

/** Primary text slot for a {@link CommandPaletteItem}. */
export const CommandPaletteLabel = createSlot('span', 'command-palette-label', row.label)

/** Props for {@link CommandPaletteText}; extends native `<span>` attributes. */
export type CommandPaletteTextProps = ComponentProps<'span'>

/**
 * A `<span>` that stacks a {@link CommandPaletteLabel} over a
 * {@link CommandPaletteDescription} in a {@link CommandPaletteItem}. Without
 * it, the description sits beside the label. It takes the free width of the row, so a
 * leading icon stays beside the text and a shortcut stays at the end.
 *
 * @example
 * ```tsx
 * <CommandPaletteItem>
 *   <CommandPaletteText>
 *     <CommandPaletteLabel>Stella's Ice Cream</CommandPaletteLabel>
 *     <CommandPaletteDescription>Sherwood, Oregon</CommandPaletteDescription>
 *   </CommandPaletteText>
 * </CommandPaletteItem>
 * ```
 */
export const CommandPaletteText = createSlot('span', 'command-palette-text', row.text)

/** Props for {@link CommandPaletteDescription}; extends native `<span>` attributes. */
export type CommandPaletteDescriptionProps = ComponentProps<'span'>

/** Secondary text slot for a {@link CommandPaletteItem}. */
export const CommandPaletteDescription = createSlot(
	'span',
	'command-palette-description',
	row.description,
)

/** Props for {@link CommandPaletteNote}; extends native `<div>` attributes. */
export type CommandPaletteNoteProps = ComponentProps<'div'>

/**
 * A row that tells the state of the results, such as a load that goes on or
 * failed. It is no command: the highlight skips it, and a press does nothing.
 * It takes the same slots as a {@link CommandPaletteItem}, and it does not dim.
 *
 * @remarks
 * The listbox can own only options, so the note is a disabled option. It
 * counts as a result, so the palette shows no "No results" beside it. The keys
 * do not reach it, so speak its text with `useA11yAnnouncements`.
 *
 * @example
 * ```tsx
 * <CommandPaletteNote>
 *   <CommandPaletteText>
 *     <CommandPaletteLabel>No records found</CommandPaletteLabel>
 *     <CommandPaletteDescription>Try fewer words</CommandPaletteDescription>
 *   </CommandPaletteText>
 * </CommandPaletteNote>
 * ```
 */
export function CommandPaletteNote({ className, ...props }: CommandPaletteNoteProps) {
	return (
		<div
			data-slot="command-palette-note"
			className={cn(list.note, className)}
			{...props}
			role="option"
			tabIndex={-1}
			aria-disabled="true"
		/>
	)
}

/** Props for {@link CommandPaletteShortcut}; same as {@link KbdProps}. */
export type CommandPaletteShortcutProps = KbdProps

/** Keyboard-shortcut hint slot for a {@link CommandPaletteItem}, built on Kbd. */
export function CommandPaletteShortcut({ className, ...props }: CommandPaletteShortcutProps) {
	return (
		<Kbd data-slot="command-palette-shortcut" className={cn(row.shortcut, className)} {...props} />
	)
}
