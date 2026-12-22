import { describe, expectTypeOf, it } from 'vitest'
import type { ComboboxOptionsProps } from '../../components/combobox'
import type { CommandPaletteItemsProps } from '../../components/command-palette'
import type { ListboxOptionsProps } from '../../components/listbox'

describe('isSelected of the option lists', () => {
	it('is an optional prop of the lists that hold a selection', () => {
		type IsSelected = ((item: string) => boolean) | undefined

		expectTypeOf<ComboboxOptionsProps<string>['isSelected']>().toEqualTypeOf<IsSelected>()

		expectTypeOf<ListboxOptionsProps<string>['isSelected']>().toEqualTypeOf<IsSelected>()
	})

	it('is not a prop of CommandPaletteItems, which holds no selection', () => {
		expectTypeOf<Extract<keyof CommandPaletteItemsProps<string>, 'isSelected'>>().toBeNever()
	})
})
