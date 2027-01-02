import type { ComponentType, ReactElement, ReactNode } from 'react'
import {
	Dialog,
	DialogBody,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
	DialogTrigger,
} from 'ui/dialog'
import {
	Drawer,
	DrawerBody,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
	DrawerTrigger,
} from 'ui/drawer'

type Part = ComponentType<{ children: ReactNode }>

/** The parts of the panel that holds the filters. */
export type FilterPanel = {
	Root: ComponentType<{
		open: boolean
		onOpenChange: (open: boolean) => void
		children: ReactNode
	}>
	Trigger: ComponentType<{ children: ReactElement }>
	Panel: ComponentType<{ width?: 'sm'; height: 'fit'; children: ReactNode }>
	Header: ComponentType<{ closable: boolean; children: ReactNode }>
	Title: Part
	Body: Part
	Footer: Part
	/** The width of the panel. A sheet has the width of the screen. */
	width?: 'sm'
}

/** The sheet at the foot of a phone. */
export const SHEET: FilterPanel = {
	Root: Drawer,
	Trigger: DrawerTrigger,
	Panel: DrawerPanel,
	Header: DrawerHeader,
	Title: DrawerTitle,
	Body: DrawerBody,
	Footer: DrawerFooter,
}

/** The small panel in the middle of a wider screen, where a sheet would be as wide as the window. */
export const CENTERED: FilterPanel = {
	Root: Dialog,
	Trigger: DialogTrigger,
	Panel: DialogPanel,
	Header: DialogHeader,
	Title: DialogTitle,
	Body: DialogBody,
	Footer: DialogFooter,
	width: 'sm',
}
