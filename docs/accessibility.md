# Accessibility

## Implemented measures

- A skip link targets the main landmark.
- Semantic header, navigation, main, sections, forms, tables, and captions are used.
- Every form control has a visible label.
- Keyboard focus uses a high-contrast focus ring.
- Buttons and links have at least 44 px touch targets.
- Status uses text and icons as well as colour.
- Alerts and sensor updates use an `aria-live` polite region.
- Tables provide text alternatives to every inline SVG chart.
- The layout supports a 360 px viewport without horizontal page scrolling.
- Text and interface colours provide at least 4.5:1 contrast.
- Leaflet controls retain labels and the list view is available as a fallback.

## Manual validation

Test keyboard-only navigation, screen-reader landmark navigation, 200% zoom, 360 px reflow, list fallback, and high-contrast states before release.
