import { join } from 'node:path'
import {
	isArrowFunction,
	isBinaryExpression,
	isBlock,
	isCallExpression,
	isConditionalExpression,
	isFunctionDeclaration,
	isFunctionExpression,
	isIdentifier,
	isIntersectionTypeNode,
	isJsxElement,
	isJsxFragment,
	isJsxOpeningElement,
	isJsxSelfClosingElement,
	isJsxText,
	isParenthesizedExpression,
	isParenthesizedTypeNode,
	isPropertyAccessExpression,
	isPropertySignatureDeclaration,
	isReturnStatement,
	isStringLiteral,
	isTypeAliasDeclaration,
	isTypeLiteralNode,
	isTypeReferenceNode,
	isVariableDeclaration,
	type JsxTagNameExpression,
	type Node,
	SyntaxKind,
	type TypeNode,
	type TypeReferenceNode,
} from 'typescript/unstable/ast'
import { type Project, SymbolFlags } from 'typescript/unstable/sync'
import { afterAll, describe, expect, it } from 'vitest'
import {
	barrelExports,
	openPublicProject,
	publicBarrels,
	resolvedSymbol,
} from '../helpers/public-barrels'
import { isFunctionLike } from '../helpers/ts-ast'
import { startTypeScript } from '../helpers/ts-server'
import { isSourceFile, srcDir, srcRelative, walkSource } from '../helpers/walk-source'

// `ComponentProps<'tag'>` is the only native-prop base (CONVENTIONS §4.3). It
// carries `ref`, so the older bases (which drop it) are gone: a props type
// built on one of them silently rejects a ref the component would forward.
// `SlotProps` was an exact alias of `ComponentProps` and is gone with them.

// Shipped-source directories. Tests, benchmarks, and the docs app are
// excluded.
const SCAN_DIRS = [
	'components',
	'core',
	'hooks',
	'layouts',
	'modules',
	'primitives',
	'providers',
	'recipes',
	'structure',
	'types',
	'utilities',
]

const BANNED = /\b(ComponentPropsWithoutRef|ComponentPropsWithRef|SlotProps)\s*</g

const ELEMENT_ATTRS = /\b[A-Za-z]*HTMLAttributes\s*</g

// A component that renders more than one element type cannot name a single
// `ComponentProps<'tag'>`: the arms are not mutually assignable. These keep the
// element-agnostic base, and with it no `ref`.
const ELEMENT_ATTRS_ALLOWED = new Map([
	['components/fieldset/message.tsx', 'renders a `<p>` or a `<div>`'],
	['components/stepper/stepper.tsx', 'renders a `<div>` or an `<ol>`'],
	['modules/chat/chat-list-item.tsx', 'renders an `<li>` or a `<div>`'],
	['modules/query/query-chips.tsx', 'renders a `<fieldset>` or a `<div>`'],
	['modules/kanban/kanban-card-handle.tsx', 'renders a `<span>` or a `<button>`'],
	['modules/kanban/kanban-column-body.tsx', 'renders a `<ul>` or a `<div>`'],
	[
		'components/file-upload/file-upload-drop.tsx',
		'types the rest of the split props with the base of the zone, which renders a `<div>` or a `<button>`',
	],
])

/**
 * The matches of `pattern` in the shipped source, outside the `allowed` files. `used` holds
 * each allowed file that still matches, so a test can report an entry that no longer applies.
 */
function scan(
	pattern: RegExp,
	allowed?: Map<string, string>,
): { violations: string[]; used: Set<string> } {
	const violations: string[] = []

	const used = new Set<string>()

	for (const dir of SCAN_DIRS) {
		walkSource(join(srcDir, dir), (file, content) => {
			if (!isSourceFile(file)) return

			const rel = srcRelative(file)

			const matches = [...content.matchAll(pattern)]

			if (allowed?.has(rel)) {
				if (matches.length > 0) used.add(rel)

				return
			}

			for (const match of matches) {
				violations.push(`${rel} → ${match[1] ?? match[0]}`)
			}
		})
	}

	return { violations, used }
}

describe('props base boundary', () => {
	it('no props type is built on a ref-dropping base', () => {
		const { violations } = scan(BANNED)

		expect(
			violations,
			`use \`ComponentProps<'tag'>\`, which carries \`ref\` (CONVENTIONS §4.3):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('no props type is built on element attributes', () => {
		const { violations } = scan(ELEMENT_ATTRS, ELEMENT_ATTRS_ALLOWED)

		expect(
			violations,
			`use \`ComponentProps<'tag'>\`, or allowlist the multi-element case:\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('every allowlist entry still names a file on an element-attributes base', () => {
		const { used } = scan(ELEMENT_ATTRS, ELEMENT_ATTRS_ALLOWED)

		const stale = [...ELEMENT_ATTRS_ALLOWED.keys()].filter((rel) => !used.has(rel))

		expect(stale, `entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})
})

/**
 * The barreled props types whose component renders an element but takes no
 * native base, for a reason that holds. Each row gives the reason.
 */
const NO_BASE_EXEMPT = new Map<string, string>([
	[
		'components/color/color-picker.tsx → ColorPickerProps',
		'its root is a `display: contents` wrapper with no box, and `className`, the name, and the `ref` go to its trigger',
	],
	[
		'components/date-picker/date-picker.tsx → DatePickerProps',
		'its root is a `display: contents` wrapper with no box, and `className`, the name, and the `ref` go to its trigger',
	],
	[
		'components/listbox/listbox.tsx → ListboxProps',
		'its root is a `display: contents` wrapper with no box, and `className`, the name, and the `ref` go to its trigger',
	],
	[
		'components/menu/menu-content.tsx → MenuContentProps',
		'the `menu` element is in a popover panel, a sheet, or a static panel, so no one element is its root',
	],
	[
		'components/tooltip/tooltip-content.tsx → TooltipContentProps',
		'its props go to two elements, `surfaceClassName` to the positioned wrapper and `className` to the panel, and the tooltip state writes the `id` and the `role` that the trigger names',
	],
	[
		'components/toast/toast.tsx → ToastProps',
		'its viewport renders in a portal only after hydration, so the props of the root would have no element on the server',
	],
	[
		'components/control/control.tsx → ControlProps',
		'it is a context wrapper: its `id` and its state are for the nested control, not for the wrapper',
	],
	[
		'components/menu/menu-sub.tsx → MenuSubProps',
		'each arm renders a fragment of the row and the panel, so no one element is its root',
	],
	[
		'components/select/select.tsx → SelectProps',
		'its root is a `display: contents` wrapper with no box, and `className`, the name, and the `ref` go to its trigger',
	],
	[
		'modules/chart/choropleth-chart/choropleth-chart.tsx → ChoroplethChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chat/chat-prompt.tsx → ChatPromptProps',
		'its root is a `Control`, and its `ref` and its name already go to the textarea',
	],
	[
		'modules/wysiwyg/wysiwyg.tsx → WysiwygProps',
		'the editor owns its editable element, so the field takes only the props that the editor writes, and its `ref` gets a handle',
	],
	[
		'modules/map/map-geofence.tsx → MapGeofenceProps',
		'it renders a fragment of SVG marks, with a selection halo that comes and goes, so no one element is its root',
	],
	[
		'modules/map/map-marker.tsx → MapMarkerProps',
		'it renders a fragment of SVG marks, with a selection halo that comes and goes, so no one element is its root',
	],
	[
		'modules/map/map-point.tsx → MapPointProps',
		'it renders a fragment of SVG marks, with a selection halo that comes and goes, so no one element is its root',
	],
	[
		'modules/map/map-points.tsx → MapPointsProps',
		'it renders a fragment of SVG marks, with a selection halo that comes and goes, so no one element is its root',
	],
	[
		'modules/map/map-route.tsx → MapRouteProps',
		'it renders a fragment of SVG marks, with a selection halo that comes and goes, so no one element is its root',
	],
	[
		'modules/chart/area-chart/area-chart.tsx → AreaChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/bar-chart/bar-chart.tsx → BarChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/bubble-chart/bubble-chart.tsx → BubbleChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/combo-chart/combo-chart.tsx → ComboChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/donut-chart/donut-chart.tsx → DonutChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/line-chart/line-chart.tsx → LineChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/pie-chart/pie-chart.tsx → PieChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/scatter-chart/scatter-chart.tsx → ScatterChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'modules/chart/seat-chart/seat-chart.tsx → SeatChartProps',
		'the fullscreen view renders the chart a second time, so an `id` or a `ref` would reach two elements',
	],
	[
		'primitives/polymorphic/polymorphic-static.tsx → PolymorphicStaticProps',
		'its props are `ComponentProps` of a generic element, which the checker cannot resolve',
	],
	[
		'primitives/portal/portal.tsx → PortalProps',
		'its `display: contents` host carries only the density and direction scope of the portal',
	],
	[
		'primitives/touch-target/touch-target.tsx → TouchTargetProps',
		'it has no root: it puts a hidden hit area before its children, inside the host',
	],
	[
		'primitives/polymorphic/polymorphic.tsx → PolymorphicProps',
		'its props are `ComponentProps` of a generic element, which the checker cannot resolve',
	],
	[
		'providers/glass/glass.tsx → GlassProviderProps',
		'a provider writes a `display: contents` span only to carry its state to the DOM (CONVENTIONS §3.8)',
	],
	[
		'providers/locale/locale.tsx → LocaleProviderProps',
		'a provider writes a `display: contents` span only to carry its state to the DOM (CONVENTIONS §3.8)',
	],
	[
		'providers/density/density.tsx → DensityProviderProps',
		'a provider writes a `display: contents` span only to carry its state to the DOM (CONVENTIONS §3.8)',
	],
	[
		'structure/box/box.tsx → BoxProps',
		'its props are `ComponentProps` of a generic element, which the checker cannot resolve',
	],
])

/**
 * The function of a component: its declaration, the function of a `const`, or
 * the function argument of a wrapper call such as `memo(…)`. A `const` or a
 * property access that names another component gives the function of that
 * component. A name that has no such declaration, such as a binding of a
 * destructure, gives the function of its type. A `createSlot('tag', …)` call
 * has no function in the source, so it gives the call.
 */
function componentFunction(project: Project, node: Node | undefined, depth = 0): Node | undefined {
	if (!node || depth > 8) return undefined

	if (isFunctionDeclaration(node) || isFunctionExpression(node) || isArrowFunction(node)) {
		return node
	}

	if (isVariableDeclaration(node)) return componentFunction(project, node.initializer, depth + 1)

	if (isCallExpression(node)) {
		if (isSlotCall(node)) return node

		for (const argument of node.arguments) {
			const found = componentFunction(project, argument, depth + 1)

			if (found) return found
		}

		return undefined
	}

	if (isIdentifier(node) || isPropertyAccessExpression(node)) {
		const { checker } = project

		const symbol = checker.getSymbolAtLocation(isIdentifier(node) ? node : node.name)

		const declaration = symbol && resolvedSymbol(checker, symbol).valueDeclaration?.resolve(project)

		const found =
			declaration && declaration !== node
				? componentFunction(project, declaration, depth + 1)
				: undefined

		if (found) return found

		const typed = checker.getTypeAtLocation(node)?.getSymbol()?.valueDeclaration?.resolve(project)

		return typed && isFunctionLike(typed) ? typed : undefined
	}

	return undefined
}

/** Whether `tag` is a component that React declares, such as `Fragment` or `Activity`. */
function isReactTag(project: Project, tag: JsxTagNameExpression): boolean {
	const { checker } = project

	const symbol = checker.getSymbolAtLocation(isPropertyAccessExpression(tag) ? tag.name : tag)

	return Boolean(
		symbol &&
			resolvedSymbol(checker, symbol).declarations?.some((node) =>
				node.resolve(project)?.getSourceFile().fileName.includes('/@types/react/'),
			),
	)
}

/** Whether `node` is a `createSlot('tag', …)` call, which renders that tag. */
function isSlotCall(node: Node): boolean {
	return (
		isCallExpression(node) &&
		isIdentifier(node.expression) &&
		node.expression.text === 'createSlot' &&
		node.arguments[0] !== undefined &&
		isStringLiteral(node.arguments[0])
	)
}

/** Whether `tag` is an element: a lowercase tag, or a Motion element such as `m.div`. */
function isElementTag(tag: JsxTagNameExpression): boolean {
	if (isIdentifier(tag)) return /^[a-z]/.test(tag.text)

	return (
		isPropertyAccessExpression(tag) && isIdentifier(tag.expression) && tag.expression.text === 'm'
	)
}

/** Whether `tag` is a context provider: a context, or its `Provider`. */
function isProviderTag(project: Project, tag: JsxTagNameExpression): boolean {
	const { checker } = project

	const context =
		isPropertyAccessExpression(tag) && tag.name.text === 'Provider' ? tag.expression : tag

	const type = checker.getTypeAtLocation(context)

	return Boolean(
		type &&
			checker.getPropertyOfType(type, 'Provider') &&
			checker.getPropertyOfType(type, 'Consumer'),
	)
}

/** The JSX expressions that `fn` returns. A nested function is not entered. */
function returnedExpressions(fn: Node): Node[] {
	if (isArrowFunction(fn) && !isBlock(fn.body)) return [fn.body]

	const found: Node[] = []

	const visit = (node: Node) => {
		if (isReturnStatement(node)) {
			if (node.expression) found.push(node.expression)

			return
		}

		if (isFunctionLike(node)) return

		node.forEachChild(visit)
	}

	fn.forEachChild(visit)

	return found
}

/**
 * The tags at the root of `node`: through parentheses, both arms of `?:`, and
 * the right side of `&&`. A context provider, or a component that React
 * declares (a fragment, an `Activity`), with exactly one child, gives the tags
 * of that child.
 */
function rootTags(project: Project, node: Node): JsxTagNameExpression[] {
	if (isParenthesizedExpression(node)) return rootTags(project, node.expression)

	if (isConditionalExpression(node)) {
		return [...rootTags(project, node.whenTrue), ...rootTags(project, node.whenFalse)]
	}

	if (isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken) {
		return rootTags(project, node.right)
	}

	if (isJsxSelfClosingElement(node)) return [node.tagName]

	// The one child, other than white space, of a fragment or a provider.
	const onlyChild = (children: readonly Node[]) => {
		const [only, ...rest] = children.filter(
			(child) => !(isJsxText(child) && child.containsOnlyTriviaWhiteSpaces),
		)

		return only && rest.length === 0 ? rootTags(project, only) : []
	}

	if (isJsxFragment(node)) return onlyChild(node.children)

	if (isJsxElement(node)) {
		const tag = node.openingElement.tagName

		const passes = isReactTag(project, tag) || isProviderTag(project, tag)

		return passes ? onlyChild(node.children) : [tag]
	}

	return []
}

/**
 * Whether `fn` writes an element: a lowercase JSX tag or a Motion element
 * anywhere in its body, or a root component that writes an element. A
 * `createSlot` call writes its tag. The gate fails closed: a root component
 * whose function it cannot read counts as an element. An example is the `Tag`
 * of `const Tag = as ?? 'div'`, or a library component that a declaration file
 * types as a `const`.
 */
function rendersElement(project: Project, fn: Node, visited = new Set<Node>()): boolean {
	if (isSlotCall(fn)) return true

	if (visited.has(fn) || visited.size > 8) return false

	visited.add(fn)

	let found = false

	const visit = (node: Node) => {
		if (found) return

		if (
			(isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) &&
			isElementTag(node.tagName)
		) {
			found = true
		}

		node.forEachChild(visit)
	}

	visit(fn)

	if (found) return true

	return returnedExpressions(fn).some((expression) =>
		rootTags(project, expression).some((tag) => {
			const target = componentFunction(project, tag)

			return target === undefined || rendersElement(project, target, visited)
		}),
	)
}

/**
 * Each barreled props type whose component writes an element and that has no
 * key from the DOM types of React, as `<file> → <Name>Props`. A skeleton is out: it mirrors the explicit
 * props of its real component (CONVENTIONS §3.7).
 */
function propsWithNoBase(project: Project): string[] {
	const { checker } = project

	const found = new Set<string>()

	for (const barrel of publicBarrels()) {
		const exported = barrelExports(project, barrel)

		const byName = new Map(exported.map((symbol) => [symbol.name, symbol]))

		for (const symbol of exported) {
			if (!symbol.name.endsWith('Props') || symbol.name.endsWith('SkeletonProps')) continue

			const component = byName.get(symbol.name.slice(0, -'Props'.length))

			if (!component) continue

			const fn = componentFunction(
				project,
				resolvedSymbol(checker, component).valueDeclaration?.resolve(project),
			)

			if (!fn || !rendersElement(project, fn)) continue

			const props = resolvedSymbol(checker, symbol)

			// A native base gives keys that the DOM types of React declare. A unit can
			// declare a key of the same name, such as the `id` that names the layout
			// entry of a dashboard tile, so the name of a key does not show a base.
			const native = checker
				.getPropertiesOfType(checker.getDeclaredTypeOfSymbol(props))
				.some((key) =>
					key.declarations?.some((node) =>
						node.resolve(project)?.getSourceFile().fileName.includes('/@types/react/'),
					),
				)

			if (native) continue

			const declaration = props.declarations?.[0]?.resolve(project)

			const file = declaration ? srcRelative(declaration.getSourceFile().fileName) : '?'

			found.add(`${file} → ${props.name}`)
		}
	}

	return [...found].sort()
}

/** The operands of an intersection, through parentheses: `A & (B & C)` gives `A`, `B`, `C`. */
function operands(node: TypeNode): TypeNode[] {
	if (isParenthesizedTypeNode(node)) return operands(node.type)

	if (isIntersectionTypeNode(node)) return node.types.flatMap(operands)

	return [node]
}

/** The `ComponentProps<'tag'>` of an operand, through any `Omit<…>` around it. */
function nativeBase(node: TypeNode): TypeReferenceNode | undefined {
	if (!isTypeReferenceNode(node)) return undefined

	const name = node.typeName.getText()

	if (name === 'ComponentProps') return node

	const [inner] = node.typeArguments ?? []

	return name === 'Omit' && inner ? nativeBase(inner) : undefined
}

/**
 * Each key that a props type declares again with the type and the optionality
 * that its native base gives, and with no doccomment, as
 * `<file> → <Type>.<key>`.
 */
function redeclaredKeys(project: Project): string[] {
	const { program, checker } = project

	const found: string[] = []

	const shipped = program
		.getSourceFileNames()
		.filter((file) => file.startsWith(`${srcDir}/`) && !/\/(?:__tests__|docs)\//.test(file))

	for (const file of shipped) {
		const source = program.getSourceFile(file)

		if (!source) continue

		const visit = (node: Node) => {
			if (isTypeAliasDeclaration(node)) {
				const parts = operands(node.type)

				const base = parts.map(nativeBase).find(Boolean)

				const baseType = base && checker.getTypeFromTypeNode(base)

				if (baseType) {
					for (const part of parts) {
						if (!isTypeLiteralNode(part)) continue

						for (const member of part.members) {
							if (!isPropertySignatureDeclaration(member) || member.jsDoc?.length) continue

							const declared = checker.getSymbolAtLocation(member.name)

							const key = declared?.name

							const inherited = key ? checker.getPropertyOfType(baseType, key) : undefined

							if (!declared || !inherited) continue

							const declaredType = checker.getTypeOfSymbol(declared)

							const inheritedType = checker.getTypeOfSymbol(inherited)

							const sameOptional =
								Boolean(declared.flags & SymbolFlags.Optional) ===
								Boolean(inherited.flags & SymbolFlags.Optional)

							if (
								sameOptional &&
								declaredType &&
								inheritedType &&
								checker.isTypeAssignableTo(declaredType, inheritedType) &&
								checker.isTypeAssignableTo(inheritedType, declaredType)
							) {
								found.push(`${srcRelative(file)} → ${node.name.text}.${key}`)
							}
						}
					}
				}
			}

			node.forEachChild(visit)
		}

		visit(source)
	}

	return found.sort()
}

describe('props base boundary: the checker', () => {
	const server = startTypeScript()

	afterAll(() => server.close())

	// The scan runs at collection, under no budget, and each case asserts on its
	// result (`nodeScan` in `vitest.config.ts`).
	const project = openPublicProject(server)

	const noBase = propsWithNoBase(project)

	const redeclared = redeclaredKeys(project)

	it('a barreled props type whose component renders an element takes its native base', () => {
		const violations = noBase.filter((row) => !NO_BASE_EXEMPT.has(row))

		expect(
			violations,
			`take \`ComponentProps<'tag'>\` of the element that the component renders (CONVENTIONS §4.3):\n  ${violations.join('\n  ')}`,
		).toEqual([])

		const stale = [...NO_BASE_EXEMPT.keys()].filter((row) => !noBase.includes(row))

		expect(stale, `rows that no longer apply; remove them:\n  ${stale.join('\n  ')}`).toEqual([])
	})

	it('a props type does not declare again a key that its native base gives', () => {
		expect(
			redeclared,
			`remove the key, and its \`Omit\` (CONVENTIONS §4.3):\n  ${redeclared.join('\n  ')}`,
		).toEqual([])
	})
})
