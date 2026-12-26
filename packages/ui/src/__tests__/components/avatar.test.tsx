import { describe, expect, it } from 'vitest'
import { Avatar, AvatarGroup, AvatarSkeleton } from '../../components/avatar'
import { useDensityStep } from '../../primitives/density'
import { Density } from '../../primitives/density/context'
import { LocaleProvider } from '../../providers/locale'
import { iro } from '../../recipes/kiso'
import { allBySlot, bySlot, getSlot, renderUI, screen } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'
import { expectInlineSkeleton } from '../helpers/inline-skeleton'

describe('Avatar', () => {
	// An avatar can sit in a line of text, so its skeleton has to be able to as well.
	it('stands in for an avatar inside a paragraph, as server markup and inline', () => {
		const skeleton = expectInlineSkeleton(<AvatarSkeleton size="sm" />)

		expect(skeleton).toHaveClass('inline-block')
	})

	it.each(['solid', 'soft', 'outline'] as const)(
		'takes the palette of its variant for an extended color, in %s',
		(variant) => {
			const { container } = renderUI(<Avatar initials="JD" variant={variant} color="orange" />)

			expect(getSlot(container, 'avatar')).toHaveClass(iro.extended[variant].orange)
		},
	)

	it('renders initials as SVG text', () => {
		const { container } = renderUI(<Avatar initials="JD" />)

		const svg = container.querySelector('svg')

		const text = svg?.querySelector('text')

		expect(svg).toBeInTheDocument()

		expect(text).toHaveTextContent('JD')
	})

	it('paints the image as a background layer, with no <img> to break', () => {
		const { container } = renderUI(<Avatar src="/avatar.png" alt="User" />)

		// A failed background paints nothing. A failed <img> draws a broken-image icon over the
		// initials.
		expect(container.querySelector('img')).toBeNull()

		expect(getSlot(container, 'avatar-image').style.backgroundImage).toBe('url("/avatar.png")')

		expect(screen.getByRole('img', { name: 'User' })).toBeInTheDocument()
	})

	it('escapes each character of src that would end the CSS string', () => {
		const container = serverMarkup(<Avatar src={'/a"b\\c.png'} />)

		// `\22 ` is the quote and `\5c ` is the backslash.
		expect(getSlot(container, 'avatar-image').getAttribute('style')).toBe(
			'background-image:url("/a\\22 b\\5c c.png")',
		)
	})

	it('wraps the avatar with a status dot when status is provided', () => {
		const { container } = renderUI(<Avatar initials="AB" status="active" />)

		expect(bySlot(container, 'avatar-with-status')).toBeInTheDocument()

		expect(bySlot(container, 'avatar')).toBeInTheDocument()
	})

	it('fits the status wrapper to the circle, so a stretching parent cannot widen it', () => {
		const { container } = renderUI(<Avatar initials="AB" status="active" />)

		expect(bySlot(container, 'avatar-with-status')).toHaveClass('size-fit')
	})

	it('omits the status wrapper when no status is provided', () => {
		const { container } = renderUI(<Avatar initials="AB" />)

		expect(bySlot(container, 'avatar-with-status')).toBeNull()

		expect(bySlot(container, 'avatar')).toBeInTheDocument()
	})

	it('names the avatar once, and keeps the image and the initials out of the tree', () => {
		const { container } = renderUI(<Avatar src="/avatar.png" initials="JD" alt="User" />)

		// One inner node carries the name; the svg is decorative.
		expect(screen.getAllByRole('img')).toHaveLength(1)

		expect(screen.getByRole('img', { name: 'User' })).toBeInTheDocument()

		expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

		expect(container.querySelector('svg')).not.toHaveAttribute('aria-label')
	})

	it('names an avatar with alt but no src and no initials', () => {
		const { container } = renderUI(<Avatar alt="Ada Lovelace" />)

		const img = screen.getByRole('img', { name: 'Ada Lovelace' })

		// The name sits on an inner node; the root stays a plain span.
		expect(bySlot(container, 'avatar')).toContainElement(img)

		expect(bySlot(container, 'avatar')).not.toHaveAttribute('role')
	})

	it('hides the empty avatar node when alt is empty', () => {
		renderUI(<Avatar />)

		expect(screen.queryByRole('img')).toBeNull()
	})

	it('keeps an image and its initials out of the tree when alt is empty', () => {
		renderUI(<Avatar src="/avatar.png" initials="JD" />)

		expect(screen.queryByRole('img')).toBeNull()
	})

	it('keeps its anchors against a consumer data-slot', () => {
		// `data-slot` types through as any other `data-*` attribute.
		const { container } = renderUI(
			<>
				<Avatar initials="A" data-slot="mine" />
				<Avatar initials="B" status="active" data-slot="mine" />
			</>,
		)

		// The ring of AvatarGroup and the size in a SidebarItem select these anchors.
		expect(allBySlot(container, 'avatar')).toHaveLength(2)

		expect(bySlot(container, 'avatar-with-status')).toBeInTheDocument()

		expect(bySlot(container, 'mine')).toBeNull()
	})

	it('takes no children, because it renders its own content', () => {
		const { container } = renderUI(
			// @ts-expect-error: the avatar renders its own content
			<Avatar initials="A">Child</Avatar>,
		)

		expect(container).not.toHaveTextContent('Child')
	})

	it('applies className and spread props to the same element when status is set', () => {
		const { container } = renderUI(
			<Avatar initials="AB" status="active" className="custom" id="me" />,
		)

		const wrapper = bySlot(container, 'avatar-with-status')

		expect(wrapper).toHaveClass('custom')

		expect(wrapper).toHaveAttribute('id', 'me')
	})
})

describe('AvatarGroup', () => {
	it('renders a composed overflow count avatar with an accessible count label', () => {
		const { container } = renderUI(
			<AvatarGroup>
				<Avatar initials="A" />
				<Avatar initials="+3" alt="3 more" />
			</AvatarGroup>,
		)

		// Original + overflow avatar
		expect(allBySlot(container, 'avatar')).toHaveLength(2)

		expect(container.textContent).toContain('+3')

		expect(screen.getByRole('img', { name: '3 more' })).toBeInTheDocument()
	})

	it('shows the first max avatars and one avatar that counts the rest', () => {
		const { container } = renderUI(
			<AvatarGroup max={2}>
				<Avatar initials="A" alt="Ada" />
				<Avatar initials="B" alt="Ben" />
				<Avatar initials="C" alt="Cy" />
				<Avatar initials="D" alt="Di" />
			</AvatarGroup>,
		)

		expect(allBySlot(container, 'avatar')).toHaveLength(3)

		expect(screen.getByRole('img', { name: 'Ben' })).toBeInTheDocument()

		expect(screen.queryByRole('img', { name: 'Cy' })).not.toBeInTheDocument()

		expect(screen.getByRole('img', { name: '2 more' })).toBeInTheDocument()

		expect(container.textContent).toContain('+2')
	})

	it.each([
		['at max', 2],
		['below max', 1],
	])('adds no overflow avatar %s', (_, count) => {
		const { container } = renderUI(
			<AvatarGroup max={2}>
				{['A', 'B'].slice(0, count).map((name) => (
					<Avatar key={name} initials={name} alt={name} />
				))}
			</AvatarGroup>,
		)

		expect(allBySlot(container, 'avatar')).toHaveLength(count)

		expect(screen.queryByRole('img', { name: /more/ })).not.toBeInTheDocument()
	})

	it('writes the count of the overflow avatar in the number format of the reader', () => {
		const { container } = renderUI(
			<AvatarGroup max={1}>
				{Array.from({ length: 1001 }, (_, index) => `member-${index}`).map((id) => (
					<Avatar key={id} initials="A" />
				))}
			</AvatarGroup>,
		)

		expect(container.textContent).toContain('+1,000')

		expect(screen.getByRole('img', { name: '1,000 more' })).toBeInTheDocument()
	})

	it('counts the avatars inside a Fragment', () => {
		renderUI(
			<AvatarGroup max={2}>
				<Avatar initials="A" alt="Ada" />
				<>
					<Avatar initials="B" alt="Ben" />
					<Avatar initials="C" alt="Cy" />
					<Avatar initials="D" alt="Di" />
				</>
			</AvatarGroup>,
		)

		expect(screen.getByRole('img', { name: 'Ben' })).toBeInTheDocument()

		expect(screen.queryByRole('img', { name: 'Cy' })).not.toBeInTheDocument()

		expect(screen.getByRole('img', { name: '2 more' })).toBeInTheDocument()
	})

	it.each([0, Number.NaN])('shows one avatar at the least with max %s', (max) => {
		renderUI(
			<AvatarGroup max={max}>
				<Avatar initials="A" alt="Ada" />
				<Avatar initials="B" alt="Ben" />
			</AvatarGroup>,
		)

		expect(screen.getByRole('img', { name: 'Ada' })).toBeInTheDocument()

		expect(screen.getByRole('img', { name: '1 more' })).toBeInTheDocument()
	})

	it('projects the gap outline onto the avatar circle, not the status wrapper', () => {
		const { container } = renderUI(
			<AvatarGroup>
				<Avatar initials="A" status="active" />
			</AvatarGroup>,
		)

		const group = bySlot(container, 'avatar-group')

		// A status child's direct node is the square wrapper, so a `*:` outline misses the circle.
		expect(group).toHaveClass('**:data-[slot=avatar]:outline-2')

		expect(group?.className).not.toMatch(/(^|\s)\*:outline-2/)

		expect(
			bySlot(container, 'avatar-with-status')?.querySelector('[data-slot="avatar"]'),
		).not.toBeNull()
	})

	it('spreads native attributes onto the group, so a caller can name it', () => {
		renderUI(
			<AvatarGroup role="group" aria-label="Assignees" id="assignees">
				<Avatar initials="A" alt="Ada" />
				<Avatar initials="B" alt="Bo" />
			</AvatarGroup>,
		)

		const group = screen.getByRole('group', { name: 'Assignees' })

		expect(group).toHaveAttribute('id', 'assignees')

		expect(group).toHaveAttribute('data-slot', 'avatar-group')
	})

	it.each(['sm', 'md', 'lg'] as const)('writes the %s size as the scope of its avatars', (size) => {
		const { container } = renderUI(
			<AvatarGroup size={size}>
				<Avatar initials="A" status="active" />
			</AvatarGroup>,
		)

		expect(bySlot(container, 'avatar-group')).toHaveAttribute('data-density', size)

		// The child and its dot write no scope, so both take the step of the group.
		expect(bySlot(container, 'avatar-with-status')).not.toHaveAttribute('data-density')

		expect(bySlot(container, 'status-dot')).not.toHaveAttribute('data-density')
	})

	it('opens the density context of its size for client descendants', () => {
		function Probe() {
			return <span data-slot="probe">{useDensityStep()}</span>
		}

		const { container } = renderUI(
			<Density step="lg">
				<AvatarGroup size="sm">
					<Probe />
				</AvatarGroup>
			</Density>,
		)

		expect(bySlot(container, 'avatar-group')).toHaveAttribute('data-density', 'sm')

		expect(bySlot(container, 'probe')).toHaveTextContent('sm')
	})

	it('leaves the outer density step to client descendants without a size', () => {
		function Probe() {
			return <span data-slot="probe">{useDensityStep()}</span>
		}

		const { container } = renderUI(
			<Density step="lg">
				<AvatarGroup>
					<Probe />
				</AvatarGroup>
			</Density>,
		)

		expect(bySlot(container, 'avatar-group')).not.toHaveAttribute('data-density')

		expect(bySlot(container, 'probe')).toHaveTextContent('lg')
	})
})

describe('Avatar in a locale', () => {
	it('names the status in a locale, and keeps a given label', () => {
		const { container, rerender } = renderUI(
			<LocaleProvider locale="es-ES">
				<Avatar initials="AB" status="active" />
			</LocaleProvider>,
		)

		expect(bySlot(container, 'avatar-with-status')).toHaveTextContent('Active')

		rerender(
			<LocaleProvider locale="es-ES">
				<Avatar initials="AB" status="active" statusLabel="Conectada" />
			</LocaleProvider>,
		)

		expect(bySlot(container, 'avatar-with-status')).toHaveTextContent('Conectada')
	})
})
