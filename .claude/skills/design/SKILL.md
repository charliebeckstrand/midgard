---
name: design
description: Plan a new feature or a change of design with a team of agents, before you write code. `surveyor` maps the scope, `architect` plans the structure, `engineer` sizes the surface, and `architect` draws the result for the assent of the person (CLAUDE.md §3.2).
argument-hint: <goal> [area, such as packages/ui/src/components/tabs]
---

# Design

Plan a change with a team of agents, so that each agent covers one area and no agent models the whole change.
The main session runs the steps, because an agent cannot start an agent.
Each agent can also work alone, as its file says.

## 1. Team

| Agent | Area | Mode in this skill |
| --- | --- | --- |
| [`surveyor`](../../agents/surveyor.md) | Scope: the units, consumers, exports, contracts, rules, and tests that the change reaches | survey |
| [`architect`](../../agents/architect.md) | Structure: the parts, their place, the units that they extend, and the flows | `plan`, then `draw` |
| [`engineer`](../../agents/engineer.md) | Surface: the smallest props, parameters, exports, and types of each part | `plan` |
| [`sculptor`](../../agents/sculptor.md) | Excess in the diff, after the build | cut, at `workflow` §5.1 |

The [`assess`](../assess/SKILL.md) skill is an optional step before the team, a read of one area that is less broad than an [`audit`](../audit/SKILL.md).
Use it to find the opportunities of an area, or to check if a change is viable.
When the person names the area, start at `surveyor` (§3.2).

## 2. When to use

2.1 Use the team only for a change that has both structure and surface, or for a change of a kind that CLAUDE.md §3.2 lists.
A small change with one part does not need the team.

2.2 For one question, call one agent alone:

- a structure question, such as "which layer owns this state?", goes to `architect` (mode `consult`);
- a surface question, such as "does this prop need to exist?", goes to `engineer` (mode `consult`);
- a search, such as "does a unit already do this?", goes to `scout`.

## 3. Steps

3.1 Take the goal and the area from `$ARGUMENTS`.
When no area is clear, find it with [`scout`](../../agents/scout.md), or ask the person one question.
Make an output folder: in a project thread, `/mnt/project-files/designs/<topic>/`; elsewhere, a folder in the scratchpad.

3.2 Call `surveyor` with the goal, the area, and the paths to start from.
Save its report as `<out>/survey.md`.

3.3 Call `architect` on the `opus` model, with `plan` in the first line, the goal, the path of `survey.md`, and the declined items.
Save its report as `<out>/plan.md`.

3.4 Call `engineer` with `plan` in the first line, the goal, the paths of `survey.md` and `plan.md`, and the declined items.
Save its report as `<out>/surface.md`.

3.5 Merge the plan and the surface into one design, and decide each conflict (§4).
Check each consumer that `engineer` marked `expected`.
When you doubt that a new part is new, ask [`scout`](../../agents/scout.md) if a unit of the repository already does its work.
Answer each question of the two reports, or keep it for the person.
Save the design as `<out>/design.md`.

3.6 Call `architect` with `draw` in the first line, the design as text, its paths, and the output folder.
Fix each flaw that survives CLAUDE.md §1.5 in `design.md`.
When a fix changes the parts, call `architect` `plan` again one time, then `engineer` on the changed parts only, and merge again.
Do not go back a second time: give each flaw that remains to the person in §3.7.

3.7 Show the person the diagrams, each flaw and its fix, each conflict that §4 decided, and each open question.
Wait for assent before you write code (CLAUDE.md §3.2).

3.8 Build under the [`workflow`](../workflow/SKILL.md) skill.
At its §5.1, give `sculptor` the path of `design.md` as the approved design.

## 4. Conflicts

4.1 The main session decides each conflict between two reports.
An agent proposes, and does not decide.

4.2 The owner of the area wins, unless a written rule or a consumer line shows that its answer fails:

- A conflict about a part, its place, or the unit that it extends goes to `architect`.
- A conflict about a prop, a parameter, an export, or a type goes to `engineer`.
- A fact of the scope goes to `surveyor`, and a read of the code settles it.

4.3 When the evidence does not decide a conflict, show both answers to the person, with a recommendation.

## 5. Cost

The steps make four agent calls before the build, in sequence: `surveyor` and `architect` `draw` on Sonnet, and `architect` `plan` and `engineer` on Opus.
Each `scout` call of §3.1 or §3.5, and an `/assess` before the team, adds to that count.
The step back of §3.6 adds at most two calls.
Calls in sequence are not a fan-out under CLAUDE.md §3.4, so they need no assent.

---

**See also:** [`workflow`](../workflow/SKILL.md) · [`diagram`](../diagram/SKILL.md) · [`assess`](../assess/SKILL.md).
