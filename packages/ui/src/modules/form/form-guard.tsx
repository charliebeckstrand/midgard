'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useConfirm } from '../../components/confirm/use-confirm'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useFormStoreHandle, useFormUnsaved } from '../../primitives/form/context'
import { useIntl } from '../../primitives/intl/context'
import { usePanelCloseCheck } from '../../primitives/panel/context'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { isPrimaryPress } from '../../utilities/primary-press'
import { formMessages } from './form-messages'

/**
 * Gives the link that a click follows to another page in this tab, or `null`.
 * A link that changes only the query or the hash stays on the page, and the
 * page can hold the form there.
 */
function leavingLink(event: MouseEvent): HTMLAnchorElement | null {
	if (!isPrimaryPress(event) || hasBrowserModifier(event) || event.shiftKey) return null

	const link =
		event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null

	if (!link || link.hasAttribute('download')) return null

	if (link.target !== '' && link.target !== '_self') return null

	const { protocol, origin, pathname } = new URL(link.href, document.baseURI)

	if (protocol !== 'http:' && protocol !== 'https:') return null

	return origin === location.origin && pathname === location.pathname ? null : link
}

/**
 * Asks the reader before the unsaved edits of the enclosing `Form` are lost. It
 * renders nothing, and it acts only while the form holds an edit that no submit
 * saved. Text that a control cannot read, such as half a date, is such an edit.
 * Needs a `UIProvider`, which holds the question.
 *
 * @remarks
 * The guard asks in these cases:
 *
 * - The reader closes the `Dialog`, `Sheet`, or `Drawer` around the form with
 *   Escape, the backdrop, or a close part. A Cancel button in a close part asks
 *   too. When the app sets `open` itself, such as after a save, the guard does
 *   not ask.
 * - The reader clicks a link to another path. The guard holds the click, and
 *   clicks the link again after the reader discards the edits. A click that
 *   opens a new tab passes, and so does a link that changes only the query or
 *   the hash.
 * - The reader refreshes the page, closes the tab, or goes to another site. The
 *   browser asks this question in its own words. Safari on iOS does not ask.
 *
 * The question closes when a submit saves the edits, and the close or the link
 * then continues. It also closes when the form unmounts.
 *
 * The guard does not ask before Back and Forward, because no engine-independent
 * way stops them. It also does not ask before a navigation that the code of the
 * app starts. Add a {@link FormDraft} to keep the edits in these cases.
 */
export function FormGuard(): null {
	const store = useFormStoreHandle()

	const unsaved = useFormUnsaved()

	const addCloseCheck = usePanelCloseCheck()

	const confirm = useConfirm()

	const intl = useIntl()

	const question = useRef<AbortController | null>(null)

	const askDiscard = useStableEvent(async (): Promise<boolean> => {
		if (!store) return true

		const controller = new AbortController()

		question.current = controller

		// A submit can save the edits while the question is open.
		const unsubscribe = store.subscribe(() => {
			if (!store.isUnsaved()) controller.abort()
		})

		const discards = await confirm({
			title: intl.formatMessage(formMessages.discardTitle),
			confirm: { label: intl.formatMessage(formMessages.discard), color: 'red' },
			cancel: { label: intl.formatMessage(formMessages.keepEditing) },
			signal: controller.signal,
		}).finally(unsubscribe)

		if (discards) store.settle(store.getState().values)

		return !store.isUnsaved()
	})

	// The question goes with the form.
	useEffect(() => () => question.current?.abort(), [])

	const checkClose = useCallback(() => !store?.isUnsaved() || askDiscard(), [store, askDiscard])

	useEffect(() => addCloseCheck?.(checkClose), [addCloseCheck, checkClose])

	useEffect(() => {
		if (!store || !unsaved) return

		// The listeners read the store, because an edit can be saved or discarded
		// before the effect removes them.
		const holdLink = (event: MouseEvent) => {
			const link = store.isUnsaved() ? leavingLink(event) : null

			if (!link) return

			event.preventDefault()

			event.stopImmediatePropagation()

			askDiscard().then((leaves) => {
				if (leaves) link.click()
			})
		}

		const holdUnload = (event: BeforeUnloadEvent) => {
			if (store.isUnsaved()) event.preventDefault()
		}

		// In the capture phase on the window, so the click does not reach a router.
		window.addEventListener('click', holdLink, true)

		window.addEventListener('beforeunload', holdUnload)

		return () => {
			window.removeEventListener('click', holdLink, true)

			window.removeEventListener('beforeunload', holdUnload)
		}
	}, [store, unsaved, askDiscard])

	return null
}
