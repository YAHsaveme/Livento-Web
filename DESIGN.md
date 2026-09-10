---
name: LIVENTO
description: A guided AI livestream operating room for Vietnamese retail teams.
colors:
  night: "#050b17"
  navy: "#071a33"
  blue: "#0c356c"
  paper: "#f8fbff"
  muted: "#9eb0c9"
  cyan: "#5ce1e6"
  green: "#42d99b"
  amber: "#f5bd59"
  danger: "#ef4444"
  line: "rgba(197, 216, 241, 0.17)"
  line-strong: "rgba(197, 216, 241, 0.32)"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "clamp(3.5rem, 5.7vw, 5.125rem)"
    fontWeight: 950
    lineHeight: 1.08
  headline:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "clamp(2.375rem, 5vw, 3.875rem)"
    fontWeight: 800
    lineHeight: 1.08
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.25
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    lineHeight: 1.25
rounded:
  control: "7px"
  panel: "8px"
  feature: "14px"
  showcase: "16px"
  pill: "999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "18px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.cyan}"
    textColor: "{colors.night}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "42px"
    typography: "{typography.label}"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "42px"
    typography: "{typography.label}"
  card:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.paper}"
    rounded: "{rounded.feature}"
    padding: "18px"
---

# Design System: LIVENTO

## Overview

**Creative North Star: "The Guided Broadcast Room"**

LIVENTO feels like a professional broadcast control room with a calm guide standing beside the operator. Deep navy surfaces establish trust and focus, while cyan is reserved for the next useful action, connected state, and live-system feedback. The experience is confident and visual without exposing infrastructure language to retail users.

The public site uses cinematic product photography, strong type, generous first viewports, and restrained ambient motion. Studio screens become denser but keep one clear next action, large monitoring areas, short Vietnamese labels, and advanced controls behind deliberate disclosure.

**Key Characteristics:**

- Deep broadcast-room canvas with fine grid and signal-light details.
- Cyan action path against quiet navy surfaces.
- Large, plain-language headings supported by short operational copy.
- Motion that reveals hierarchy and system state, never decoration alone.
- Lucide line icons and real brand assets instead of emoji.

## Colors

The palette combines a near-black broadcast canvas, layered navy surfaces, cool white text, and a scarce high-contrast cyan signal.

### Primary

- **Broadcast Cyan:** Primary calls to action, active guidance, focus rings, system connectivity, and selected controls.

### Secondary

- **Connected Green:** Confirmed readiness, successful connection, and completed guided steps.
- **Attention Amber:** Review-needed, paused, trial, and incomplete setup states.

### Neutral

- **Night Canvas:** The global marketing and Studio background.
- **Deep Navy:** Panels, headers, control surfaces, and branded loader cores.
- **Cool Paper:** Headings and high-priority interface text.
- **Muted Slate:** Supporting copy, metadata, and unavailable states.
- **Signal Lines:** Low-contrast separators that keep dense screens scannable.

**The One Signal Rule.** Cyan identifies the primary path or a live connection; it must not cover every card or every button.

**The Operational Status Rule.** Green confirms, amber requests attention, and red ends or stops. Do not exchange these meanings for decoration.

## Typography

**Display Font:** Inter with system sans-serif fallbacks

**Body Font:** Inter with system sans-serif fallbacks

**Character:** A single compact sans-serif family keeps Vietnamese text clear and lets scale, weight, and space create hierarchy. Headlines are direct and confident; body copy stays calm and practical.

### Hierarchy

- **Display** (950, fluid 56px to 82px, 1.08): Brand wordmarks and the main landing promise only.
- **Headline** (800, fluid 38px to 62px, 1.08): Section and high-priority page statements.
- **Title** (800, 20px, 1.25): Cards, Studio sections, and guided-step headings.
- **Body** (400, 15px, 1.7): Explanations with short lines and one idea per paragraph.
- **Label** (800, 12px, 1.25): Navigation, statuses, button text, and compact operational metadata.

**The Plain Language Rule.** Customer-facing labels describe the task or outcome, not API names, protocols, adapters, or internal service boundaries.

## Layout

Public pages use a centered 1180px container with 24px outer gutters, a sticky 72px navigation bar, and cinematic full-width hero imagery. Section composition alternates between broad statements, asymmetric feature layouts, and structured comparison grids.

Studio uses a persistent 288px navigation rail on wide screens, then prioritizes a large monitoring stage and a smaller interaction column. Its setup guide uses four steps on wide screens, two at medium widths, and one per row on phones. Primary broadcast controls remain near the session state and collapse into touch-sized rows on mobile.

The spacing rhythm is based on 8px, 12px, 18px, 24px, and 48px. Mobile layouts stack actions and preserve at least 40px control height. Content must remain visible when scripting, observers, or animation are unavailable.

## Elevation & Depth

Depth is mostly tonal: dark canvas, navy panels, cyan-tinted active surfaces, and fine translucent borders. Shadows are structural rather than decorative. Floating navigation, broadcast controls, loaders, and modal-like panels may use a deep ambient shadow; ordinary cards remain defined by tone and border.

### Shadow Vocabulary

- **Studio Panel:** `0 24px 70px rgba(0, 0, 0, 0.35)` for major floating work surfaces.
- **Broadcast Bar:** `0 16px 32px rgba(1, 7, 19, 0.28)` for the sticky session controller.
- **Loader Core:** `0 14px 34px rgba(0, 0, 0, 0.34)` around the circular brand mark.

**The Flat-by-Default Rule.** Use tonal layering and borders first; introduce shadow only when a surface must float above the work area.

## Shapes

Controls use compact 7px to 8px corners. Guided panels and feature cards use 14px to 16px corners. Pills are reserved for statuses and small filters. Circles are reserved for progress, presence, loader orbits, and compact icon actions. One-pixel translucent borders define structure without making the interface look like a spreadsheet.

## Components

### Buttons

- **Shape:** Compact rounded rectangle with a 7px corner and at least 42px height on public pages.
- **Primary:** Cyan surface, near-black label, strong weight, and limited use for the single next action.
- **Hover / Focus:** A 2px upward response on pointer devices; cyan focus ring remains visible for keyboard users.
- **Secondary:** Transparent or dark glass surface with a strong translucent border.
- **Danger:** Red is limited to destructive actions such as ending a live session.

### Chips

- **Style:** Fully rounded, high-contrast text, low-saturation background.
- **State:** Green for confirmed, cyan for connected, amber for attention, and red for destructive or failed states.

### Cards / Containers

- **Corner Style:** 8px for dense utility cards, 14px for guided panels, and 16px for public feature showcases.
- **Background:** Layered navy with fine translucent borders.
- **Shadow Strategy:** Flat by default; use structural shadows only for floating controls.
- **Internal Padding:** 18px for compact Studio cards, 24px to 48px for public feature cards.

### Inputs / Fields

- **Style:** Dark translucent input, 8px corner, cool white value, and a low-contrast border.
- **Focus:** Cyan border plus a soft three-pixel cyan ring.
- **Disabled:** Muted slate text and a quiet translucent surface; never imply availability.

### Navigation

Desktop navigation is stable and understated, with a sticky dark surface and cyan reserved for current state or primary account actions. Mobile navigation reduces to the brand and one menu control. Studio navigation names business tasks and avoids technical service names.

### Guided Setup

The Studio setup guide is a persistent first-run teaching surface. It exposes four outcomes in order, marks completion with green, shows one cyan next action, can be collapsed, and remembers the user choice locally.

### Branded Loader

The LIVENTO mark remains stationary inside two rotating circular lines. Status text uses a live region. Reduced-motion users receive the same clear state without rotation.

## Do's and Don'ts

### Do:

- **Do** make the next business action visually dominant and describe it in everyday Vietnamese.
- **Do** keep the AI preview and live-session state large enough to monitor at a glance.
- **Do** reveal public-page sections gradually with opacity and transform, while preserving visible fallback content.
- **Do** honor reduced-motion preferences and keyboard focus.
- **Do** use real platform marks, product imagery, Lucide icons, and the LIVENTO logo where identity matters.

### Don't:

- **Don't** use emoji as interface icons or decoration.
- **Don't** show secrets, credentials, protocol details, internal URLs, or service names on customer-facing screens.
- **Don't** use fake download links, fabricated customer claims, or unverified performance metrics.
- **Don't** make every surface glow, float, or compete with the primary action.
- **Don't** hide essential content behind an animation that may never run.
