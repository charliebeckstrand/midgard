---
name: rubric
description: Defines what a defect is, and how to grade one, for the audits and reviews of Midgard. It gives the claim form, the written rules that a claim can quote, reach, the lenses, the severity levels, the kinds, and the fix order. The sweeper, verifier, and reviewer agents preload it, and `/audit` and the rules of the `review` skill cite it.
user-invocable: false
---

# Rubric

This skill is the one definition of a defect for `/audit`, the `sweeper` and `verifier` agents, and a review by the [`review`](../review/rules.md) rules.
Each of them cites a section here, and none keeps its own copy.

## 1. Claim

1.1 A claim names five things:

| Part | What it holds |
| --- | --- |
| File | The file that holds the mechanism, not the file that shows the symptom. |
| Symbol | The export, the hook, or the function. |
| Trigger | An input that a caller of the code can supply. |
| Wrong result | An outcome that a user or a test can observe, or a written rule that the code breaks. |
| Contract | The quoted written rule that the code breaks (§2). |

1.2 Drop a claim that lacks one of the five parts.

1.3 This claim has the five parts:

| Part | Example |
| --- | --- |
| File | `packages/ui/src/primitives/focus/use-focus-panel-return.ts`, not the Accordion header that loses the focus. |
| Symbol | `useFocusPanelReturn` |
| Trigger | A consumer gives the panel a callback ref that changes on each render, and a later panel closes. |
| Wrong result | The close takes the focus from the header that the user moved it to. |
| Contract | "A focus that the user moved out of the panel stays where it is." (TSDoc of `useFocusPanelReturn`) |

1.4 This item is not a claim: "The panels of Tabs and Nav should also return the focus when they swap."
No written rule asks for it (§2.2), so it goes to the reader as an adjacent issue.

## 2. Written rules

2.1 A contract quotes one of these written rules:

- a TSDoc sentence or a comment of the code;
- a test;
- a type;
- an ARIA Authoring Practices pattern;
- a clause of [`CONVENTIONS.md`](../../../CONVENTIONS.md), in a rule file of `.claude/rules/conventions/`, or a section of a document of the package, such as [`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md);
- a rule of [`CLAUDE.md`](../../../CLAUDE.md), of [`STE.md`](../../../STE.md), or of the [`workflow`](../workflow/SKILL.md) skill;
- a scale token;
- the rule of a lens (§4);
- an entry of the polish list (§6.3).

2.2 A preference with no written rule is not a defect.

2.3 What Biome, the type check, or Knip catches is not a defect, such as style, names, and format.

2.4 A wish for a test, a document, or a refactor is not a defect, unless a written rule requires it, such as `workflow` §1.1 for a changed behavior.

2.5 A behavior that an intent source makes deliberate is not a defect.
An intent source is a TSDoc sentence, a comment, a test, a ruling of the reader, or a convention.

## 3. Reach

3.1 Reach tells where the trigger runs.
The caller names the consumer roots.

| Reach | Meaning |
| --- | --- |
| `shipped` | A consumer root that is not a test root runs the trigger. |
| `test-only` | Only a test root, or another test, runs the trigger. |
| `none` | No site runs the trigger. |

3.2 A shipped default is a consumer root.
It is the props and the wiring that a component applies when a consumer passes none, so it makes a trigger reachable with no consumer at all.

3.3 A test root, such as `packages/ui/src/__tests__`, shows that a shape can be built, not that it ships.

3.4 For a package with no list of roots, the consumer roots are the apps and the packages that import it.

## 4. Lenses

4.1 The lens set is fixed, so two passes at one commit ask the same questions.

| Lens | The rule | Applies when |
| --- | --- | --- |
| `keyboard` | A keyboard can do each action that a pointer can do. The focus order, the focus return, and the keys follow the ARIA pattern of the role. | The code renders an element that a user can focus or activate, or it handles a key event. |
| `touch` | A press, a drag, a long press, and a pinch work with a finger on a phone. A touch does not leave a result that only a hover can clear. | The code handles a pointer, touch, or drag event, or its layout changes at the `compact` size class. |
| `rtl` | In a right-to-left direction, the layout, the arrow keys, and the gestures mirror. | The code places, orders, or moves content on the inline axis: a start or end side, a horizontal arrow key, or a horizontal gesture. |
| `density` | Each density step sets the size and the gap of the code from the scale. No size is fixed outside the scale. | The code reads the density context, or it sets a size or a gap. |
| `motion` | Under reduced motion, the code does not animate a move or a scale, and it reaches the same end state. | The code animates, with Motion, a CSS transition, or a CSS animation. |
| `forced-colors` | Under forced colors, each state that a color shows stays visible: selected, checked, focused, disabled, and invalid. | The code shows a state with a color: selected, checked, current, focused, disabled, or invalid. |
| `first-paint` | The server render and the first paint show the final layout. Hydration moves no layout and logs no mismatch. | The layout depends on a client value: a measurement, a media query, storage, or a module that loads late. |
| `controlled` | A controlled component shows its `value` prop and reports each change. An uncontrolled component keeps its own state from `defaultValue`. | The code takes a state prop with a default prop, such as `value` and `defaultValue`, or `open` and `defaultOpen`. |
| `form-reset` | A reset of a `Form` or of a native form puts the component back to its default value and clears its own state. | The code holds a form value: it takes a `name`, or it reads the value of a `Form` field. |

4.2 A lens applies to a unit when the unit, or a `ui` part that it renders, meets the "Applies when" cell at the commit that you read.
A unit that renders a surface that animates gets `motion`, and a unit that renders a control that takes focus gets `keyboard`.

4.3 A lens is a checklist, not a limit.
A defect that no lens holds still gets a claim, with the lens `other`.
A broken contract with no visible result, and a stray from the scale or the conventions, also get a claim when a written rule names them (§2).

4.4 A lens holds only when each of its paths holds.
Trace each path that the code has:

| Lens | The paths |
| --- | --- |
| `keyboard` | Each key that the ARIA pattern of the role names, also with Ctrl, Meta, or Alt held, which a handler leaves to the browser (`CONVENTIONS.md` §3.10). The focus after each route that closes, disables, hides, or removes the focused element. A key that the code and an enclosing overlay both handle, such as Escape in a `Dialog`. Item selectors and roving scope when an instance holds another instance. |
| `touch` | One finger, two fingers, and a pen. A gesture that the browser cancels (`pointercancel`). The `touch-action` value against each gesture that the code handles. A touch on a control that a press makes disabled or removes. |
| `rtl` | Each start or end side, each horizontal arrow key, and each horizontal gesture. |
| `density` | Each step from `xs` to `xl`, the end steps too, and each size and gap that the code sets, its separators and its gaps between items too. |
| `motion` | Each open, close, and move, with reduced motion on and off. A close that starts while an open runs. |
| `forced-colors` | Each state of the rule, alone and together with focus. |
| `first-paint` | The server render, hydration, and each event that comes before hydration, such as an image that loads or fails. |
| `controlled` | Each prop change while the component is open, disabled, or busy. An event that a consumer cancels with `preventDefault()`. A prop that goes from `true` to `false` and back. |
| `form-reset` | A reset of a `Form` and of a native form, with the default value set and not set. |

## 5. Severity

5.1 The levels have fixed definitions, so two passes at one commit give the same level:

- `high`: a shipped surface loses or corrupts data, throws, traps the focus, or blocks a task that the user cannot do another way.
- `medium`: a shipped surface shows a wrong result, or fails an interaction that a user meets in normal use, and the user can recover.
- `low`: the defect heals itself, or it has no visible result, such as an extra render or a redundant key.
  Each defect with reach `test-only` or `none` is also `low`.

5.2 Each severity comes with the reach of its defect (§3) and one sentence of reason that names the user cost.

5.3 The floor of a `unit` audit is `medium`.
The fixes at the floor come first.
A defect at `low` is fixed after them, or the reader declines it.
When a defect matches one that the reader declined before, it is `low`, whatever §5.1 gives.

## 6. Kinds

6.1 Give each defect the first kind in this table that applies to it:

| Kind | Meaning |
| --- | --- |
| `bug` | A user meets a wrong result, a failure, or a loss: on the screen, with a keyboard or a pointer, through assistive technology, or in the data. Each defect at `high` or `medium` is a `bug`. |
| `correctness` | The code breaks its contract, and no user meets a wrong result. A stray on the polish list (§6.3) is `polish`, not `correctness`. Examples are a wrong ARIA attribute, a type that admits a value the code rejects, a TSDoc sentence that the code does not keep, and an extra render. |
| `polish` | The behavior is correct, but the code strays from the scale or the conventions (§6.3). |

6.2 A defect with reach `test-only` or `none` is `correctness` at most: `bug` needs reach `shipped`.

6.3 The polish list:

- a size or a gap outside the scale;
- a motion that does not match its family;
- a stray from a section of `CONVENTIONS.md`;
- a text that breaks `STE.md`;
- dead surface: a public export that nothing in the consumer roots or the area imports.

## 7. Order

7.1 Fix the defects in the order of their kind: `bug`, `correctness`, then `polish`.

7.2 In one kind, put the higher severity first, then the wider reach (`shipped`, `test-only`, then `none`), and then the defect that more users meet.
