# Explorer Pass + Settings: spec (approved mockups 33-40)

Previews use a fallback font. The real app uses Baloo 2 (display) and Nunito (body).
Mockups 17-32 are superseded where they conflict (they show a nickname, Share, and a pass-file import).

## Goals
- Calm screens for kids: Home = greeting + Continue + path only.
- The resume code is presented as an "Explorer Pass" (feels like an account, is not one). A new session is a guest; the child makes the pass with "Save my progress", logs in with "I have a pass" and can log out (ADR 0021).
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

## My Pass tab, guest (no mockup; ADR 0021)
1. Heading: "You are exploring as a guest".
2. Pass card with "Not saved yet" in place of the code, and "N of 10 lessons".
3. "Your progress is only on this device for now. Save it to get your own pass. Then you can keep going on any device."
4. ONE primary button: "Save my progress" ("Making your pass…" while it works; a friendly alert if it fails).
5. Small text link: "I have a pass" (log in, below).
- Home shows "I have a pass" to every guest, and "Save my progress" (opens this tab) once a lesson is finished.

## My Pass tab, new pass (no mockup; ADR 0021)
1. Heading: "This is your pass!", then the card with the code.
2. Green box, short lines: "<code> is your pass code. It is your username and password in one." / "Your finished lessons and your settings are saved in your pass." / "It has no name and nothing about you. This device remembers it for you." / "On another device, tap “I have a pass” and type your code."
3. "Keep it safe: download the picture, or take a screenshot." The picture button and caption, then "Done" (goes to the logged-in tab).

## My Pass tab (logged in), mockups 33, 35, 37
1. Heading: "Welcome back, swift-dog-11!"
2. Pass card: EXPLORER PASS label, avatar, code (large, monospace), "N of 10 lessons".
3. Green info box with cloud-check icon: "Your progress is saved under this pass. Use this code on any device to keep going."
4. ONE primary button: "Download my pass picture". Caption: "Saves a picture in your Downloads folder".
5. Small text links: "Not you? Use a different pass" (log in, below) and "Log out".
- "Log out" asks first: "Log out of <code>?" "Your progress stays saved in your pass (on this device, in the demo). To come back, log in with your code: <code>." Buttons "Stay logged in" (focused) and "Log out". Then the guest tab with "You logged out."
- NOT included: Share, Print, Copy code, "Choose my pass file", JSON import/export. The only privacy words are the short lines on the new-pass step.

### Download picture
- Render the pass card to PNG client-side (canvas/SVG, no external libs or CDN) and trigger a normal browser download named `explorer-pass-<code>.png`. Works the same on desktop, tablet and phone (phones save to Downloads/Files; do not use Web Share).
- The PNG shows the card only: code, avatar, lessons count. No personal data.

### Log in (restore)
- Link opens a simple step: "Log in with your pass" ("Type your pass code to keep going. It is your username and password in one.") with `swift-dog-11` as gray example text. One input, one button "Log in".
- On success show the avatar and "Welcome back, <code>!" and confirm: this replaces what is saved on this device. Pull progress and settings from the server.
- Guests also get a small "I have a pass" link on Home.
- The demo build (no server) keeps a pass on its device: only the pass logged out of there logs back in.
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
