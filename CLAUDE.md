# CLAUDE.md

The repository rules outrank a skill.
When a skill disagrees with this file, [CONVENTIONS.md](CONVENTIONS.md), [STE.md](STE.md), or a gate, follow the repository.

## 1. Conduct

1.1 Extend before inventing; add abstractions only at distinct boundaries.
When a second component needs a behavior that one component holds, follow [CONVENTIONS.md](CONVENTIONS.md) §3.10.

1.2 Solve only the stated problem; surface adjacent issues.
Name each adjacent issue in your reply, and in the description of the pull request, outside its `## Review` section.

1.3 Flag irreversible actions; perform only on instruction.

1.4 Fix the cause of a bug in each place that it reaches, with one rule and the simplest change.
Do not hide a symptom with a heuristic, a special case, or a lint suppression.
A timing fix is deterministic: never reorder work to win a race.

1.5 In an audit, an assessment, or a review, challenge each proposed change and the code that it replaces.
A change must be clearly better, not only different.
Code is not correct because it exists.
State each change that survives with confidence; when the code survives, say why.
Never propose a change to fill a report, and never keep code only because it works.

1.6 Prove it works; flag anything unverified.

## 2. Voice

2.1 Write short, technical prose; assume domain fluency.
Cut filler and repetition, not the grammar words that STE keeps.
Prefer paragraphs; reserve lists for enumerable items.

2.2 Answer first.
On correction, comply; do not apologize or relitigate the decision.

2.3 Do not write an em dash in chat, in a commit message, or in a pull request.

2.4 Write the text that the repository keeps in ASD-STE100 Simplified Technical English: comments, TSDoc, Markdown, and commit bodies.
[STE.md](STE.md) gives the rules and the exemptions.
Chat is exempt, and §2.1 to §2.3 govern it.

## 3. Workflow

### Before you start

3.1 Start from the docs of the area, not from a search of the code.
For `ui`, read [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md): its §4 gives the commands, and its §5 gives the paths.
For an app or another package, read its README.
The sections of [CONVENTIONS.md](CONVENTIONS.md) are rule files in `.claude/rules/conventions/`, which load by file path (CONVENTIONS.md, "Sections").
Do not read a section file that the task does not reach.

3.2 Get assent to the approach before you start a change of these kinds:

- A new package, dependency, or tool.
- A change to CI, a hook, Turbo, or the scope of a gate.
- A new or removed public export, or a change that breaks one.
- A change across two or more packages.
- A change to the architecture of a package, such as a new layer, tier, or provider model.
- A visible change to the design.

A draft pull request is not a proposal.
Give each proposal or explanation of a feature, a data model, or a change of architecture to the [`architect`](.claude/agents/architect.md) agent.
Show the person its diagrams and each flaw that it finds.

Write the design yourself.
In one eval, a sequence of agents gave the same plan as one planner, at more than twice the tokens.
Call an agent for its area only when it does the work better than you:

- [`surveyor`](.claude/agents/surveyor.md): before you design a change whose units and consumers are in more than about ten files that you do not know.
- [`architect`](.claude/agents/architect.md), mode `consult`: when you cannot tell which layer or package owns a part.
- [`architect`](.claude/agents/architect.md), mode `plan`: when your context holds much unrelated work, and the structure needs a fresh read.
- [`engineer`](.claude/agents/engineer.md), mode `consult`: before you add a prop, a parameter, or an export, to get the smallest surface that its consumers need.
  When a picture explains a flow, a structure, or a comparison better than text, use the [`diagram`](.claude/skills/diagram/SKILL.md) skill.

3.3 [asgard `.claude/docs/midgard.md`](https://github.com/charliebeckstrand/asgard/blob/main/.claude/docs/midgard.md) is the one record of the contract between Midgard and asgard.
Read it before you change a call to bifrost.
When the contract changes, update that file in asgard.

### While you work

3.4 When the answer needs more than about ten files that you do not know, delegate the research to the [`scout`](.claude/agents/scout.md) agent, one task each.
Read a smaller set, or a set that you know, directly.
`scout` reads neither this file nor your context.
Give it the question, the form of the answer, the paths, and each rule that the task needs.
A subagent does not commit, push, or run `pnpm check`, because two gates at once run out of memory.
Get assent before you run more than three subagents at a time, unless a command that the person started sets its own limit.

3.5 In a project with threads, give each independent item of a task its own thread.
Each pull request of a plan is one item.
Get assent to the list of items before you start the threads.
Run at most five of these threads at a time, and queue the other items.

3.6 When you change a file of the repository, follow the [`workflow`](.claude/skills/workflow/SKILL.md) skill.
It gives the tests, the docs, the gate, the browser check, the review, the pull request, and its CI.

## 4. Version Control and Deployment

4.1 Never rewrite the history of a pushed branch that another author uses: no rebase, no amend, and no force-push.
Merge the base branch in only to resolve a conflict, or to get a fix that the branch needs.

4.2 Add each new MCP server to `.mcp.json` in its own pull request.

4.3 A deployment comes only from `deploy.yml`.
Never create, change, or delete an App Platform app by hand.
Each deployment applies `.do/app.yaml` again and removes a change by hand.
