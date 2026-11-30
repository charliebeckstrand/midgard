// @vitest-environment node
import { isPropertySignatureDeclaration, type Node } from 'typescript/unstable/ast'
import {
	type Project,
	SignatureKind,
	SymbolFlags,
	type Symbol as TsSymbol,
	type Type,
} from 'typescript/unstable/sync'
import { afterAll, describe, expect, it } from 'vitest'
import {
	barrelExports,
	openPublicProject,
	publicBarrels,
	resolvedSymbol,
} from '../helpers/public-barrels'
import { startTypeScript } from '../helpers/ts-server'
import { srcRelative } from '../helpers/walk-source'

// A prop takes the name that the vocabulary of CONVENTIONS §4.9 gives for its
// idea. This gate reads each props type and each options type of the public
// barrels with the checker, so a key that a type takes from a base or a shared
// type counts too. It holds these rows of the table: no alias in the last
// column, a heading level typed `HeadingLevel`, a severity whose kinds are the
// kinds of `AlertSeverity`, `multiple` for more than one at once, `formatValue`
// for a number formatter, a time with no unit suffix, `on<Thing>Click` for the
// activation of an item, and `on<State>Change` for a change of a state. The
// last row holds a triple too: the callback of `x` and `defaultX` is `onXChange`.
// The `onChange` row is out of scope: a native `onChange` is correct on a
// component that takes the native base of an input. The gate also holds the
// feature row: a feature prop is `boolean | <Owner><Feature>Options`, and a key
// that tunes the feature goes into the options, not beside the prop.
// `PENDING_OPTIONS` lets each current break stay until its PR.

/** Each alias of the table, and the name that replaces it. */
const ALIASES = new Map([
	['isOpen', 'open'],
	['isDisabled', 'disabled'],
	['isReadOnly', 'readOnly'],
	['pending', 'loading'],
	['dismissible', 'closable'],
	['finalFocus', 'returnFocusTo'],
	['virtual', 'virtualize'],
	['preventClose', 'closeOnClick'],
])

/** A time in milliseconds with its unit in the name, such as `debounceMs`. */
const UNIT_SUFFIX = /^(\w+)Ms$/

/** An item handler that ends in `Press`, such as `onDayPress`. */
const PRESS_HANDLER = /^(on\w+)Press$/

/**
 * A function whose first parameter is a number, such as `(value: number) => string`
 * or `(diffMs: number, now: Date, then: Date) => string`.
 */
const NUMBER_FORMATTER = /^\(\s*\w+\s*:\s*number\s*[,)]/

/** A union of heading levels written by hand, such as `1 | 2 | 3`. */
const HAND_LEVELS = /^\(?\s*[1-6](?:\s*\|\s*[1-6])+\s*\)?$/

/**
 * Each feature prop that breaks the option-object row today, by the PR of the
 * plan that fixes it. Each PR removes its rows, and the last PR leaves the
 * list empty.
 */
const PENDING_OPTIONS = new Map<string, number>([
	// PR 2: inputs
	['CreditCardInputCvvProps.clearable', 2],
	['CreditCardInputExpiryProps.clearable', 2],
	['CreditCardInputProps.clearable', 2],
	['CurrencyInputProps.clearable', 2],
	['DateInputProps.clearable', 2],
	['InputProps.clearable', 2],
	['ListboxProps.truncate', 2],
	['MaskInputProps.clearable', 2],
	['NumberInputProps.clearable', 2],
	['PasswordConfirmNewProps.clearable', 2],
	['PasswordConfirmRepeatProps.clearable', 2],
	['PasswordInputProps.clearable', 2],
	['SearchInputProps.clearable', 2],
	['SelectProps.truncate', 2],
	['TagInputProps.clearable', 2],
	// PR 3: overlays and media
	['ChatMessageProps.contextMenu', 3],
	['DatePickerProps.relative', 3],
	['LightboxProps.closable', 3],
	['LightboxProps.thumbnails', 3],
	// PR 4: charts, and the `TooltipConfig` rename to `TooltipOptions`
	['AreaChartProps.axes', 4],
	['AreaChartProps.contextMenu', 4],
	['AreaChartProps.crosshair', 4],
	['AreaChartProps.legend', 4],
	['AreaChartProps.tooltip', 4],
	['AvatarProps.tooltip', 4],
	['BadgeProps.tooltip', 4],
	['BarChartProps.axes', 4],
	['BarChartProps.cells', 4],
	['BarChartProps.contextMenu', 4],
	['BarChartProps.crosshair', 4],
	['BarChartProps.legend', 4],
	['BarChartProps.tooltip', 4],
	['BubbleChartProps.axes', 4],
	['BubbleChartProps.contextMenu', 4],
	['BubbleChartProps.crosshair', 4],
	['BubbleChartProps.legend', 4],
	['BubbleChartProps.tooltip', 4],
	['ButtonProps.tooltip', 4],
	['ChoroplethChartProps.contextMenu', 4],
	['ChoroplethChartProps.legend', 4],
	['ComboChartProps.axes', 4],
	['ComboChartProps.contextMenu', 4],
	['ComboChartProps.crosshair', 4],
	['ComboChartProps.legend', 4],
	['ComboChartProps.tooltip', 4],
	['CommandPaletteCloseProps.tooltip', 4],
	['CommandPaletteShortcutProps.tooltip', 4],
	['CopyButtonProps.tooltip', 4],
	['DonutChartProps.contextMenu', 4],
	['DonutChartProps.legend', 4],
	['DonutChartProps.tooltip', 4],
	['FormResetProps.tooltip', 4],
	['FormSubmitProps.tooltip', 4],
	['HeatmapChartProps.contextMenu', 4],
	['HeatmapChartProps.legend', 4],
	['HeatmapChartProps.tooltip', 4],
	['HoldButtonProps.tooltip', 4],
	['IconButtonProps.tooltip', 4],
	['IconProps.tooltip', 4],
	['KbdProps.tooltip', 4],
	['LineChartProps.axes', 4],
	['LineChartProps.contextMenu', 4],
	['LineChartProps.crosshair', 4],
	['LineChartProps.legend', 4],
	['LineChartProps.tooltip', 4],
	['LinkProps.tooltip', 4],
	['MapPlatNumericProps.legend', 4],
	['MapPlatProps.legend', 4],
	['MenuShortcutProps.tooltip', 4],
	['PaginationNextProps.tooltip', 4],
	['PaginationPageProps.tooltip', 4],
	['PaginationPreviousProps.tooltip', 4],
	['PieChartProps.contextMenu', 4],
	['PieChartProps.legend', 4],
	['PieChartProps.tooltip', 4],
	['ScatterChartProps.axes', 4],
	['ScatterChartProps.contextMenu', 4],
	['ScatterChartProps.crosshair', 4],
	['ScatterChartProps.legend', 4],
	['ScatterChartProps.tooltip', 4],
	['SeatChartProps.contextMenu', 4],
	['SeatChartProps.legend', 4],
	['SeatChartProps.tooltip', 4],
	['SegmentItemProps.tooltip', 4],
	['SwatchProps.tooltip', 4],
	['TabProps.tooltip', 4],
	['TimeAgoProps.tooltip', 4],
	['TooltipProps.content', 4],
	// PR 5: grid and map
	['GridProps.columnManager', 5],
	['GridProps.contextMenu', 5],
	['GridProps.exportable', 5],
	['GridProps.pagination', 5],
	['GridProps.range', 5],
	['GridProps.reorder', 5],
	['MapPointsProps.cluster', 5],
])

/**
 * A state that the table names, such as `loading`. A state is not a feature
 * that options tune, so the option-object row does not apply to it.
 */
const STATES = new Set(['open', 'disabled', 'readOnly', 'loading'])

/**
 * A sibling key that tunes a feature only while it is on, such as `clearLabel`
 * beside `clearable`: the stem of the feature, an optional `e`, and a suffix.
 */
const SIBLING_SUFFIX = /^(Label|Tooltip|Detail)$/

/** Each exported `<Name>Props` and `<Name>Options` type of the public barrels, once. */
function publicProps(project: Project): TsSymbol[] {
	const found = new Map<number, TsSymbol>()

	for (const barrel of publicBarrels()) {
		for (const symbol of barrelExports(project, barrel)) {
			if (!/(Props|Options)$/.test(symbol.name)) continue

			const props = resolvedSymbol(project.checker, symbol)

			if (props.flags & SymbolFlags.TypeAlias) found.set(props.id, props)
		}
	}

	return [...found.values()]
}

/** The type of the exported `AlertSeverity`. */
function alertSeverity(project: Project) {
	const { checker } = project

	for (const barrel of publicBarrels()) {
		const symbol = barrelExports(project, barrel).find((s) => s.name === 'AlertSeverity')

		if (symbol) return checker.getDeclaredTypeOfSymbol(resolvedSymbol(checker, symbol))
	}

	throw new Error('no public barrel exports AlertSeverity')
}

/** The written type of a property, if it declares one. */
function typeText(project: Project, property: TsSymbol): string | undefined {
	const declaration: Node | undefined = property.declarations?.[0]?.resolve(project)

	if (!declaration || !isPropertySignatureDeclaration(declaration) || !declaration.type) return

	return declaration.getSourceFile().text.slice(declaration.type.pos, declaration.type.end).trim()
}

/** The type of a property without `undefined` and `null`. */
function valueType(project: Project, property: TsSymbol): Type | undefined {
	const { checker } = project

	const type = checker.getTypeOfSymbol(property)

	return type && checker.getNonNullableType(type)
}

/**
 * Whether `onX` reports a new value of the key `x`: its first parameter and
 * `x` take the same values. `confirm` and `onConfirm` pass, because the key is
 * the config of a button and the callback takes no value.
 */
function reportsState(project: Project, state: TsSymbol, callback: TsSymbol): boolean {
	const { checker } = project

	const stateType = valueType(project, state)

	const callbackType = valueType(project, callback)

	if (!stateType || !callbackType) return false

	const [signature] = checker.getSignaturesOfType(callbackType, SignatureKind.Call)

	if (!signature || signature.getParameters().length === 0) return false

	const parameter = checker.getParameterType(signature, 0)

	const reported = parameter && checker.getNonNullableType(parameter)

	return Boolean(
		reported &&
			checker.isTypeAssignableTo(reported, stateType) &&
			checker.isTypeAssignableTo(stateType, reported),
	)
}

/** Each break of a naming pattern of the table by `property`, as a fix. */
function patternBreaks(property: TsSymbol, text: string | undefined): string[] {
	const fixes: string[] = []

	const unit = UNIT_SUFFIX.exec(property.name)

	if (unit)
		fixes.push(`name it \`${unit[1]}\`: a time prop is in milliseconds, with no unit in its name`)

	const press = PRESS_HANDLER.exec(property.name)

	if (press) fixes.push(`name it \`${press[1]}Click\``)

	if (property.name === 'type' && text?.includes("'multiple'")) {
		fixes.push('name it `multiple`, a boolean that discriminates the value')
	}

	if (property.name === 'format' && text && NUMBER_FORMATTER.test(text)) {
		fixes.push('name it `formatValue`')
	}

	return fixes
}

/**
 * The fix for a `sortable` flag beside `onReorder`, which names the grip that
 * starts the drag. A `sortable` with no `onReorder`, as on a Grid column, lets a
 * part sort by value and keeps its name.
 */
function gripBreaks(property: TsSymbol, byName: ReadonlyMap<string, TsSymbol>): string[] {
	return property.name === 'sortable' && byName.has('onReorder')
		? ['name it `handle`: it turns the grip of a reorder on or off']
		: []
}

/**
 * The fix for an `on<Y>Change` that reports a key `x` with a `defaultX` but
 * does not take the name `onXChange`, as `onActiveHighlightChange` beside
 * `activeHighlightId`. A key that has its own `onXChange` already is out of
 * scope, so `onMonthChange` beside `value` and `onValueChange` passes. A key of
 * a React base, such as the native `checked`, reports through the native
 * `onChange`, so it is out of scope too.
 */
function tripleBreaks(
	project: Project,
	callback: TsSymbol,
	byName: ReadonlyMap<string, TsSymbol>,
): string[] {
	const fixes: string[] = []

	for (const [name, state] of byName) {
		const pascal = `${name.charAt(0).toUpperCase()}${name.slice(1)}`

		const expected = `on${pascal}Change`

		if (callback.name === expected || byName.has(expected) || !byName.has(`default${pascal}`)) {
			continue
		}

		const file = state.declarations?.[0]?.resolve(project)?.getSourceFile().fileName

		if (!file || file.includes('node_modules')) continue

		if (reportsState(project, state, callback)) {
			fixes.push(`name it \`${expected}\`, as it reports \`${name}\``)
		}
	}

	return fixes
}

/**
 * Each break of a naming pattern by a key that ui declares, as a fix. A key of
 * a React base, such as the native `onKeyPress`, keeps its name.
 */
function ownBreaks(
	project: Project,
	property: TsSymbol,
	text: string | undefined,
	byName: ReadonlyMap<string, TsSymbol>,
): string[] {
	const file = property.declarations?.[0]?.resolve(project)?.getSourceFile().fileName

	if (!file || file.includes('node_modules')) return []

	const fixes = [...patternBreaks(property, text), ...gripBreaks(property, byName)]

	const handler = /^on([A-Z]\w*)$/.exec(property.name)?.[1]

	if (!handler) return fixes

	if (handler.endsWith('Change')) return [...fixes, ...tripleBreaks(project, property, byName)]

	const state = `${handler.charAt(0).toLowerCase()}${handler.slice(1)}`

	const stateProperty = byName.get(state)

	if (stateProperty && reportsState(project, stateProperty, property)) {
		fixes.push(`name it \`${property.name}Change\`, as it reports \`${state}\``)
	}

	return fixes
}

/** Whether ui declares `symbol`, not a package or the library of the language. */
function declaredInUi(project: Project, symbol: TsSymbol | undefined): boolean {
	const file = symbol?.declarations?.[0]?.resolve(project)?.getSourceFile().fileName

	return Boolean(file && !file.includes('node_modules'))
}

/** The arms of a prop type: `true`, `false`, and each object arm that ui declares. */
function featureArms(project: Project, type: Type) {
	const { checker } = project

	const members = type.isUnionType() ? type.getTypes() : [type]

	const literal = (value: boolean) =>
		members.some((member) => member.isBooleanLiteralType() && member.value === value)

	const objects = members.filter(
		(member) =>
			(member.isObjectType() || member.isIntersectionType()) &&
			checker.getSignaturesOfType(member, SignatureKind.Call).length === 0 &&
			declaredInUi(project, member.getAliasSymbol() ?? member.getSymbol()),
	)

	return { on: literal(true), off: literal(false), objects }
}

/** The name of a named object type, or `undefined` for a type literal. */
function typeName(type: Type): string | undefined {
	const name = type.getAliasSymbol()?.name ?? type.getSymbol()?.name

	return name && !name.startsWith('__') ? name : undefined
}

/**
 * Each break of the option-object row of the table by `property`, as a fix. A
 * feature prop has a `false` arm, as `boolean | XOptions` and `XOptions | false`
 * do. Its options type ends in `Options`, and its arm for off is `boolean`. A
 * key that tunes the feature only while it is on goes into the options, not
 * beside the feature prop.
 */
function optionBreaks(
	project: Project,
	property: TsSymbol,
	byName: ReadonlyMap<string, TsSymbol>,
): string[] {
	if (STATES.has(property.name) || !declaredInUi(project, property)) return []

	const type = valueType(project, property)

	if (!type) return []

	const { on, off, objects } = featureArms(project, type)

	if (!off) return []

	const fixes: string[] = []

	if (!on && objects.length > 0)
		fixes.push('type it `boolean | <Options>`, not `<Options> | false`')

	for (const object of objects) {
		const name = typeName(object)

		if (name && !name.endsWith('Options')) {
			fixes.push(`name the type \`${name}\` with the suffix \`Options\``)
		}
	}

	const stem = property.name.replace(/(?:able|ible)$/, '')

	for (const [name, sibling] of byName) {
		if (!name.startsWith(stem) || !declaredInUi(project, sibling)) continue

		const suffix = name.slice(stem.length).replace(/^e(?=[A-Z])/, '')

		if (SIBLING_SUFFIX.test(suffix)) {
			fixes.push(`move \`${name}\` into the options of \`${property.name}\``)
		}
	}

	return fixes
}

/**
 * Each property of a public props type that breaks a row of the table. The
 * breaks of the option-object row are apart, by `<Type>.<prop>`, because
 * {@link PENDING_OPTIONS} lets some of them stay.
 */
function violations(project: Project) {
	const { checker } = project

	const severity = alertSeverity(project)

	const found = new Set<string>()

	const options = new Map<string, string[]>()

	for (const props of publicProps(project)) {
		const declaration = props.declarations?.[0]?.resolve(project)

		const file = declaration ? srcRelative(declaration.getSourceFile().fileName) : '?'

		const properties = checker.getPropertiesOfType(checker.getDeclaredTypeOfSymbol(props))

		const byName = new Map(properties.map((property) => [property.name, property]))

		for (const property of properties) {
			const at = `${file} → ${props.name}.${property.name}`

			const text = typeText(project, property)

			const alias = ALIASES.get(property.name)

			// A predicate such as `isDisabled(item)` is not the state that the alias names.
			if (alias && !text?.includes('=>')) found.add(`${at}: name it \`${alias}\``)

			if (text && HAND_LEVELS.test(text)) found.add(`${at}: type it \`HeadingLevel\``)

			for (const fix of ownBreaks(project, property, text, byName)) found.add(`${at}: ${fix}`)

			const fixes = optionBreaks(project, property, byName)

			if (fixes.length > 0) {
				options.set(
					`${props.name}.${property.name}`,
					fixes.map((fix) => `${at}: ${fix}`),
				)
			}

			if (property.name !== 'severity') continue

			const node = property.declarations?.[0]?.resolve(project)

			const type =
				node && isPropertySignatureDeclaration(node) && node.type
					? checker.getTypeAtLocation(node.type)
					: undefined

			// The kinds are the kinds of `AlertSeverity`: all of them and more, or some of them.
			const sameKinds =
				type &&
				(checker.isTypeAssignableTo(severity, type) || checker.isTypeAssignableTo(type, severity))

			if (type && !sameKinds) {
				found.add(`${at}: type it \`AlertSeverity\`, a union that adds to it, or a part of it`)
			}
		}
	}

	return { found: [...found].sort(), options }
}

describe('prop vocabulary boundary', () => {
	const server = startTypeScript()

	afterAll(() => server.close())

	// The scan runs at collection, under no budget, and each case asserts on its
	// result (`nodeScan` in `vitest.config.ts`).
	const project = openPublicProject(server)

	const { found, options } = violations(project)

	const unlisted = [...options]
		.filter(([key]) => !PENDING_OPTIONS.has(key))
		.flatMap(([, fixes]) => fixes)
		.sort()

	const fixed = [...PENDING_OPTIONS.keys()].filter((key) => !options.has(key))

	const props = publicProps(project)

	it('a public prop takes the name and the type that the vocabulary gives', () => {
		expect(found, `follow the vocabulary (CONVENTIONS §4.9):\n  ${found.join('\n  ')}`).toEqual([])
	})

	it('a feature prop takes one prop: `boolean | <Owner><Feature>Options`', () => {
		expect(
			unlisted,
			`take one option object (CONVENTIONS §4.9):\n  ${unlisted.join('\n  ')}`,
		).toEqual([])
	})

	it('each row of the pending list still breaks the option-object row', () => {
		expect(fixed, `remove these rows from PENDING_OPTIONS:\n  ${fixed.join('\n  ')}`).toEqual([])
	})

	it('reads the props types of the public surface', () => {
		expect(props.length).toBeGreaterThan(300)
	})
})
