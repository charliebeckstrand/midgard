import { describe, expectTypeOf, it } from 'vitest'
import type { SidebarItemProps, SidebarProps } from '../../components/sidebar'

describe('Sidebar and SidebarItem selection value types', () => {
	it('types Sidebar defaultValue and SidebarItem value as a plain string', () => {
		expectTypeOf<SidebarProps['defaultValue']>().toEqualTypeOf<string | undefined>()

		expectTypeOf<SidebarProps['value']>().toEqualTypeOf<string | null | undefined>()

		expectTypeOf<SidebarItemProps['value']>().toEqualTypeOf<string | undefined>()
	})
})
