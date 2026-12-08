# Explorer Pass + Settings: spec (approved mockups 33-40)

Previews use a fallback font. The real app uses Baloo 2 (display) and Nunito (body).
Mockups 17-32 are superseded where they conflict (they show a nickname, Share, and a pass-file import).

## Goals
- Calm screens for kids: Home = greeting + Continue + path only.
- The resume code is presented as an "Explorer Pass" (feels like an account, is not one).
- Settings live in one place and are saved to the pass.

## Identity
- The pass name IS the code, e.g. `swift-dog-11`. No nickname, no free-text name, no "Brave Fox".
- Avatar is a preset picture only (default fox). Never ask for a real name.
- Home greeting: "Welcome back!" (code is not repeated in the heading).

## Header chip
- Top right on Home and in lessons.
- Desktop and tablet: avatar + code in monospace + chevron (mockups 39, 40).
- Phone: avatar only (no room).
- Opens ONE flyout with two tabs: My Pass and Settings. Right panel (460px) with scrim on tablet/desktop; bottom sheet on phone. Focus trap, Esc closes, aria roles.
- Lessons: remove the bottom-left resume code + theme/contrast card. Add the chip to the lesson header. Menu footer = "Back to color path".

## My Pass tab (returning user), mockups 33, 35, 37
1. Heading: "Welcome back, swift-dog-11!"
2. Pass card: EXPLORER PASS label, avatar, code (large, monospace), "N of 10 lessons".
3. Green info box with cloud-check icon: "Your progress is saved under this pass. Use this code on any device to keep going."
4. ONE primary button: "Download my pass picture". Caption: "Saves a picture in your Downloads folder".
5. Small text link: "Not you? Use a different pass" (restore flow, below).
- NOT included: Share, Print, Copy code, "Choose my pass file", JSON import/export, privacy blurb.

### Download picture
- Render the pass card to PNG client-side (canvas/SVG, no external libs or CDN) and trigger a normal browser download named `explorer-pass-<code>.png`. Works the same on desktop, tablet and phone (phones save to Downloads/Files; do not use Web Share).
- The PNG shows the card only: code, avatar, lessons count. No personal data.

### Different pass (restore)
- Link opens a simple step: "Type your pass code" with `swift-dog-11` as gray example text. One input, one button "Use this pass".
- On success show the avatar and "Welcome back, <code>!" and confirm: this replaces what is saved on this device. Pull progress and settings from the server.
- First-time visitors also get a small "I have a pass" link on Home (not inside the flyout).
- Wrong code: friendly message, no hint whether the code exists. Rate-limited server-side.

## Settings tab, mockups 34, 36, 38
Title "Make it comfy". Calm motion (toggle), Text size (Normal/Big/Bigger), Colors (Light/Dark/High contrast), Read to me (toggle). Footer line: "Saved to your pass". Changes apply instantly and sync.

## Tooltips
Every path shape shows name + topic on hover, keyboard focus and tap. Use a real tooltip component (`role="tooltip"`, `aria-describedby`), not only the `title` attribute (it does not show on touch or keyboard). Path labels show the name only.

## Responsive path
Desktop: horizontal zigzag. Tablet/phone: vertical zigzag, labels always right of the node on a white background so lines never cross text.

## Sizes
Breakpoints sm 600, md 900, lg 1200. Mockups: phone 390x844, tablet 820x1180, desktop 1440x900. Touch targets >= 48px.

## Mockup index
33 My Pass desktop, 34 Settings desktop, 35 My Pass tablet, 36 Settings tablet, 37 My Pass phone, 38 Settings phone, 39 Home desktop with chip, 40 Home tablet with chip. Older 17-32 remain for Home path, hover tooltip (18) and lesson screens (22, 26, 32).
