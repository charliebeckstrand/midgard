import { isRtl } from '../../../../hooks/a11y/logical-arrow'
import type { IntlShape } from '../../../../primitives/intl/types'
import type { GridColumn } from '../../types'
import { isDataColumn } from '../grid-column/data'
import { gridMessages } from '../grid-messages'
import type { ResolvedToolSurfaces } from '../grid-tools'
import { DEFAULT_SURFACES, SURFACES_OFF, resolveToolSurfaces } from '../grid-tools'
import {
	BUILTIN_EXPORTERS,
	BUILTIN_EXPORT_LABEL,
	DEFAULT_EXPORTABLE,
	DEFAULT_EXPORT_TYPES,
} from './registry'
import type {
	GridExportAction,
	GridExportContext,
	GridExportEntry,
	GridExportRows,
	GridExportType,
	GridExportTypeOptions,
	GridExportable,
} from './types'

/**
 * The entries `exportable` names:
 *
 * - None when off.
 * - The full built-in set for the `true` shorthand.
 * - The array itself.
 * - A config's `types`, which falls back to the same CSV + Excel set an omitted
 *   prop takes.
 *
 * A surface switch therefore never quietly adds print.
 *
 * @internal
 */
function resolveEntries<T>(exportable: GridExportable<T> | undefined): GridExportEntry<T>[] {
	if (!exportable) return []

	if (exportable === true) return DEFAULT_EXPORT_TYPES

	if (Array.isArray(exportable)) return exportable

	return exportable.types ?? DEFAULT_EXPORTABLE
}

/**
 * The rows that `exportable` supplies in place of the grid's own set: the
 * `rows` of the options form, else `undefined`.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function resolveExportRows<T>(
	exportable: GridExportable<T> | undefined,
): GridExportRows<T> | undefined {
	if (!exportable || exportable === true || Array.isArray(exportable)) return undefined

	return exportable.rows
}

/**
 * The surfaces `exportable` offers its actions on: none when off, the tool
 * {@link DEFAULT_SURFACES} for the boolean and array forms. Only the config form
 * names its own. Reads the union exactly as {@link resolveEntries} does,
 * so a fifth form is taught to both the same way.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function resolveExportSurfaces<T>(
	exportable: GridExportable<T> | undefined,
): ResolvedToolSurfaces {
	if (!exportable) return SURFACES_OFF

	if (exportable === true || Array.isArray(exportable)) return DEFAULT_SURFACES

	return resolveToolSurfaces(exportable)
}

/** Whether `type` names one of the shipped exporters (has a built-in and a default label). @internal */
function isBuiltinType(type: GridExportType): type is keyof typeof BUILTIN_EXPORTERS {
	// Own keys only: `constructor` or `toString` names no exporter.
	return Object.hasOwn(BUILTIN_EXPORTERS, type)
}

/**
 * The exporter of `type`: the `onExport` of its config, else the built-in
 * exporter with the `filename` of its config, else `undefined`.
 *
 * @internal
 */
function getExporter<T>(
	type: GridExportType,
	config: GridExportTypeOptions<T> | undefined,
	rtl: () => boolean,
): ((context: GridExportContext<T>) => void | Promise<void>) | undefined {
	if (config?.onExport) return config.onExport

	if (!isBuiltinType(type)) return undefined

	const builtin = BUILTIN_EXPORTERS[type]

	return (context) => builtin(context, config?.filename, rtl())
}

/**
 * Builds one action for `type`, or `null` when it names neither a built-in type
 * nor an `onExport`. That case logs a dev-only warning, since a right-click
 * menu or toolbar button is the wrong place to surface a config mistake.
 *
 * @internal
 */
function buildAction<T>(
	intl: IntlShape,
	type: GridExportType,
	config: GridExportTypeOptions<T> | undefined,
	getContext: () => GridExportContext<T> | Promise<GridExportContext<T>>,
	rtl: () => boolean,
): GridExportAction | null {
	const exporter = getExporter(type, config, rtl)

	if (!exporter) {
		if (process.env.NODE_ENV !== 'production') {
			console.warn(`Grid: export type "${type}" has no built-in exporter and no onExport.`)
		}

		return null
	}

	const label = isBuiltinType(type)
		? intl.formatMessage(BUILTIN_EXPORT_LABEL[type])
		: intl.formatMessage(gridMessages.exportTo, { type })

	return {
		type,
		label,
		run: () => {
			const context = getContext()

			// A synchronous context (the grid's own rows) runs the exporter inline,
			// preserving the click-time download; a promised one (an
			// {@link GridExportOptions.rows} server round-trip) defers it until
			// the rows land, surfacing a failed fetch as a dev-only warning rather
			// than an unhandled rejection. Only the fetch is caught: a throw from
			// the exporter rejects the chain, as a sync exporter throws. The chain
			// is returned so a caller can track the in-flight export (see
			// {@link GridExportAction.run}).
			if (context instanceof Promise) {
				return context.then(exporter, (error: unknown) => {
					if (process.env.NODE_ENV !== 'production') {
						console.error(`Grid: export type "${type}" failed to resolve its rows.`, error)
					}
				})
			}

			return exporter(context)
		},
	}
}

/**
 * Resolves one entry to its action or actions. A bare string names a single
 * built-in, while an object contributes one action per type key it carries. An
 * entry that overrides several types at once therefore resolves them all,
 * rather than dropping every key but the first.
 *
 * @internal
 */
function resolveEntry<T>(
	intl: IntlShape,
	entry: GridExportEntry<T>,
	getContext: () => GridExportContext<T> | Promise<GridExportContext<T>>,
	rtl: () => boolean,
): GridExportAction[] {
	if (typeof entry === 'string') {
		const action = buildAction(intl, entry, undefined, getContext, rtl)

		return action ? [action] : []
	}

	return (Object.keys(entry) as GridExportType[]).flatMap((type) => {
		const action = buildAction(intl, type, entry[type], getContext, rtl)

		return action ? [action] : []
	})
}

/**
 * Builds the {@link GridExportContext} from a consumer-supplied
 * {@link GridExportRows}: the one reading of the sync-or-async rule. Stays
 * synchronous for an in-memory full list and awaits only a genuine server
 * round-trip. A caller that returns an array outright therefore keeps the sync
 * download path. The grid's own export and the out-of-grid
 * `useGridExportActions` both resolve it here, so the two can't drift.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function exportRowsContext<T>(
	rows: GridExportRows<T>,
	columns: GridColumn<T>[],
): GridExportContext<T> | Promise<GridExportContext<T>> {
	const read = rows()

	return read instanceof Promise
		? read.then((resolved) => ({ columns, rows: resolved }))
		: { columns, rows: read }
}

/**
 * Wraps an action's `run` so an async export flips a pending counter around the
 * promise it returns. A counter rather than a boolean so overlapping exports
 * don't clear each other early.
 *
 * Wrapping the action rather than each call site is what makes the pending state
 * whole. The toolbar dropdown, the header and cell menus, and a `contextMenu`
 * builder that re-places an action all call the same wrapped `run`. None of
 * them can fire an export the grid doesn't know is running.
 *
 * @internal
 */
export function trackPending(
	run: GridExportAction['run'],
	setCount: (next: (count: number) => number) => void,
): GridExportAction['run'] {
	return () => {
		const pending = run()

		// A synchronous export has already downloaded by here: only a genuine
		// round-trip has anything to wait on.
		if (!(pending instanceof Promise)) return pending

		setCount((count) => count + 1)

		return pending.finally(() => setCount((count) => count - 1))
	}
}

/**
 * Normalizes the `exportable` prop into one ready-to-run action per entry, in
 * order. The prop takes four forms:
 *
 * - `false`/`undefined` (off).
 * - `true` (the default `csv` + `excel` + `print` set).
 * - An explicit {@link GridExportEntry} array.
 * - A {@link GridExportOptions} naming its own `types`.
 *
 * Each action's `run` calls the entry's `onExport` override when given, else
 * the built-in exporter for a shipped type. An entry naming neither (an unknown
 * type with no `onExport`) is dropped (see {@link buildAction}). Which surfaces
 * offer these actions is a separate question (see
 * {@link resolveExportSurfaces}).
 *
 * Every exporter reads the data columns alone, as {@link GridExportContext}
 * states. The non-data columns (selection, actions, drag handle, expander)
 * leave the context here. Each caller then passes its columns as it holds them.
 *
 * @typeParam T - Shape of a single row.
 * @param intl - The intl of the reader, in whose language the labels read.
 * @param exportable - The grid's `exportable` prop.
 * @param getContext - Builds the {@link GridExportContext} lazily, so it only
 * runs when an action actually fires.
 * @param rtl - Reads whether the grid lays out right to left, when an action
 * runs. An export with no grid takes the direction of the page.
 * @internal
 */
export function resolveExportActions<T>(
	intl: IntlShape,
	exportable: GridExportable<T> | undefined,
	getContext: () => GridExportContext<T> | Promise<GridExportContext<T>>,
	rtl: () => boolean = () => isRtl(document.documentElement),
): GridExportAction[] {
	const getDataContext = () => {
		const context = getContext()

		return context instanceof Promise ? context.then(withDataColumns) : withDataColumns(context)
	}

	const actions = resolveEntries(exportable).flatMap((entry) =>
		resolveEntry(intl, entry, getDataContext, rtl),
	)

	return oneForEachType(actions)
}

/**
 * One action for each type, since a menu keys its items by type. A type that
 * two entries name keeps the place of its first entry and the action of its
 * last, so a later override applies.
 *
 * @internal
 */
function oneForEachType(actions: GridExportAction[]): GridExportAction[] {
	const byType = new Map<GridExportType, GridExportAction>()

	for (const action of actions) byType.set(action.type, action)

	return byType.size === actions.length ? actions : [...byType.values()]
}

/** The context with its non-data columns dropped. @internal */
function withDataColumns<T>(context: GridExportContext<T>): GridExportContext<T> {
	return { ...context, columns: context.columns.filter(isDataColumn) }
}
