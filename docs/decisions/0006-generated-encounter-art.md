# 0006: Generated encounter portraits

Status: accepted

## Decision

Show prompted portraits in the Chrome Wastes crawl encounter card and the fantasy
dungeon and overland encounter card. The Feral Roach was the pilot. The foe's
content entry supplies the portrait ID. A fantasy encounter shows the first
available portrait in formation order. Each asset and its exact generation prompt
live in `public/art/`.

The project dedicates any rights it holds in these portraits under
[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).

## Implementation

OpenAI ImageGen produces the transparent sources. The shipped PNGs are reduced
to 192 × 192 with nearest-neighbor scaling. The card displays them at 96 × 96
beside the encounter text.
