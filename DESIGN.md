# Secret Santa Link: design rules

Shares its look with Resolution Pact: warm paper, thick ink outlines, hard offset shadows. Files: `src/styles/{font,tokens,base,components}.css`.

- **Colour.** Paper and ink do most of the work. Vermilion `--action` is for the primary button, links, focus and errors. Yellow `--sun` highlights: tags, the recovery code, hover. Pine `--pine` is the festive accent: the reveal, step numbers and the logo tile. Colour never carries meaning alone; the words say it.
- **Stickers.** 2.5px ink outline, hard 4px shadow, no blur. Buttons press down onto their shadow.
- **One filled button per view.** Buttons are 44px high, 48px on phones. A disabled button is dashed and flat, with the reason written above it.
- **The reveal is the moment.** Pine wrapping, one gift, a name on a tag. The match is not on the page until the person opens the gift, so nobody reads it over their shoulder.
- **Two links, two looks.** The join link sits in the open next to the share buttons. The organizer link is always inside a notice with a vermilion edge and the words "keep it to yourself", and it never goes near a share button.
- **Type.** Anybody (weight 610, width 78%) for headings and names, Figtree for the rest. Sentence case. Fields use 16px text so phones don't zoom.
- **Fields.** Label above, hint under the label, error under the field.
- **Phones first.** Designed at 390px, holds at 320px with 30 wide letters in a name.
- **Motion.** The gift wiggles twice, the lid comes off, the tag rises. CSS only, and every animation sits inside `prefers-reduced-motion: no-preference`, so without it the finished state simply appears.
- **Words.** Plain, short, no regional slang (`src/copy.test.ts` checks).

## Contrast (checked in `src/styles/contrast.test.ts`)

Text pairs are at least 4.5:1. Ink on paper, surface and yellow is at least 7:1.

## Logo

A gift box, drawn once in `src/lib/mark.ts` and used by the logo, the reveal, the icons and the link preview.
