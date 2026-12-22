import type { ComponentProps } from 'react'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { Avatar } from '../../components/avatar'
import { Badge } from '../../components/badge'
import { Button } from '../../components/button'
import { HoldButton } from '../../components/hold-button'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import { Kbd } from '../../components/kbd'
import { Link } from '../../components/link'
import {
	Pagination,
	PaginationList,
	PaginationNext,
	PaginationPage,
} from '../../components/pagination'
import { Swatch } from '../../components/swatch'
import { Tab, TabList, Tabs } from '../../components/tabs'
import { TimeAgo } from '../../components/time-ago'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { resolveTooltip } from '../../components/tooltip/tooltip-prop'
import { renderUI, screen, setupUser, waitFor } from '../helpers'
import { attach } from '../helpers/attach'

describe('resolveTooltip', () => {
	it('gives no tooltip for a value with no content', () => {
		for (const value of [undefined, null, false, '', []]) {
			expect(resolveTooltip(value)).toBeNull()
		}

		expect(resolveTooltip({ content: '' })).toBeNull()
	})

	it('keeps `true`, which shows the name of the trigger', () => {
		expect(resolveTooltip(true)).toEqual({ content: true, echo: true })

		expect(resolveTooltip({ content: true, delay: 0 })).toEqual({
			content: true,
			delay: 0,
			echo: true,
		})
	})

	it('reads an element, an array, and a promise as content, not as a config', () => {
		const element = <span>Text</span>

		expect(resolveTooltip(element)).toEqual({ content: element, echo: false })

		expect(resolveTooltip(['a', 'b'])).toEqual({ content: ['a', 'b'], echo: false })

		const promise = Object.assign(Promise.resolve('a'), { content: 'b' })

		expect(resolveTooltip(promise)?.content).toBe(promise)
	})

	it('reads the options of the object form', () => {
		expect(resolveTooltip({ content: 'Text', placement: 'right', glass: true })).toEqual({
			content: 'Text',
			placement: 'right',
			glass: true,
			echo: false,
		})
	})
})

describe('Tooltip shorthand', () => {
	it('lets an option of the config win over the same prop of the tooltip', async () => {
		renderUI(
			<Tooltip content={{ content: 'Held', open: true }} open={false}>
				<button type="button">Save</button>
			</Tooltip>,
		)

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Held')
	})

	it('gives a child that is not an element alone', () => {
		const { container } = renderUI(<Tooltip content="Text">Plain</Tooltip>)

		expect(container).toHaveTextContent('Plain')

		expect(container.querySelector('[data-slot="tooltip-trigger"]')).toBeNull()
	})

	it('gives the element alone with no tooltip', () => {
		const { container } = renderUI(
			<Tooltip content={undefined}>
				<button type="button">Save</button>
			</Tooltip>,
		)

		expect(container.querySelector('[data-slot="tooltip-trigger"]')).toBeNull()
	})

	it('describes the element with the content of the object form', async () => {
		const user = setupUser()

		renderUI(
			<Tooltip content={{ content: 'Saves a draft', placement: 'right' }}>
				<button type="button">Save</button>
			</Tooltip>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Saves a draft')

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Saves a draft')
	})

	it('keeps the description of the caller with a tooltip of `true`', async () => {
		const user = setupUser()

		renderUI(
			<>
				<Tooltip content>
					<button type="button" aria-label="Delete" aria-describedby="hint" />
				</Tooltip>
				<p id="hint">Deletes the row</p>
			</>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Delete')

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Deletes the row')
	})
})

describe('TooltipTrigger description', () => {
	it('joins the ids of the child and the id of the panel', async () => {
		const user = setupUser()

		renderUI(
			<>
				<Tooltip>
					<TooltipTrigger>
						<button type="button" aria-describedby="hint">
							Save
						</button>
					</TooltipTrigger>
					<TooltipContent>Saves a draft</TooltipContent>
				</Tooltip>
				<p id="hint">Ctrl S</p>
			</>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Saves a draft')

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Ctrl S Saves a draft')
	})

	it('keeps only the ids of the child for an echo tooltip', async () => {
		const user = setupUser()

		renderUI(
			<>
				<Tooltip echo>
					<TooltipTrigger>
						<button type="button" aria-describedby="hint">
							Save
						</button>
					</TooltipTrigger>
					<TooltipContent>Saves a draft</TooltipContent>
				</Tooltip>
				<p id="hint">Ctrl S</p>
			</>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Saves a draft')

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Ctrl S')
	})

	it('keeps the `echo` of a shorthand with text content', async () => {
		const user = setupUser()

		renderUI(
			<Tooltip content="Save" echo>
				<button type="button">Save</button>
			</Tooltip>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Save')

		expect(screen.getByRole('button')).not.toHaveAccessibleDescription()
	})

	it('keeps the description of the panel when the trigger key is `undefined`', async () => {
		const user = setupUser()

		renderUI(
			<Tooltip>
				<TooltipTrigger aria-describedby={undefined}>
					<button type="button">Save</button>
				</TooltipTrigger>
				<TooltipContent>Saves a draft</TooltipContent>
			</Tooltip>,
		)

		await user.tab()

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Saves a draft')
	})

	it('keeps the description of the panel when the child key is `undefined`', async () => {
		const user = setupUser()

		renderUI(
			<Tooltip>
				<TooltipTrigger>
					<button type="button" aria-describedby={undefined}>
						Save
					</button>
				</TooltipTrigger>
				<TooltipContent>Saves a draft</TooltipContent>
			</Tooltip>,
		)

		await user.tab()

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Saves a draft')
	})
})

describe('Button tooltip', () => {
	it('describes a labeled button with its tooltip content', async () => {
		const user = setupUser()

		renderUI(<Button tooltip="Saves a draft">Save</Button>)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Saves a draft')

		expect(screen.getByRole('button', { name: 'Save' })).toHaveAccessibleDescription(
			'Saves a draft',
		)
	})

	it('shows the aria-label for `true`, with no description', async () => {
		const user = setupUser()

		renderUI(<Button aria-label="Close" tooltip={{ content: true, placement: 'bottom' }} />)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Close')

		expect(screen.getByRole('button')).not.toHaveAttribute('aria-describedby')
	})

	it('describes a button with a conditional description of `undefined`', async () => {
		const user = setupUser()

		const error = false as boolean

		renderUI(
			<Button aria-describedby={error ? 'error' : undefined} tooltip="Saves a draft">
				Save
			</Button>,
		)

		await user.tab()

		expect(screen.getByRole('button', { name: 'Save' })).toHaveAccessibleDescription(
			'Saves a draft',
		)
	})

	it('shows the alt of an image for `true`', async () => {
		const user = setupUser()

		renderUI(
			<Button tooltip>
				<img src="data:," alt="Save" />
			</Button>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Save')
	})

	it('shows the text of a labeled button for `true`', async () => {
		const user = setupUser()

		renderUI(<Button tooltip>Save</Button>)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Save')

		expect(screen.getByRole('button')).not.toHaveAttribute('aria-describedby')
	})

	it('shows a name from aria-labelledby for `true`, and skips hidden text', async () => {
		const user = setupUser()

		renderUI(
			<>
				<span id="like-name">
					Like <span aria-hidden="true">♥</span> the post
				</span>
				<IconButton icon={<svg />} aria-labelledby="like-name" tooltip />
			</>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent(/^Like the post$/)
	})

	it('shows the alt of an avatar for `true`, not its initials', async () => {
		renderUI(<Avatar alt="Wade Cooper" initials="WC" tooltip={{ content: true, open: true }} />)

		expect(await screen.findByRole('tooltip')).toHaveTextContent(/^Wade Cooper$/)
	})

	it('shows the alt and the status of an avatar for `true`, with a space between them', async () => {
		renderUI(<Avatar alt="Wade Cooper" status="active" tooltip={{ content: true, open: true }} />)

		expect(await screen.findByRole('tooltip')).toHaveTextContent(/^Wade Cooper Active$/)
	})

	it('follows the parts of the trigger that show for `true`, with a space between two blocks', async () => {
		renderUI(
			<Button tooltip={{ content: true, open: true }}>
				<div>Save</div>
				<div data-testid="draft" style={{ display: 'none' }}>
					draft
				</div>
			</Button>,
		)

		expect(await screen.findByRole('tooltip')).toHaveTextContent(/^Save$/)

		screen.getByTestId('draft').style.display = 'block'

		await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(/^Save draft$/))

		attach(document.createElement('style')).textContent = '.not-shown { display: none }'

		screen.getByTestId('draft').removeAttribute('style')

		await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(/^Save draft$/))

		screen.getByTestId('draft').classList.add('not-shown')

		await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(/^Save$/))
	})

	it('shows no panel for `true` on a trigger with no name', async () => {
		renderUI(
			<>
				<Icon icon={<svg />} tooltip={{ content: true, open: true }} />
				<Button tooltip={{ content: 'Loaded', open: true }}>Save</Button>
			</>,
		)

		// The held tooltip of the button shows that the panels loaded.
		expect(await screen.findByRole('tooltip')).toHaveTextContent('Loaded')

		expect(screen.getAllByRole('tooltip')).toHaveLength(1)
	})

	it('shows no tooltip on a native disabled button', async () => {
		renderUI(
			<>
				<Button tooltip={{ content: 'Saves a draft', open: true }} disabled>
					Save
				</Button>
				<Button tooltip={{ content: 'Loaded', open: true }}>Send</Button>
			</>,
		)

		// The held tooltip of the other button shows that the panels loaded.
		expect(await screen.findByRole('tooltip')).toHaveTextContent('Loaded')

		expect(screen.getAllByRole('tooltip')).toHaveLength(1)
	})
})

describe('tooltip on the controls', () => {
	it('describes a link', async () => {
		const user = setupUser()

		renderUI(
			<Link href="/about" tooltip="Opens the team page">
				About
			</Link>,
		)

		await user.tab()

		expect(screen.getByRole('link', { name: 'About' })).toHaveAccessibleDescription(
			'Opens the team page',
		)
	})

	// A link in running text must wrap across lines. The trigger slot is
	// `inline-flex`, so the Link restates `inline` and wins the merge.
	it('keeps a link inline', () => {
		renderUI(
			<Link href="/terms" tooltip="Updated May 1">
				full terms of service
			</Link>,
		)

		const link = screen.getByRole('link', { name: 'full terms of service' })

		expect(link).toHaveClass('inline')

		expect(link).not.toHaveClass('inline-flex')
	})

	it('keeps a Button link inline-flex', () => {
		renderUI(
			<Button href="/terms" tooltip="Updated May 1">
				Terms
			</Button>,
		)

		const link = screen.getByRole('link', { name: 'Terms' })

		expect(link).toHaveClass('inline-flex')

		expect(link).not.toHaveClass('inline')
	})

	it('describes a tab and keeps its role and roving focus', async () => {
		const user = setupUser()

		renderUI(
			<Tabs value="a">
				<TabList aria-label="Sections">
					<Tab value="a" tooltip="The first section">
						A
					</Tab>
					<Tab value="b">B</Tab>
				</TabList>
			</Tabs>,
		)

		await user.tab()

		const tab = screen.getByRole('tab', { name: 'A' })

		expect(tab).toHaveFocus()

		expect(screen.getByRole('tooltip')).toHaveTextContent('The first section')

		expect(tab).toHaveAccessibleDescription('The first section')
	})

	it('shows the name of a pagination page and of Next for `true`', async () => {
		const user = setupUser()

		renderUI(
			<Pagination>
				<PaginationList>
					<PaginationPage aria-label="Page 1" tooltip>
						1
					</PaginationPage>
				</PaginationList>
				<PaginationNext tooltip />
			</Pagination>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Page 1')

		await user.tab()

		const next = screen.getByRole('button', { name: /next/i })

		expect(next).toHaveFocus()

		expect(screen.getByRole('tooltip')).toHaveTextContent(next.getAttribute('aria-label') ?? '')
	})

	it('describes a hold button', async () => {
		const user = setupUser()

		renderUI(
			<HoldButton tooltip="Hold to delete the row" onHoldComplete={() => {}}>
				Delete
			</HoldButton>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Hold to delete the row')

		const button = screen.getByRole('button', { name: 'Delete' })

		expect(button).toHaveAccessibleDescription(/Hold to delete the row/)

		expect(button).toHaveAccessibleDescription(/Press and hold to confirm/)
	})

	it('shows the name of a hold button for `true`, not its hidden instruction', async () => {
		const user = setupUser()

		renderUI(
			<HoldButton tooltip onHoldComplete={() => {}}>
				Delete
			</HoldButton>,
		)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent(/^Delete$/)

		expect(screen.getByRole('button')).toHaveAccessibleDescription('Press and hold to confirm')
	})
})

describe('tooltip on the display leaves', () => {
	// jsdom has no hover, so `open` holds each tooltip open on its leaf.
	const held = (content: string) => ({ content, open: true })

	it.each([
		[
			'Badge',
			<Badge key="a" tooltip={held('Shipped on time')}>
				On time
			</Badge>,
			'badge',
		],
		[
			'Kbd',
			<Kbd key="a" tooltip={held('Opens the search')}>
				K
			</Kbd>,
			'kbd',
		],
		['Avatar', <Avatar key="a" initials="WC" tooltip={held('Wade Cooper')} />, 'avatar'],
		[
			'Avatar with a status',
			<Avatar key="a" initials="WC" status="active" tooltip={held('Wade Cooper')} />,
			'avatar-with-status',
		],
		['Swatch', <Swatch key="a" color="blue" tooltip={held('Revenue')} />, 'swatch'],
		[
			'TimeAgo',
			<TimeAgo key="a" value={new Date(2026, 0, 1)} tooltip={held('January 1')} />,
			'time-ago',
		],
		['Icon', <Icon key="a" icon={<svg />} tooltip={held('Synced')} />, 'icon'],
	])('describes a %s with its tooltip', async (_name, element, slot) => {
		const { container } = renderUI(element)

		const tooltip = await screen.findByRole('tooltip')

		const trigger = container.querySelector(`[data-slot="${slot}"]`)

		expect(trigger).toBeDescribedBy(tooltip)
	})

	it('shows the label of an Icon for `true`, with no description', async () => {
		renderUI(<Icon icon={<svg />} label="Synced" tooltip={{ content: true, open: true }} />)

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Synced')

		expect(screen.getByRole('img', { name: 'Synced' })).not.toHaveAttribute('aria-describedby')
	})

	it('keeps the ref of a Badge render link', () => {
		function RouterLink(props: ComponentProps<'a'>) {
			return <a data-router="" {...props} />
		}

		const linkRef = createRef<HTMLAnchorElement>()

		renderUI(
			<Badge
				href="/orders"
				render={<RouterLink href="" ref={linkRef} />}
				tooltip="Opens the orders"
			>
				Orders
			</Badge>,
		)

		expect(linkRef.current).toBe(screen.getByRole('link', { name: 'Orders' }))
	})

	it('gives a Badge link the tooltip on focus', async () => {
		const user = setupUser()

		renderUI(
			<Badge href="/orders" tooltip="Opens the orders">
				Orders
			</Badge>,
		)

		await user.tab()

		expect(screen.getByRole('link', { name: 'Orders' })).toHaveAccessibleDescription(
			'Opens the orders',
		)
	})
})
