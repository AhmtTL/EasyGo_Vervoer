# EasyGo Vervoer · Figma · Aşama 1

**Yalnızca Design System.** Figma'ya eklemek için [logoyu](easyGo_Logo.png), [kararları](decisions.md), [iş kurallarını](business-rules.md) ve [kullanıcı hikâyelerini](user-stories.md) seçin. Aşağıdaki İngilizce metni kopyalayın. Sonraki aşamaların onayı ayrıdır.

```text
You are a senior UI/UX and product designer specializing in accessible
transportation products and scheduling software. Work in Figma Design.

SCOPE — PHASE 1 ONLY
Create one dedicated page named “01 · Design System” for EasyGo Vervoer.
Build reusable design assets and isolated component specimens only.
Do not create a cover page, landing page, complete booking form, dashboard,
full application flow, email, business card, native app, backend or API.
Later phases require explicit review and approval. Do not generate any of them.

Read the attachments in this order before designing:
1. figma-prompt.md — current scope and visual requirements
2. decisions.md — product scope and selected services
3. business-rules.md — fare, availability and cancellation rules
4. user-stories.md — user needs and role boundaries
Use acceptance-criteria.md and edge-cases.md only to check examples.
These documents describe the entire product. Limit the output to Phase 1.

IDENTITY
EasyGo Vervoer provides scheduled taxis from Baarn and Utrecht throughout
the Netherlands. Use the attached easyGo_Logo.png, 512 × 512, in a reusable
LogoSlot component, Fit, aspect ratio 1:1, intact navy #0B1020 background.
Preserve the original artwork, colors and lettering in both themes. Do not
crop, trace, recolor, invert, replace, add lettering or invent an icon.
Show a 96 px specimen. If the file is absent, mark the slot as missing.
Use Inter with Dutch and Turkish glyphs. Aim for crisp, calm surfaces,
precise time and price alignment and restrained blue and orange accents.

ONE PAGE, PAIRED SPECIMENS
Organize the page into numbered sections: Foundations, Typography & Grids,
Actions & Fields, Address & Date, Calendar, Navigation, Data & Status,
Dialogs & Feedback, Accessibility & Review. In every section place linked
Light and Dark specimens side by side, with shared master components.
Preserve the same content and dimensions across the comparison.
Use editable text, nested instances, component properties, named variants
and Auto Layout with wrap, Hug, Fill and min/max widths. Never flatten
controls into screenshots. Name layers by purpose, e.g. Calendar/Slot.

FIGMA VARIABLES
Create Primitives for brand, neutrals, spacing, radii and type scale.
Create a semantic Theme collection with Light and Dark modes and bind
components to aliases. System is a user preference resolving to one of
these two modes at runtime. Document the mapping and show the three-way
selector. Do not treat System as another fixed palette or as a fare rule.
If a feature is unavailable, state the limitation and retain editable pairs.
Brand samples: navy #0B1020, blue #2682FF, sky #30B7FE, orange #FF7828.
Light: canvas #F4F7FC, surface #FFFFFF, text #0B1020, muted #485B76,
primary #155AC7, onPrimary #FFFFFF, outline #72839D, focus #155AC7.
Dark: canvas #0B1020, surface #151F35, text #F4F7FF, muted #B7C7E0,
primary #68C6FF, onPrimary #0B1020, outline #8195B5, focus #FF914D.
Add semantic info, success, warning, danger, selected and disabled pairs.
Orange fills take navy text. Do not use orange as small text on white.

TYPE & LAYOUT
Create named styles for display 52/58, mobile display 34/40, heading 28/34,
section 20/28, body 16/24, label 14/20 and tabular numeric 16/24.
Spacing 4, 8, 12, 16, 24, 32, 48, 64. Radii 8, 12, 20 and pill.
Define responsive grid styles as isolated frames: width 1440 / 12 columns /
80 margin / 24 gutter, 1024 / 8 / 40 / 20, 390 / 4 / 20 / 12.
Stress-test at 320 and 375 px. Targets at least 44 × 44, fields 48 px high.
Use mobile-safe areas and visible focus. Support touch and keyboard.

COMPONENT INVENTORY
• Actions: primary, secondary, quiet, destructive and icon button. Include
  default, hover, pressed, focus-visible, disabled and loading states.
• Inputs: labeled text, email, international phone, number, EUR, percentage,
  select, checkbox, radio, switch, passenger stepper and field error.
• Location: autocomplete with grouped popular locations and PDOK address
  results. Include typing, highlighted match, selection, no match, service
  failure and manual quote fallback. Add ordered stop row with accessible
  move up, move down and remove controls. No maps, driver navigation or GPS.
• Date and time: Monday-first date picker, time list, selection, today,
  past, disabled, unavailable and ambiguous local time. Reuse an arrival
  time field for Schiphol. No flight details or SMS controls.
• Calendar kit: day cell, time ruler, slot, event, 15-minute buffer, blocked
  period, expiring hold, collision warning, current-time line, overflow link,
  agenda row, resource filter and Today/previous/next controls. Build an
  isolated switchable Day, Week, Month and Agenda component, never a full
  dashboard. Use an agenda list on narrow screens. Offer keyboard actions
  for rescheduling. Mark role visibility in annotations. Customers only see
  their own rides, drivers assigned rides, admins operational capacity.
• Navigation: standalone link, tab, side item, bottom item, breadcrumbs,
  language menu, theme control and account menu. No complete site header.
• Data: ride card, price breakdown, duration, quote expiry, table header,
  sortable row, filter chip, pagination, document row, responsive compact
  row, ride statuses and separate payment and refund badges. Pair symbols
  with text so no decision relies on color alone.
• Dialog and feedback: confirmation, alert, toast, inline validation,
  notification, skeleton, empty, offline, retry, error and success variants.
  Document focus trapping, Escape, returning focus and live announcements.
• Use editable mock data, no production requests. Sample 20 km, 30 min,
  €60.00 gross. Default €3/km, €10 minimum, fixed €10 within Baarn,
  no initial time or night surcharge. A request requires admin approval.
  For cancellation specimens, use an editable minutes field (120), rate
  (15%) and reusable tier row with four independent cap values:
  K1 below €100 → €15, K2 €100 to below €200 → €20,
  K3 €200 to below €500 → €30, K4 €500 and above → €50.
  Show a sample per-ride limit of €9 for €60 and a maximum charge of €8
  for a €500 ride with €8 documented net loss. No automatic charge.
  Changing theme must never change price, language, date or field values.

LOCALIZATION & REVIEW
Default nl-NL, also English and Turkish. Create reusable NL, EN and TR copy
variables or equivalent editable properties. Use Europe/Amsterdam, 24-hour
time, EUR localized amounts and translated weekdays. Test long Turkish text.
NL / EN / TR examples:
Bereken ritprijs / Calculate fare / Ücreti hesapla
Rit aanvragen / Request a ride / Yolculuk talep et
Mijn ritten / My rides / Yolculuklarım
Kosteloos annuleren / Cancel free of charge / Ücretsiz iptal et
Systeem / System / Sistem, Licht / Light / Gündüz, Donker / Dark / Gece.
For all paired variants verify text contrast of at least 4.5:1, large text
and control boundaries 3:1. Annotate focus, keyboard order, accessible names,
error messages, reduced motion and responsive behavior. Include a checklist
of components, bindings, theme pairs, locales and widths. List deviations
honestly. End with a link to the Design System page if available.
STOP after Phase 1. Wait for explicit approval before starting Phase 2.
```
