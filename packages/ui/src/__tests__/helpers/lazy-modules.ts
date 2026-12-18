import { confirmModule } from '../../components/confirm/confirm-loader'
import { loadListDnd } from '../../components/list/use-list-dnd'
import { toastModule } from '../../components/toast/toast-loader'
import { tooltipBody } from '../../components/tooltip/tooltip-body-loader'
import { loadQueryBuilderDnd } from '../../modules/query/query-builder/use-query-builder-dnd'

/**
 * Loads the lazy modules that a jsdom test file loads before its cases.
 *
 * @remarks
 * Each of these modules loads after its owner mounts, and the owner then
 * renders again. The order of the cases then decides which case is the first
 * to load the module. The load before each file gives each case the state of a
 * page that already loaded the modules:
 *
 * - `TooltipContent` loads its panel on the first hover or focus. A case that
 *   reads an open panel at once does not depend on the order. The browser
 *   setups load the panel in the same way.
 * - A reorderable `List` loads its dnd-kit parts, and its rows mount again
 *   when they arrive. A case that drags or lifts a row at once does not depend
 *   on the order.
 * - A `QueryBuilder` that reorders loads its pointer drag, and its tree mounts
 *   again when the drag arrives.
 * - A `UIProvider` mounts a `ToastHost` and a `ConfirmHost`, and each viewport
 *   frame of a docs example mounts a `ToastHost`. Each host loads its module 1 s
 *   after the mount, and then renders again. A case that lives longer than 1 s,
 *   such as a docs page smoke case, thus starts the load, and the load can end
 *   between two `act` calls of the case. The host then renders outside `act`,
 *   and React logs a warning.
 *
 * The `unit` and `docs` projects run `setup/lazy-modules.ts` as a setup file,
 * and each `integration` file that reaches a loader imports it.
 */
export function loadLazyModules(): Promise<unknown> {
	return Promise.all([
		tooltipBody.load(),
		toastModule.load(),
		confirmModule.load(),
		loadListDnd(),
		loadQueryBuilderDnd(),
	])
}
