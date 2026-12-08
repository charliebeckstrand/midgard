'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from '../../components/dialog'
import { Field, Label } from '../../components/fieldset'
import { Segment, SegmentControl, SegmentItem } from '../../components/segment'
import type { TabContentsProps } from '../../components/tabs'
import { TabContent, TabContents } from '../../components/tabs'
import { useIntl } from '../../primitives/intl/context'
import type { MessageDescriptor } from '../../primitives/intl/types'
import { Stack } from '../../structure/stack'
import { densityLevels } from '../density/context'
import { UIProvider } from '../ui'
import { appearanceMessages } from './appearance-messages'
import type { AppearanceSettingsTab } from './appearance-settings'
import { ChoiceListbox } from './choice-listbox'
import { useAppearance, useFocusScope, useMarkMotionLimit } from './context'
import { FocusSwatch } from './focus-swatch'
import { holdMarkMotion, markMotionModes, motionModes, surfaceModes, themeModes } from './modes'

/** Props for {@link AppearanceSettingsDialog}. @internal */
type AppearanceSettingsDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** More fields for the dialog, below the pickers. */
	children?: ReactNode
	/** Tabs of fields after the tab of the pickers. */
	tabs?: readonly AppearanceSettingsTab[]
	/** The switch of the tabs, as the `animate` of `TabContents`. */
	animate?: TabContentsProps['animate']
}

/**
 * The dialog of `AppearanceSettings`, with the appearance, surfaces, density,
 * motion, and Focus pickers. `AppearanceSettings` loads this module on the
 * first press of its button.
 *
 * The listbox panels portal into a node inside the dialog (through the
 * `portalContainer` of `UIProvider`), not into `document.body`. A modal
 * `Dialog` runs the `markOthers` of floating-ui, which sets `aria-hidden` on
 * every sibling of the body. A panel that portals to the body thus goes out of
 * the accessibility tree.
 *
 * The mount node is in `DialogBody`, a plain block with no flex `gap`, and the
 * fields render only after the node exists. `FloatingPortal` captures its
 * target on the first mount.
 *
 * A `Segment` switches the tab of the pickers ("UI"), the tab of the Mark
 * motion picker ("Mark"), and each tab of `tabs`. The dialog opens on the "UI"
 * tab, because only the active panel mounts. When the Mark motion limit of the
 * app leaves one choice, the dialog has no "Mark" tab. With one tab, the
 * dialog shows its fields with no `Segment`.
 *
 * The tabs have different heights, so the panel is `fit`: it travels to the
 * height of each tab, and it grows up to the top edge of the screen before its
 * body scrolls. An `auto` panel on the bottom edge stops at 85% of the screen.
 *
 * @internal
 */
export function AppearanceSettingsDialog({
	open,
	onOpenChange,
	children,
	tabs,
	animate,
}: AppearanceSettingsDialogProps) {
	const {
		theme,
		density,
		motion,
		surfaces,
		markMotion,
		focus,
		setTheme,
		setDensity,
		setMotion,
		setSurfaces,
		setMarkMotion,
		setFocus,
	} = useAppearance()

	// The app can limit the Mark motion, so the picker offers only the choices
	// that have an effect, and shows the mode that the marks use. A limit that
	// leaves one choice leaves nothing to pick, so the dialog has no "Mark" tab.
	const markLimit = useMarkMotionLimit()

	const markMotionChoices = markMotionModes.filter(
		({ value }) => holdMarkMotion(value, markLimit) === value,
	)

	const intl = useIntl()

	// The options of a picker, with the label of each choice in the language of the reader.
	const choices = <T extends string>(options: { message: MessageDescriptor; value: T }[]) =>
		options.map(({ message, value }) => ({ value, label: intl.formatMessage(message) }))

	// The Focus options of the app, each with its swatch. A built-in look has a
	// translated name, and a preset of the app has the name that the app gives.
	const focusOptions = useFocusScope().options.map((option) => ({
		value: option.value,
		label: option.message ? intl.formatMessage(option.message) : (option.name ?? option.value),
		swatch: <FocusSwatch look={option.look} />,
	}))

	const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null)

	// The pickers, and the fields of `children` below them: the content of the
	// dialog, or of its "UI" tab.
	const fields = (
		<Stack gap="lg">
			<Field>
				<Label>{intl.formatMessage(appearanceMessages.appearance)}</Label>
				<ChoiceListbox options={choices(themeModes)} value={theme} onValueChange={setTheme} />
			</Field>
			<Field>
				<Label>{intl.formatMessage(appearanceMessages.surfaces)}</Label>
				<ChoiceListbox
					options={choices(surfaceModes)}
					value={surfaces}
					onValueChange={setSurfaces}
				/>
			</Field>
			<Field>
				<Label>{intl.formatMessage(appearanceMessages.density)}</Label>
				<ChoiceListbox
					options={choices(densityLevels)}
					value={density}
					onValueChange={setDensity}
				/>
			</Field>
			<Field>
				<Label>{intl.formatMessage(appearanceMessages.motion)}</Label>
				<ChoiceListbox options={choices(motionModes)} value={motion} onValueChange={setMotion} />
			</Field>
			<Field>
				<Label>{intl.formatMessage(appearanceMessages.focus)}</Label>
				<ChoiceListbox options={focusOptions} value={focus} onValueChange={setFocus} />
			</Field>
			{children}
		</Stack>
	)

	// The tabs of the dialog: the pickers ("UI"), the Mark motion picker
	// ("Mark") when it has a choice, and each tab of the app.
	const panels = [
		{ value: 'ui', label: intl.formatMessage(appearanceMessages.interface), content: fields },
		...(markMotionChoices.length > 1
			? [
					{
						value: 'mark',
						label: intl.formatMessage(appearanceMessages.mark),
						content: (
							<Field>
								<Label>{intl.formatMessage(appearanceMessages.markMotion)}</Label>
								<ChoiceListbox
									options={choices(markMotionChoices)}
									value={holdMarkMotion(markMotion, markLimit)}
									onValueChange={setMarkMotion}
								/>
							</Field>
						),
					},
				]
			: []),
		...(tabs ?? []).map((tab, index) => ({
			value: `tab-${index}`,
			label: tab.label,
			content: <Stack gap="lg">{tab.children}</Stack>,
		})),
	]

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width="sm" height="fit">
				<DialogHeader>
					<DialogTitle>{intl.formatMessage(appearanceMessages.settings)}</DialogTitle>
				</DialogHeader>
				<DialogBody>
					{portalRoot && (
						<UIProvider portalContainer={portalRoot}>
							{panels.length === 1 ? (
								fields
							) : (
								<Segment activation="manual" defaultValue="ui">
									<Stack gap="lg">
										<SegmentControl aria-label={intl.formatMessage(appearanceMessages.settings)}>
											{panels.map((panel) => (
												<SegmentItem key={panel.value} value={panel.value}>
													{panel.label}
												</SegmentItem>
											))}
										</SegmentControl>
										<TabContents animate={animate}>
											{panels.map((panel) => (
												<TabContent key={panel.value} value={panel.value}>
													{panel.content}
												</TabContent>
											))}
										</TabContents>
									</Stack>
								</Segment>
							)}
						</UIProvider>
					)}
					{/* The portal target of the listbox panels. See the note above. */}
					<div ref={setPortalRoot} className="contents" />
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
