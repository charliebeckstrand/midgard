# Audit: packages/ui/src/components/accordion, 2026-12-06

Mode `unit`.
Scopes 1, files 16, lines 1032, claims 13.
Open findings: 4.

## Scope

The Accordion unit on main 4a47fe0 (ui.md §1): its component folder, its two recipe files, and its docs page folder.

| Scope | Theme | Files | Lines | Claims |
| --- | --- | --- | --- | --- |
| B01 | Accordion unit | 16 | 1032 | 13 |

## Method

Intent sources and consumer roots: ui.md §3 and §4.
Digest: none (digest.sh lists no open record; no written ruling of the reader on the unit).
Deviations: no sweep on main.
The sweep of B01 is eval K's sweep, which read the unit at 2cc51f4e2 (#3192) and did not read the docs page folder.
The judge rules on each claim against the code on main.
One judge call (step L of the agent redesign).
No finding is at high or medium, so no overturn call ran (SKILL.md §5.4); one scope, so no merge call.
The judge refuted B01-C02 (the panel height under reduced motion) from motion-dom 14.14.0 `positionalKeys` and the browser test reduced-motion/collapse-close.test.tsx, which closes the open question on that claim.

| Pass | In | Out |
| --- | --- | --- |
| Sweep | 16 files | 13 claims |
| Judge | 13 claims | REFUTED 9, CONFIRMED 4 |

## Findings

By severity: low 4.
By reach: none 4.
By kind: correctness 4.

Status: `◯ OPEN`; `✅ RESOLVED (#NNN)` after the fix pull request merges; `✖ DROPPED` with the reason of the reader.

| Row | File | Symbol | Verdict | Severity | Reach | Kind | Group | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B01-C05 | `packages/ui/src/components/accordion/accordion.tsx` | `Accordion` | CONFIRMED | low | none | correctness | independent | ✅ RESOLVED ([#4819](https://github.com/charliebeckstrand/midgard/pull/4819)) |
| B01-C06 | `packages/ui/src/components/accordion/accordion-trigger.tsx` | `AccordionTrigger` | CONFIRMED | low | none | correctness | M1 | ✅ RESOLVED ([#4817](https://github.com/charliebeckstrand/midgard/pull/4817)) |
| B01-C07 | `packages/ui/src/components/accordion/accordion-panel.tsx` | `AccordionPanel` | CONFIRMED | low | none | correctness | M1 | ✅ RESOLVED ([#4817](https://github.com/charliebeckstrand/midgard/pull/4817)) |
| B01-C10 | `packages/ui/src/components/accordion/context.ts` | `useAccordionItem` | CONFIRMED | low | none | correctness | independent | ✅ RESOLVED ([#4815](https://github.com/charliebeckstrand/midgard/pull/4815)) |

## Mechanisms

### B01-C05
- File: `packages/ui/src/components/accordion/accordion.tsx` (`Accordion`)
- Mechanism:
  - `packages/ui/src/components/accordion/accordion.tsx:25-26 const TRIGGER_SELECTOR = '[data-slot="accordion-trigger"]:not(:disabled):not(:scope [data-slot="accordion"] *)'`
  - `packages/ui/src/components/accordion/accordion-item.tsx:91-93 <div data-slot="accordion-item" {...props}`
  - `` packages/ui/src/hooks/a11y/use-a11y-roving.ts:97-98 function reachableItems(container: HTMLElement | null, selector: string): HTMLElement[] { return queryItems(container, `:is(${selector}):not([inert], [inert] *)`) ``
  - `packages/ui/src/hooks/a11y/use-a11y-roving.ts:883 focusFromInput(next)`
- Trigger: As stated: a consumer passes `hidden` (or a `hidden` class) to one AccordionItem, then presses ArrowDown on the header before it, ArrowUp on the header after it, or Home or End when it is first or last.
- Documented intent: packages/ui/src/components/accordion/accordion.tsx:86-87 "Arrow keys also move focus between enabled header buttons, and skip disabled ones."
  The selector leaves out disabled buttons and buttons in a nested root, and the roving hook leaves out only inert items, so a header in a display:none item stays in the list.
  The comment at accordion.tsx:22-23 states the result of such an item: "A move to a hidden button leaves the focus where it was, so the arrow keys could not pass that item."
  No source makes a hidden item deliberate: packages/ui/src/components/accordion/accordion-item.tsx:13 "The `<div>` of the item takes the rest."
- Reach: none.
  Search: rg "ui/accordion|components/accordion" in apps, packages/ui/src/docs, packages/ui/src/modules, packages/ui/src/layouts (tests left out).
  The importers are apps/numbers/src/components/how-to-play/how-to-play-dialog.tsx, packages/ui/src/docs/kit/api-table.tsx, and the five pages in packages/ui/src/docs/pages/components/accordion/.
  No AccordionItem there takes `hidden` or a `hidden` class (how-to-play-dialog.tsx:56 <AccordionItem key={value} value={value}>, api-table.tsx:169 <AccordionItem key={component.name} value={component.name}>).
- Severity: low.
  No consumer in the roots hides an item, so no user meets the stuck arrow keys (reach none).
- Prior art: NONE: the digest was none.

### B01-C06
- File: `packages/ui/src/components/accordion/accordion-trigger.tsx` (`AccordionTrigger`)
- Mechanism:
  - `packages/ui/src/components/accordion/accordion-trigger.tsx:63 disabled={disabled}`
  - `packages/ui/src/primitives/focus/focus-dropped.ts:4 * The focus falls to the body when the browser removes the focused element or disables it.`
- Trigger: As stated: `disabled` on an AccordionItem goes from false to true while its header button has the focus.
  The claim adds that the next Tab starts from the top of the page; that follows from the browser's sequential focus start point, which no code here sets, so this ruling traces only the loss of the focus to the body.
- Documented intent: Lens `keyboard`, the path "The focus after each route that closes, disables, hides, or removes the focused element."
  No accordion file moves the focus (a search for "focus" in packages/ui/src/components/accordion finds only TSDoc text).
  The library records the loss as a defect to repair in focus-dropped.ts:4-6, and it has a keep for it (packages/ui/src/primitives/focus/use-focus-keep.ts).
  No accordion source makes the loss deliberate: accordion-item.tsx:18-19 "Prevents toggling, and removes the trigger from the Tab sequence and from arrow-key navigation." says nothing about a header that has the focus.
- Reach: none.
  Search: The same importers as B01-C05.
  The only `disabled` site is packages/ui/src/docs/pages/components/accordion/disabled-item.tsx:8 <AccordionItem key={item.value} value={item.value} disabled={item.value === 'support'}>, a constant that does not change while the header has the focus.
- Severity: low.
  No consumer in the roots disables an item while its header has the focus, so no user loses the focus (reach none).
- Prior art: NONE: the digest was none.

### B01-C07
- File: `packages/ui/src/components/accordion/accordion-panel.tsx` (`AccordionPanel`)
- Mechanism:
  - `packages/ui/src/primitives/mount/mount-presence-motion.ts:35 inert: !open,`
  - `packages/ui/src/primitives/mount/mount-presence.tsx:141 if (!hold.present) return null`
  - `packages/ui/src/primitives/mount/mount-presence-motion.ts:18-19 Without this value, Tab can move focus into the closing panel, and focus falls to the body when the panel leaves.`
- Trigger: As stated: the focus is on a control inside an open panel, and the section closes through the controlled `value` (or any route other than a press of its own header).
- Documented intent: Lens `keyboard`, the path "The focus after each route that closes, disables, hides, or removes the focused element."
  The panel goes inert at the close and leaves the tree (mount="active") or goes to a hidden Activity when the close lands, and no accordion file gives the focus to the header button.
  No source makes the loss deliberate; the comment at mount-presence-motion.ts:16-19 treats a focus that falls to the body as the failure that `inert` guards against for Tab.
- Reach: none.
  Search: The same importers as B01-C05.
  The controlled sites change the value only from the accordion's own header presses or by adding a section: packages/ui/src/docs/pages/components/accordion/controlled.tsx:9 <Accordion region={false} value={value} onValueChange={setValue}>; packages/ui/src/docs/kit/api-table.tsx:127 change((prev) => (prev.includes(component) ? prev : [...prev, component])) only opens.
  No site closes a section from inside its panel.
- Severity: low.
  No consumer in the roots closes a section while the focus is in its panel, so no user loses the focus (reach none).
- Prior art: NONE: the digest was none.

### B01-C10
- File: `packages/ui/src/components/accordion/context.ts` (`useAccordionItem`)
- Mechanism:
  - `packages/ui/src/hooks/a11y/use-a11y-disclosure.ts:116-118 panelProps: { id: panelId, 'aria-labelledby': triggerId,`
  - `packages/ui/src/components/accordion/accordion-item.tsx:82 const { panelProps } = disclosure`
  - `packages/ui/src/components/accordion/accordion-panel.tsx:59 const a11yProps = region ? { ...panelProps, role: 'region' } : { id: panelProps.id }`
  - `packages/ui/src/components/accordion/accordion-panel.tsx:66-68 const { onAnimationComplete } = useOpenComplete(open, k.motion.animate, () => onOpenComplete?.(value),`
  - `packages/ui/src/components/accordion/context.ts:30-32 * @internal */ export const [AccordionContext, useAccordion] = createContext<AccordionContextValue>('Accordion')`
  - `packages/ui/src/components/accordion/index.ts:7 export { useAccordionItem } from './context'`
- Trigger: As stated: a custom panel that spreads `panelProps` from useAccordionItem and renders while `open`, under the default `region`, under mount="lazy" or "always", or with `onOpenComplete`.
- Documented intent: context.ts:61-66 "Reads the enclosing AccordionItem state: ... and the a11y `triggerProps`/`panelProps` wiring. ...
  Use it to make a custom trigger or panel." accordion.tsx:51 "Makes each open panel a `region` landmark, named by its header button." accordion.tsx:64 "Fires when a section has finished opening and is at rest".
  The region role, the mount policy, and the arrival report live only in AccordionPanel and in the internal root context, which the barrel does not export.
  A custom panel that spreads `panelProps` gets `aria-labelledby` with no role, the shape that accordion-panel.tsx:57-59 avoids for `region={false}`.
  The item comment at accordion-item.tsx:67 ("The wiring is whole here, so each reader of `useAccordionItem` gets all of it.") holds for the trigger wiring only.
- Reach: none.
  Search: rg "useAccordionItem" in apps and packages (node_modules left out): only packages/ui/src/__tests__/components/accordion.test.tsx (custom triggers and an open label, no custom panel) and packages/ui/docs/COMPONENTS.md:61.
  No consumer root builds a custom panel.
- Severity: low.
  No consumer in the roots builds a custom panel, so no user meets a missing landmark or a silent arrival callback (reach none).
- Prior art: NONE: the digest was none.

## Lens and contract lines

| Lens | Result | Guards or claims |
| --- | --- | --- |
| keyboard | broken | B01-C05, B01-C06, B01-C07, B01-C09 |
| touch | n/a | The unit handles no pointer, touch, or drag event: activation is the click of a native button, and the hover color is a CSS hover. Its layout does not change at the compact size class. |
| rtl | holds | Start and end side of the header text: packages/ui/src/recipes/kata/accordion.ts:56 'text-start',; Label at start, chevron at end of the header row: packages/ui/src/recipes/kiso/narabi/flex.ts:12 row: 'flex items-center', (a flex row follows the inline direction; packages/ui/src/recipes/kata/accordion.ts:18 'justify-between',); Horizontal arrow keys: packages/ui/src/hooks/a11y/use-a11y-roving.ts:1467 const key = logicalArrowKey(event.key, context.container) and packages/ui/src/utilities/keyboard-navigation.ts:56 ? nextIndexLinear(key, currentIndex, itemCount, config.orientation ?? 'vertical') (the accordion passes no orientation, so only ArrowUp/ArrowDown move); Horizontal gestures: none in the unit: no gesture handler; Body inline padding: packages/ui/src/recipes/kiso/dan/space.ts:306 x: scale.px.lg, (symmetric px) |
| density | broken | B01-C13 |
| motion | broken | B01-C02 |
| forced-colors | holds | Open (expanded) state, alone: packages/ui/src/recipes/kata/accordion.ts:67 'group-aria-expanded/accordion-trigger:rotate-180', (the chevron turns, which forced colors keep; the color of fg.expanded is only a second cue); Focused header, alone and with open: packages/ui/src/recipes/kiso/sen/focus.ts:99-100 'forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:outline-solid forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:outline-2', 'forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:-outline-offset-2 forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:outline-[Highlight]', on the item via packages/ui/src/recipes/kata/accordion.ts:40 ...focus.within.heading,; Disabled header: packages/ui/src/components/accordion/accordion-trigger.tsx:60 disabled={disabled} (a native disabled button takes GrayText under forced colors; it cannot take focus, so disabled with focus does not occur); Selected, checked, invalid: not states of the unit |
| first-paint | holds | Server render of an open panel under mount active (Motion features load late): packages/ui/src/primitives/mount/mount-presence.tsx:55 <AnimatePresence initial={false}>; Server render of a held panel mounted open or closed: packages/ui/src/primitives/mount/mount-held-motion.ts:90 initial: hold.mountedActive ? preset.animate : preset.initial, and packages/ui/src/primitives/mount/use-mount.ts:81 const [rested, setRested] = useState(!active && held && defer); Hydration of aria-controls under mount always: packages/ui/src/primitives/mount/use-mount.ts:144 return useSyncExternalStore(noopSubscribe, mountsEveryPanel(mount) ? yes : no, no); Density and chevron before hydration: packages/ui/src/recipes/kiso/dan/space.ts:303 header: scale.p.lg, (stepped CSS) and packages/ui/src/recipes/kata/accordion.ts:67 'group-aria-expanded/accordion-trigger:rotate-180', (CSS on the server-rendered aria-expanded); Event before hydration: the header is a native type=button with no form, so a press before hydration does nothing and moves no layout |
| controlled | holds | Prop change while a section is open: packages/ui/src/components/accordion/use-accordion-selection.ts:139-147 const controlledValue = useMemo(() => props.type === 'multiple' ? props.value : props.value !== undefined ? toArray(props.value) : undefined, [props.type, props.value],) with packages/ui/src/hooks/use-keyed-store.ts publish in a layout effect; Controlled value to undefined (stays controlled): packages/ui/src/hooks/use-controllable.ts:56 const isControlled = useControlledLatch(value) and :58 const currentValue = isControlled ? (value ?? undefined) : internalValue; Owner refuses a change, and a toggle that changes nothing: packages/ui/src/components/accordion/use-accordion-selection.ts:159 if (unchangedRef.current) return and :190 unchangedRef.current = next === null; Consumer preventDefault() on the header click: packages/ui/src/components/accordion/accordion-trigger.tsx:63 onClick={composeEventHandlers(onClick, toggle, { checkForDefaultPrevented: false })} (deliberate per CONVENTIONS §3.9); collapsible or disabled from true to false and back: packages/ui/src/components/accordion/use-accordion-selection.ts:197 [collapsible, setOpen, multiple], and packages/ui/src/components/accordion/accordion-item.tsx:49 }, [disabled, toggleValue, value]); Busy state: the unit has no busy state |

| Contract | Sentence | Result | Checked, claims, or reason |
| --- | --- | --- | --- |
| B01-1 | packages/ui/src/components/accordion/accordion-item.tsx:11 AccordionItemProps: Props for {@link AccordionItem}. | kept | props type taken by AccordionItem; item div |
| B01-2 | packages/ui/src/components/accordion/accordion-item.tsx:11 AccordionItemProps: The `<div>` of the item takes the rest. | kept | rest spread on item div; consumer props, data-slot |
| B01-3 | packages/ui/src/components/accordion/accordion-item.tsx:13 AccordionItemProps.value: Stable key identifying this section within the parent's open set. | kept | keyed store read by value; item, trigger, panel |
| B01-4 | packages/ui/src/components/accordion/accordion-item.tsx:16 AccordionItemProps.disabled: Prevents toggling, and removes the trigger from the Tab sequence and from arrow-key navigation. | broken | B01-C08 |
| B01-5 | packages/ui/src/components/accordion/accordion-item.tsx:18 AccordionItemProps.disabled: @defaultValue false | kept | destructure default false; item, trigger |
| B01-6 | packages/ui/src/components/accordion/accordion-item.tsx:25 AccordionItem: A single accordion section. | kept | item div wraps trigger and panel |
| B01-7 | packages/ui/src/components/accordion/accordion-item.tsx:25 AccordionItem: Registers its open state under `value` with the enclosing {@link Accordion} and provides the trigger/panel a11y wiring to its descendants via {@link useAccordionItem}. | kept | keyed subscription and item context; trigger, panel |
| B01-8 | packages/ui/src/components/accordion/accordion-item.tsx:27 AccordionItem: The item stamps `data-open` while it is open, and `data-disabled` while it is disabled. | kept | dataAttr after spread; item div open, closed, disabled |
| B01-9 | packages/ui/src/components/accordion/accordion-panel.tsx:13 AccordionPanelProps: Props for {@link AccordionPanel}. | kept | props type taken by AccordionPanel |
| B01-10 | packages/ui/src/components/accordion/accordion-panel.tsx:13 AccordionPanelProps: The animated `<div>` of the panel takes the rest, except the keys that Motion gives a meaning of its own. | kept | rest on animated div, Motion keys omitted; active, held |
| B01-11 | packages/ui/src/components/accordion/accordion-panel.tsx:24 AccordionPanel: Collapsible region revealed by its {@link AccordionTrigger}. | kept | panel labelled by trigger id; region on, off |
| B01-12 | packages/ui/src/components/accordion/accordion-panel.tsx:24 AccordionPanel: Animates height/opacity via `AnimatePresence`, honoring reduced-motion. | broken | B01-C02 |
| B01-13 | packages/ui/src/components/accordion/accordion-panel.tsx:28 AccordionPanel: Carries `role="region"`, named by its header button, unless the accordion sets `region={false}`. | kept | role and labelledby spread; region true, false; active, held |
| B01-14 | packages/ui/src/components/accordion/accordion-panel.tsx:29 AccordionPanel: `className` lands on the inner body element, not the animated wrapper. | kept | className on body div; active, held |
| B01-15 | packages/ui/src/components/accordion/accordion-panel.tsx:30 AccordionPanel: The other props land on the wrapper, which stamps `data-open` while the section is open. | kept | dataAttr after rest on wrapper; open, exiting, held closed |
| B01-16 | packages/ui/src/components/accordion/accordion-panel.tsx:33 AccordionPanel: The panel adds nothing to the intrinsic width of the accordion. | kept | inline-size containment on panel; each variant |
| B01-17 | packages/ui/src/components/accordion/accordion-panel.tsx:33 AccordionPanel: In a host that fits its content, such as a popover, the accordion thus keeps one width while a section opens. | kept | inline-size containment; fitting host, open and close |
| B01-18 | packages/ui/src/components/accordion/accordion-panel.tsx:35 AccordionPanel: The panel text wraps at that width. | kept | containment sets wrap width; body text |
| B01-19 | packages/ui/src/components/accordion/accordion-panel.tsx:35 AccordionPanel: Content that cannot wrap, such as a wide table, needs a width on the accordion. | untestable | advice to the consumer |
| B01-20 | packages/ui/src/components/accordion/accordion-panel.tsx:38 AccordionPanel: The panel clips its content only while its height moves. | kept | clip preset with transitionEnd; open, close, mounted open |
| B01-21 | packages/ui/src/components/accordion/accordion-panel.tsx:38 AccordionPanel: At rest, a focus ring or a shadow at the edge of the content shows in full. | broken | B01-C01 |
| B01-22 | packages/ui/src/components/accordion/accordion-panel.tsx:41 AccordionPanel: Under the accordion's default `mount="active"` the panel is mounted only while open, so reopening resets its state. | broken | B01-C03 |
| B01-23 | packages/ui/src/components/accordion/accordion-panel.tsx:42 AccordionPanel: `always` and `lazy` instead hold it in `<Activity mode="hidden">`, with state preserved and effects torn down. | kept | hidden Activity hold; lazy, always, closed |
| B01-24 | packages/ui/src/components/accordion/accordion-panel.tsx:43 AccordionPanel: There it animates between its open and closed states in place, and drops into the hold once the closing height transition lands. | kept | deferred hold rests on landing; lazy, always, close |
| B01-25 | packages/ui/src/components/accordion/accordion-skeleton.tsx:6 AccordionSkeletonProps: Props for {@link AccordionSkeleton}: the item count and the `variant` of the accordion. | kept | variant type plus items; skeleton root |
| B01-26 | packages/ui/src/components/accordion/accordion-skeleton.tsx:9 AccordionSkeletonProps.items: Collapsed item headers to render. | kept | item count loop; skeleton items |
| B01-27 | packages/ui/src/components/accordion/accordion-skeleton.tsx:10 AccordionSkeletonProps.items: @defaultValue 3 | kept | destructure default 3; skeleton |
| B01-28 | packages/ui/src/components/accordion/accordion-skeleton.tsx:17 AccordionSkeleton: A placeholder for an Accordion while it loads. | kept | static placeholder composition; root, items |
| B01-29 | packages/ui/src/components/accordion/accordion-skeleton.tsx:17 AccordionSkeleton: It shows `items` collapsed items in the chrome of the `variant`, each with a label line and an indicator square in the box of an `AccordionTrigger`. | kept | kata base, item, header, kokkaku; each variant |
| B01-30 | packages/ui/src/components/accordion/accordion-skeleton.tsx:19 AccordionSkeleton: Keyed off the item count, so it does not use the size-driven `createSkeleton` factory. | kept | hand-written count loop; no factory |
| B01-31 | packages/ui/src/components/accordion/accordion-skeleton.tsx:22 AccordionSkeleton: Static leaf: renders in React Server Components. | kept | no directive, hooks, or context; skeleton, Placeholder |
| B01-32 | packages/ui/src/components/accordion/accordion-skeleton.tsx:22 AccordionSkeleton: The header box follows the nearest density scope, as the box of the trigger does. | kept | shared header stepped padding and gap; xs to xl |
| B01-33 | packages/ui/src/components/accordion/accordion-skeleton.tsx:23 AccordionSkeleton: The indicator follows the nearest density scope, as the chevron of the trigger does. | kept | icon base ramp as Icon kata; xs to xl |
| B01-34 | packages/ui/src/components/accordion/accordion-trigger.tsx:12 AccordionTriggerProps: Props for {@link AccordionTrigger}. | kept | props type taken by AccordionTrigger |
| B01-35 | packages/ui/src/components/accordion/accordion-trigger.tsx:12 AccordionTriggerProps: The item owns `disabled`, so the trigger takes no `disabled` of its own: set it on the {@link AccordionItem}. | kept | disabled omitted; item flag reaches button |
| B01-36 | packages/ui/src/components/accordion/accordion-trigger.tsx:17 AccordionTriggerProps.level: Heading level (1-6) of the element wrapping the trigger button. | kept | HeadingLevel renders heading element; levels 1 to 6 |
| B01-37 | packages/ui/src/components/accordion/accordion-trigger.tsx:17 AccordionTriggerProps.level: The WAI-ARIA accordion pattern requires each header button to sit inside a heading. | kept | heading wraps button; default and explicit level |
| B01-38 | packages/ui/src/components/accordion/accordion-trigger.tsx:20 AccordionTriggerProps.level: @defaultValue 3 | kept | destructure default 3 |
| B01-39 | packages/ui/src/components/accordion/accordion-trigger.tsx:26 AccordionTrigger: Header button that toggles its {@link AccordionItem}. | kept | click composes item toggle; enabled, disabled, held |
| B01-40 | packages/ui/src/components/accordion/accordion-trigger.tsx:26 AccordionTrigger: Wraps itself in an `h{level}` element and renders a rotating chevron indicator, per the WAI-ARIA accordion pattern. | kept | heading element and rotating Icon; open, closed |
| B01-41 | packages/ui/src/components/accordion/accordion-trigger.tsx:28 AccordionTrigger: Is a Tab stop, and takes part in the parent's arrow-key navigation. | kept | native button and root roving handler; enabled, nested |
| B01-42 | packages/ui/src/components/accordion/accordion-trigger.tsx:29 AccordionTrigger: The button stamps `data-open` and `data-disabled` as its item does. | kept | dataAttr after spread on button; open, disabled |
| B01-43 | packages/ui/src/components/accordion/accordion.tsx:29 AccordionProps: Props for {@link Accordion}. | kept | props type taken by Accordion |
| B01-44 | packages/ui/src/components/accordion/accordion.tsx:29 AccordionProps: The `type` discriminant selects single- vs multiple-open semantics and the matching `value`/`defaultValue`/`onValueChange` shapes. | kept | discriminated union of single and multiple props |
| B01-45 | packages/ui/src/components/accordion/accordion.tsx:37 AccordionProps.mount: How item panels are held while closed. | kept | mount read by panel hold; active, lazy, always |
| B01-46 | packages/ui/src/components/accordion/accordion.tsx:40 AccordionProps.mount: Defaults to `active`: a closed panel is unmounted, so reopening it resets whatever state it held. | kept | default active; presence unmounts closed panel |
| B01-47 | packages/ui/src/components/accordion/accordion.tsx:41 AccordionProps.mount: `always` mounts every panel up front and `lazy` mounts each on its first open. | kept | hold presence rule; always, lazy first open |
| B01-48 | packages/ui/src/components/accordion/accordion.tsx:42 AccordionProps.mount: Either way a closed panel then rests in `<Activity mode="hidden">` with its state preserved and effects torn down. | kept | hidden Activity hold; lazy, always, closed |
| B01-49 | packages/ui/src/components/accordion/accordion.tsx:44 AccordionProps.mount: Prefer `lazy` over `always` for a long accordion: `always` pays every panel's first render before any of them is opened. | untestable | advice to the consumer |
| B01-50 | packages/ui/src/components/accordion/accordion.tsx:47 AccordionProps.mount: @defaultValue 'active' | kept | destructure default active |
| B01-51 | packages/ui/src/components/accordion/accordion.tsx:51 AccordionProps.region: Makes each open panel a `region` landmark, named by its header button. | kept | region role on panel when region true |
| B01-52 | packages/ui/src/components/accordion/accordion.tsx:54 AccordionProps.region: A region helps a short accordion, where the panels are the main parts of the page. | untestable | advice to the consumer |
| B01-53 | packages/ui/src/components/accordion/accordion.tsx:55 AccordionProps.region: Each panel adds one landmark, so set it to `false` for an accordion of more than about six panels, or for one inside a page that has its own landmarks for these parts. | untestable | advice to the consumer |
| B01-54 | packages/ui/src/components/accordion/accordion.tsx:57 AccordionProps.region: The panels then have no role and no name, and the header buttons keep their `aria-controls`. | kept | panel keeps id only; trigger controls; region false |
| B01-55 | packages/ui/src/components/accordion/accordion.tsx:60 AccordionProps.region: @defaultValue true | kept | destructure default true |
| B01-56 | packages/ui/src/components/accordion/accordion.tsx:64 AccordionProps.onOpenComplete: Fires when a section has finished opening and is at rest, with the `value` of the section that landed. | kept | arrival gate on animate identity; active, held |
| B01-57 | packages/ui/src/components/accordion/accordion.tsx:67 AccordionProps.onOpenComplete: A state change is not an arrival: `onValueChange` reports the flip, and the panel is still growing when it does. | kept | change reported in setter, arrival on landing |
| B01-58 | packages/ui/src/components/accordion/accordion.tsx:68 AccordionProps.onOpenComplete: Use this to focus, measure, or start work that needs the section at its settled height. | untestable | advice to the consumer |
| B01-59 | packages/ui/src/components/accordion/accordion.tsx:69 AccordionProps.onOpenComplete: Never fires for a close, and never for a section that mounts already open. | kept | exit identity gate, initial false; active, held mounted open |
| B01-60 | packages/ui/src/components/accordion/accordion.tsx:70 AccordionProps.onOpenComplete: A `type='single'` swap therefore reports only the section that opened, not the one it replaced. | kept | definition identity gate; single swap |
| B01-61 | packages/ui/src/components/accordion/accordion.tsx:80 Accordion: Vertically stacked set of collapsible sections. | kept | flex column root; each variant |
| B01-62 | packages/ui/src/components/accordion/accordion.tsx:80 Accordion: `type='single'` keeps at most one open (optionally `collapsible` to none); `type='multiple'` allows any number. | kept | next-set single, multiple, collapsible branches |
| B01-63 | packages/ui/src/components/accordion/accordion.tsx:82 Accordion: Controlled via `value`/`onValueChange` or uncontrolled. | kept | controllable latch; controlled, uncontrolled, refused change |
| B01-64 | packages/ui/src/components/accordion/accordion.tsx:82 Accordion: `variant` defaults to `'separated'`. | kept | context default and kata defaults; root, items |
| B01-65 | packages/ui/src/components/accordion/accordion.tsx:86 Accordion: Each enabled header button is a Tab stop. | kept | native buttons, no tabindex ownership; enabled, disabled |
| B01-66 | packages/ui/src/components/accordion/accordion.tsx:86 Accordion: Arrow keys also move focus between enabled header buttons, and skip disabled ones. | broken | B01-C05 |
| B01-67 | packages/ui/src/components/accordion/accordion.tsx:87 Accordion: The container carries no ARIA role, per the WAI-ARIA accordion pattern. | kept | root div sets no role |
| B01-68 | packages/ui/src/components/accordion/context.ts:14 AccordionContextValue.region: Whether each open panel is a named `region` landmark. | kept | region flag from root prop; context |
| B01-69 | packages/ui/src/components/accordion/context.ts:16 AccordionContextValue.openStore: Whether each value is open. | kept | keyed store of open set; item subscription |
| B01-70 | packages/ui/src/components/accordion/context.ts:16 AccordionContextValue.openStore: An item subscribes to its own value. | kept | keyed value read per item value |
| B01-71 | packages/ui/src/components/accordion/context.ts:19 AccordionContextValue.collapsible: Whether a toggle can close an open section. | kept | collapsible flag from selection; single, multiple |
| B01-72 | packages/ui/src/components/accordion/context.ts:21 AccordionContextValue.onOpenComplete: The root's arrival callback, raised by the section panel that owns the motion. | kept | stable event through context to panel |
| B01-73 | packages/ui/src/components/accordion/context.ts:23 AccordionContextValue.onTriggerKeyDown: The arrow-key navigation of the root, which each header button runs. | kept | roving handler in context, composed on trigger |
| B01-74 | packages/ui/src/components/accordion/context.ts:40 AccordionItemContextValue.triggerProps: The ARIA props of the header button: its `id` and `aria-expanded`. | kept | disclosure trigger props with expanded |
| B01-75 | packages/ui/src/components/accordion/context.ts:40 AccordionItemContextValue.triggerProps: The `aria-controls` names the panel only while the panel is in the DOM. | kept | controls gated on open or every panel; each mount |
| B01-76 | packages/ui/src/components/accordion/context.ts:41 AccordionItemContextValue.triggerProps: The `aria-disabled` marks an open section that a toggle cannot close. | kept | open and not collapsible flag; held single, multiple |
| B01-77 | packages/ui/src/components/accordion/context.ts:49 AccordionItemContext: Reads the enclosing {@link AccordionItem} state: its `value`, its open flag and `toggle`, its `disabled` flag, and the a11y `triggerProps`/`panelProps` wiring. | kept | item context memo with each field |
| B01-78 | packages/ui/src/components/accordion/context.ts:53 AccordionItemContext: Call it inside `<AccordionItem>`; it throws outside one. | kept | missing-provider throw of context factory |
| B01-79 | packages/ui/src/components/accordion/context.ts:53 AccordionItemContext: `<AccordionTrigger>` and `<AccordionPanel>` use it. | kept | trigger and panel read item context |
| B01-80 | packages/ui/src/components/accordion/context.ts:54 AccordionItemContext: Use it to make a custom trigger or panel. | broken | B01-C09 B01-C10 |
| B01-81 | packages/ui/src/components/accordion/use-accordion-selection.ts:14 CollapsibleSingle.collapsible: Lets a toggle close the open section, so that none is open. | kept | next-set empties on collapsible toggle |
| B01-82 | packages/ui/src/components/accordion/use-accordion-selection.ts:14 CollapsibleSingle.collapsible: `false` requires a `value` or a `defaultValue`, so that a section is open from the start. | kept | held type requires value or defaultValue |
| B01-83 | packages/ui/src/components/accordion/use-accordion-selection.ts:18 CollapsibleSingle.collapsible: With `false`, one section stays open: a toggle of the open section does nothing, and a toggle of another section moves the open section to it. | kept | next-set null and swap branches |
| B01-84 | packages/ui/src/components/accordion/use-accordion-selection.ts:21 CollapsibleSingle.collapsible: @defaultValue true | kept | collapsible nullish default true |
| B01-85 | packages/ui/src/components/accordion/use-accordion-selection.ts:27 CollapsibleSingle.onValueChange: Fires when the open sections change: a single accordion gives the open value, or `null` for none, and a multiple accordion gives the open values. | kept | report gives first value or null, or array |
| B01-86 | packages/ui/src/components/accordion/use-accordion-selection.ts:29 CollapsibleSingle.onValueChange: A held accordion never closes to none, so it never fires with `null`. | kept | held set never empties; open toggle changes nothing |
| B01-87 | packages/ui/src/components/accordion/use-accordion-selection.ts:55 SingleProps.type: The open mode. | kept | type prop discriminates mode |
| B01-88 | packages/ui/src/components/accordion/use-accordion-selection.ts:55 SingleProps.type: Single mode keeps one section open at most. | kept | single branch keeps one value |
| B01-89 | packages/ui/src/components/accordion/use-accordion-selection.ts:55 SingleProps.type: @defaultValue 'single' | kept | only multiple compared; omitted type is single |
| B01-90 | packages/ui/src/components/accordion/use-accordion-selection.ts:79 AccordionSelection: The open-set query/command surface {@link Accordion} shares via context. | kept | selection returns store, toggle, collapsible |
| B01-91 | packages/ui/src/components/accordion/use-accordion-selection.ts:83 AccordionSelection.toggle: Toggles a value. | kept | toggle runs next-set through setter |
| B01-92 | packages/ui/src/components/accordion/use-accordion-selection.ts:83 AccordionSelection.toggle: It keeps its identity across renders. | kept | memoized callback on stable setter, mode, collapsible |
| B01-93 | packages/ui/src/components/accordion/use-accordion-selection.ts:86 AccordionSelection.collapsible: Only a single accordion with `collapsible={false}` holds its open section. | kept | multiple or collapsible nullish true |
| B01-94 | packages/ui/src/recipes/kata/accordion.ts:88 AccordionVariants: Recipe variant props for {@link Accordion}: the styling axes its kata exposes (`variant`), for consumers composing custom slots. | broken | B01-C12 |
| B01-95 | packages/ui/src/recipes/kata/accordion.ts:91 AccordionVariants.variant: How the items stand apart: as separate boxes, in one outlined box, or as plain rows with dividers. | kept | three variant class sets; separated, outline, plain |
| B01-96 | packages/ui/src/recipes/kata/accordion.ts:93 AccordionVariants.variant: @defaultValue 'separated' | kept | kata defaults separated; root, skeleton |
| B01-97 | packages/ui/src/recipes/kata/accordion.ts:97 AccordionItemVariants: Recipe variant props for an {@link Accordion} item: its styling axes (`variant`), for consumers composing custom slots. | broken | B01-C11 |
| B01-98 | packages/ui/src/recipes/kata/accordion.ts:99 AccordionItemVariants.variant: The style of the item, which matches the `variant` of its accordion. | kept | item reads root variant from context |
| B01-99 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:2 (module): Kokkaku skeleton: accordion. | untestable | module heading |
| B01-100 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:2 (module): One label line and one indicator square per collapsed item header. | kept | label and indicator per item; skeleton |
| B01-101 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:3 (module): The item count comes from the composing skeleton. | kept | items prop of the skeleton |
| B01-102 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:5 (module): The label has the line height of the text of the header at each step. | kept | row ramp equals text line height; xs to xl |
| B01-103 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:5 (module): The indicator takes `shaku.icon.base`, as the chevron Icon of a real header does. | kept | icon base ramp; Icon kata base |
| B01-104 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:7 (module): The padding and the gap come from the box of the real header. | kept | skeleton header uses kata header box |
| B01-105 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:7 (module): The label width is a default, and the line does not go wider than the header. | kept | full max width and shrinking label; narrow header |
| B01-106 | packages/ui/src/recipes/kiso/kokkaku/accordion.ts:10 (module): Layer: kiso · Concern: skeleton form · Unit: accordion | untestable | layer tag |

## Root-cause groups

- M1: The accordion item does not move the focus when a route makes its focused element unfocusable: a header that becomes disabled, or a panel that closes and goes inert with the focus in it.
  Members: B01-C06, B01-C07.

## Recommended resolution

### S1
- Change: In AccordionItem, keep the focus inside the accordion when the item takes it away.
  When `open` goes from true to false while `document.activeElement` is inside the panel of the item, focus the header button (through `focusFromInput`) before the panel goes inert.
  When `disabled` goes from false to true while the header button has the focus, move the focus to the next enabled header of the root, as Q1 recommends.
  Use `focusDropped` (primitives/focus/focus-dropped.ts) or a containment check so that a focus that the user moved elsewhere stays there.
  Add jsdom tests for both routes.
- Rows closed: B01-C06, B01-C07
- Files: `packages/ui/src/components/accordion/accordion-item.tsx`, `packages/ui/src/components/accordion/accordion-panel.tsx`, `packages/ui/src/__tests__/components/accordion.test.tsx`
- Order: Second: both members are low with reach none, and they come after the fixes at the floor; it is first among the correctness steps because it covers two findings.
- Depends on: none
- Gate: Q1
- Test seam: Synchronous in jsdom.
  Render a controlled Accordion, focus an input in the open panel, rerender with `value={null}`, and assert that `document.activeElement` is the header button.
  Focus a header, rerender its item with `disabled`, and assert where the focus goes.
  No floating-ui, pdfjs, fetch, or virtualization is involved.

### S2
- Change: Leave hidden headers out of the arrow keys.
  Under the recommended answer of Q2, filter the reachable items of useA11yRoving in focus mode by `el.checkVisibility?.() ?? true`, as `rowControls` does at use-a11y-roving.ts:73, and update the TRIGGER_SELECTOR comment of accordion.tsx, which says that a hidden button stops the arrow keys.
  Add an accordion test with a hidden item between two headers.
- Rows closed: B01-C05
- Files: `packages/ui/src/hooks/a11y/use-a11y-roving.ts`, `packages/ui/src/components/accordion/accordion.tsx`, `packages/ui/src/__tests__/browser/accordion-nested.test.tsx`
- Order: Third: low with reach none; it touches a shared hook, so it goes after the accordion-only step.
- Depends on: none
- Gate: Q2
- Test seam: jsdom does not compute `checkVisibility` from layout, so the roving-hook answer needs a browser test (the accordion-nested browser suite already drives the arrow keys).
  Under the selector-only answer, a jsdom test can render an item with the `hidden` attribute, press ArrowDown on the header before it, and assert that the header after it has the focus.

### S3
- Change: Make the panel wiring of useAccordionItem whole, as the trigger wiring is.
  Move the region decision from AccordionPanel into AccordionItem, so that the item context's `panelProps` is `{ ...panelProps, role: 'region' }` when `region` is on and `{ id }` when it is off, and AccordionPanel spreads it as it is.
  Then narrow the useAccordionItem TSDoc: a custom panel takes the role and the name from `panelProps`, but the `mount` policy, the motion, and `onOpenComplete` belong to AccordionPanel, so a custom panel renders its content inside an AccordionPanel when it needs them.
- Rows closed: B01-C10
- Files: `packages/ui/src/components/accordion/accordion-item.tsx`, `packages/ui/src/components/accordion/accordion-panel.tsx`, `packages/ui/src/components/accordion/context.ts`, `packages/ui/src/__tests__/components/accordion.test.tsx`
- Order: Fourth: low with reach none, and no consumer builds a custom panel.
- Depends on: none
- Gate: Q3
- Test seam: Synchronous in jsdom: render a custom panel that spreads `panelProps` under `region` true and false, and assert the role and the attributes.

## Open questions

### Q1
- Question: Where does the focus go when the item of the focused header becomes disabled?
- Axes: (a) The next enabled header of the root, wrapping at the end: the user stays in the arrow sequence, and the change is in accordion-item.tsx only.
  (b) The previous enabled header: the same files, but the focus moves against the reading order.
  (c) Keep the header focusable while disabled, with `aria-disabled` in place of native `disabled`: no focus moves, but AccordionItemProps.disabled ("removes the trigger from the Tab sequence") and the trigger kata (`disabled.base`, `aria-disabled:enabled:cursor-default`) change too, so the files add packages/ui/src/components/accordion/accordion-trigger.tsx and packages/ui/src/recipes/kata/accordion.ts.
  (d) Leave it and document the loss in the TSDoc of `disabled`: no behavior change, and B01-C06 stays open as a documented limit.
- Recommended: (a), because it keeps the focus on an operable header in the same widget and leaves the documented Tab rule of `disabled` as it is.
- Answer: "Fix all four as recommended" (Charlie, decision card, 2026-12-06).

### Q2
- Question: Where does the accordion leave hidden headers out of the arrow keys?
- Axes: (a) In useA11yRoving: filter the focus-mode items by `checkVisibility`.
  It covers the `hidden` attribute and a `hidden` class, and every roving container gains the skip; it changes a shared hook (use-a11y-roving.ts, plus a browser test).
  (b) In the accordion only: add `:not([data-slot="accordion-item"][hidden] *)` to TRIGGER_SELECTOR.
  It covers the `hidden` attribute only, not a class or a style; the files are accordion.tsx and a jsdom test.
  (c) Document that an item must be removed, not hidden: no code change, and the TSDoc of AccordionItemProps says so.
- Recommended: (a), because a display:none item stops the arrow keys of any roving container in the same way, and the hook already uses the same visibility filter for row controls.
- Answer: "Fix all four as recommended" (Charlie, decision card, 2026-12-06).

### Q3
- Question: How much of the root's panel behavior does useAccordionItem give a custom panel?
- Axes: (a) The role and the name only: resolve `region` into `panelProps` in the item, and narrow the TSDoc for `mount` and `onOpenComplete` (accordion-item.tsx, accordion-panel.tsx, context.ts).
  (b) All of it: also give the mount hold and an arrival report through the item context, which makes the motion and the hold of AccordionPanel public surface (adds primitives/mount types to the context type).
  (c) None: narrow the TSDoc to say that a custom panel must render inside AccordionPanel (context.ts only).
- Recommended: (a), because the role and the name are a11y wiring that the hook says it gives, while the hold and the arrival belong to the motion of AccordionPanel.
- Answer: "Fix all four as recommended" (Charlie, decision card, 2026-12-06).

## Ruled out

- B01-C01: packages/ui/src/components/accordion/accordion-panel.tsx:40-42 "The `separated` item and the `outline` root clip at their rounded border.
  A ring or a shadow that goes past the body padding is cut there."
- B01-C02: node_modules/.pnpm/motion-dom@14.14.0/node_modules/motion-dom/dist/cjs/index.js:5701-5702 "value.run(animateMotionValue(key, value, valueTarget, shouldReduceMotion && positionalKeys.has(key) ? { type: false }" with index.js:5558 "\"height\"," in positionalKeys
- B01-C03: packages/ui/src/components/accordion/accordion-panel.tsx:47-48 "Under each policy it animates between its open and closed states in place, and unmounts or drops into the hold once the closing height transition lands."
- B01-C04: packages/ui/src/components/accordion/accordion-panel.tsx:74-77 "// No selector of the library reads this anchor, so it comes before the // spread, and a wrapper can replace it (CONVENTIONS.md §3.9). data-slot=\"accordion-panel\" {...props}"
- B01-C08: packages/ui/src/components/accordion/accordion-item.tsx:57 "if (!disabled) toggleValue(value)", with accordion.tsx:80-81 "A single accordion keeps at most one open"
- B01-C09: packages/ui/src/components/accordion/accordion-item.tsx:76-77 "'data-slot': 'accordion-trigger' as const, onKeyDown: onTriggerKeyDown,"
- B01-C11: packages/ui/docs/RECIPES.md:47 "`VariantProps` *(type)* | Extracts the prop shape from a recipe or a kata; used to type the consumer-facing `<Name>Variants` export."
- B01-C12: packages/ui/src/recipes/kata/README.md:50 "Type exports sit alongside, derived from the concrete result: `type FooVariants = VariantProps<typeof k>`."
- B01-C13: packages/ui/src/recipes/kiso/kasane/rounded.ts:2-4 "Kasane rounded: named-radius pass-through to Tailwind's named radius scale; `rounded.lg` → `rounded-lg`.
  The stepped radius ramps are in `dan.radius`."
- B01-C06: Part dropped from the wrong result: "the next Tab starts from the top of the page".
  No code in the unit sets the sequential focus start point, which the browser keeps; only the loss of the focus to the body is traced (packages/ui/src/primitives/focus/focus-dropped.ts:4).

## Surfaced, not judged

- `packages/ui/src/components/accordion/index.ts`: Line 1 re-exports `AccordionItemVariants`.
  AccordionItem has no `variant` prop (it reads the variant from context), and a search of apps and packages finds no importer other than the barrel.
  This is dead surface on the polish list (rubric §6.3).
  (verifier)
- `packages/ui/src/components/accordion/accordion-item.tsx`: `triggerProps` (lines 72-79) does not carry `disabled`.
  A custom header that spreads it on a disabled item stays a Tab stop, and TRIGGER_SELECTOR (`:not(:disabled)`) keeps it in the arrow keys, unless the consumer also reads `disabled`. context.ts:66-68 says that such a header takes part in the arrow keys "as an `<AccordionTrigger>` does", and AccordionTrigger leaves the arrow keys when disabled.
  (verifier)
- `packages/ui/src/hooks/a11y/use-a11y-roving.ts`: `reachableItems` (lines 97-98) filters inert items only, not display:none items.
  Any focus-mode roving container with a hidden item stops its arrow keys there, which B01-C05 shows for the accordion.
  This is a seam across components.
  (verifier)
- `packages/ui/src/primitives/motion/motion-root.tsx`: The TSDoc at lines 61-63 says that under reduced motion "transform-based animations (translate, rotate, scale, skew) are skipped while opacity / fade still plays".
  The resolved motion-dom 14.14.0 also lands width, height, top, left, right, and bottom at once (`positionalKeys`, motion-dom dist/cjs/index.js:5556-5563), so the TSDoc understates what is skipped.
  (verifier)
- `packages/ui/src/primitives/current/current-content.tsx`: `CurrentContent` (the panels of Tabs and Nav) swaps a panel out through `MountHold` with no focus return.
  A control in a panel that switches the current value can drop the focus to the body, as B01-C07 did.
  It is a tab pattern, not a disclosure, so its target needs its own decision.
  (fix session, #4817)
- `packages/ui/src/hooks/a11y/use-a11y-roving.ts`: the Tab-stop seat (`normalize`) filters only `inert` items, not items that are not rendered.
  With `activeSelector`, the stop can rest on a `display: none` item, such as a `Sidebar` `[aria-current]` item in a closed section that is held hidden, and Tab then skips the nav.
  (fix session, #4819)
