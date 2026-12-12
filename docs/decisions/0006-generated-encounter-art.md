# 0006: Generated encounter portraits

Status: accepted

## Decision

Use prompted portraits for Chrome Wastes crawl encounters and fantasy dungeon
and overland encounters. The Feral Roach was the pilot. The foe's content entry
supplies the portrait ID. Each asset and its exact generation prompt live in
`public/art/`.

The project dedicates any rights it holds in these portraits under
[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).

## Implementation

OpenAI ImageGen produces the transparent sources. The shipped PNGs are reduced
to 192 × 192 with nearest-neighbor scaling. The overland card displays the first available
portrait in formation order at 96 × 96 beside the encounter text. In first person,
each pictured foe stands in the scene at its formation size (V10a in
[the presentation plan](../presentation-plan.md)).
