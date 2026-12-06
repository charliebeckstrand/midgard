---
name: diagram
description: Render Mermaid diagrams to PNG images in Chromium, so that a person sees a picture and not the source. Use when a picture explains a flow, a structure, or a comparison better than text, in a thread or a pull request. The `architect` agent preloads it.
argument-hint: <file.mmd>...
---

# Diagram

A thread shows a Mermaid block as code, and code with many edges is hard to read.
Thus give a person a PNG, and keep the Mermaid source next to it.

## 1. Write the source

1.1 Write each diagram to its own `<name>.mmd` file in the output folder.
In a project thread, the output folder is under `/mnt/project-files/designs/<topic>/`, so that the person can open the image.

1.2 Write Mermaid that parses:

- Ids are plain words, such as `seasonPage`.
- In a flowchart, labels are in double quotes, such as `seasonPage["app/season/page.tsx"]`.
- In a sequence diagram, use `participant seasonPage as app/season/page.tsx`.
- A label has no double quote, no `;`, and no Markdown.
- Each file holds one diagram, and its first line names the type.

## 2. Render

2.1 Run the script from the root of the repository:

```sh
node tools/diagram/render.mjs <out>/<name>.mmd ...
```

Each `<name>.mmd` gives `<name>.png` in the same folder, at a scale of 2.
The script sets one theme for each diagram: the Inter font, neutral ink on white, rounded nodes, and dashed boxes for a boundary.
Do not set a theme or colors in the source, except the `flaw` class of the `architect` agent.
The script prints the path of each PNG.

2.2 When a file does not parse, the script prints the error and exits with 1.
Correct the source, and run the script again on that file.

2.3 Read each PNG once before you show it, and confirm that each label is legible.

## 3. Show

3.1 In a project thread, attach each PNG to the reply.
Put one sentence under each image that says what it shows.

3.2 Do not paste the Mermaid source in the reply, unless the person asks for it.

3.3 In the description of a pull request, put the Mermaid source of each diagram in a `mermaid` code block, because GitHub renders the block as a picture.
Put the block in the section of the description that the diagram explains.
Draw the design as the pull request builds it: remove each `flaw` mark, each flaw `Note`, and the `classDef flaw` line, and change each node or step that the fix of a flaw changed.
