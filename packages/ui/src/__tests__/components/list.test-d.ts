import { describe, expectTypeOf, it } from 'vitest'
import type { ListProps, ListReorderDetail } from '../../components/list'

type Item = { id: string; label: string }

describe('List', () => {
	it('keeps the two reorder arms of ListProps (compile-time)', () => {
		// The arms share one declaration of `getKey` and the reorder callbacks, so the API
		// prints each type one time. A list with `onReorder` needs `getKey` and can
		// drop the auto handle.
		type Arms<P> = P extends unknown ? Pick<P, keyof ReorderArm & keyof P> : never

		type ReorderArm = {
			handle?: boolean
			getKey?: (item: Item) => string
			onReorder?: (next: Item[], detail: ListReorderDetail) => void
			onReorderStart?: (key: string) => void
			onReorderEnd?: (key: string) => void
		}

		type Expected =
			| {
					handle?: boolean
					getKey: (item: Item) => string
					onReorder?: (next: Item[], detail: ListReorderDetail) => void
					onReorderStart?: (key: string) => void
					onReorderEnd?: (key: string) => void
			  }
			| {
					handle?: undefined
					getKey?: (item: Item) => string
					onReorder?: undefined
					onReorderStart?: undefined
					onReorderEnd?: undefined
			  }

		expectTypeOf<Arms<ListProps<Item>>>().toEqualTypeOf<Expected>()
	})

	it('accepts a readonly items array (compile-time)', () => {
		// The list does not change `items`. So a caller with a readonly array
		// passes it as it is and does not copy it on each render.
		const items: readonly Item[] = []

		const props: ListProps<Item> = {
			items,
			getKey: (item) => item.id,
			onReorder: () => {},
			children: () => null,
		}

		expectTypeOf(props.items).toEqualTypeOf<readonly Item[]>()
	})

	it('requires getKey for reorderable configurations (compile-time)', () => {
		// The index-key fallback gives positional keys, and a reorder changes them.
		// Each item then mounts again during a drag. Thus `onReorder` without
		// `getKey` must not typecheck.
		// @ts-expect-error: onReorder requires getKey
		const props: ListProps<Item> = {
			items: [],
			handle: false,
			onReorder: () => {},
			children: () => null,
		}

		expectTypeOf(props).toExtend<ListProps<Item>>()
	})
})
