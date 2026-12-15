# LeadPulse 21 — Admin Dashboard

A self-contained admin dashboard for lead operations, built on the stack referenced by the owner:

- **AngularJS 1.8.3** — application framework
- **[angular-ui/bootstrap](https://github.com/angular-ui/bootstrap) 2.5.6** (UI Bootstrap, `ui-bootstrap-tpls`) — the widget layer
- **Bootstrap 3.4.1** (CSS) — visual system UI Bootstrap is built against

No build step, no backend: open `index.html` and it runs. All data lives in the
browser's `localStorage` under the key `leadpulse21.demo.v1`.

## Screens

| View | What it does |
| --- | --- |
| **Overview** | KPI cards (total leads, qualified+, contact rate, open pipeline value), stage distribution bars, conversion funnel, recent activity feed |
| **Leads** | Full CRUD table: search, stage filter, sortable columns, pagination, edit/delete with confirm modal, add-lead modal form |
| **Pipeline** | Board by stage (New → Contacted → Qualified → Proposal → Won / Lost) with counts and per-card value + follow-up date |
| **Campaigns** | Stub for the next iteration (backend wiring: campaign CRUD, send windows, reply attribution) |
| **Settings** | Workspace info, JSON export of all data, demo-data reset |

## UI Bootstrap components used

`uib-modal` (add/edit/delete/reset), `uib-datepicker-popup` (follow-up dates),
`uib-pagination`, `uib-rating` (score / priority), `uib-typeahead` (company picker),
`uib-tooltip`, `uib-progress` + `uib-bar` (distribution + funnel), `uib-alert`,
`uib-btn-radio` (stage filter group).

## Run it

Option 1 — open the file directly:

```
open index.html          # macOS
xdg-open index.html      # Linux
start index.html         # Windows
```

Option 2 — serve it (recommended so CDNs load cleanly):

```
python3 -m http.server 8080
# then visit http://localhost:8080
```

Dependencies load from cdnjs (`angular.js@1.8.3`, `angular-ui-bootstrap@2.5.6`,
`twitter-bootstrap@3.4.1`); there is nothing else to install.

## Data model

Lead: `id, name, company, email, phone, stage, score (0-100), stars (1-5 priority), value (USD), followUp (YYYY-MM-DD), notes, createdAt`.

Stages: `New → Contacted → Qualified → Proposal → Won / Lost`.

- **Open pipeline value** = sum of deal values in New / Contacted / Qualified / Proposal.
- **Won value** = sum of deal values in Won.
- **Contact rate** = leads that reached Contacted or beyond ÷ all leads.

All seed rows are **fictional demo data** (RFC 2606 `.example` e-mail addresses,
555-range phone numbers) so nothing in this repo is a real person or company.
"Reset demo data" restores the seed; "Export leads (JSON)" dumps the current
workspace to a downloadable file.

## Bootstrap alignment fixes (this iteration)

All UI Bootstrap 2.5.6 directive modes were verified against the shipped
`ui-bootstrap-tpls.min.js` bundle; fixes applied on top of that audit:

1. **Campaigns alert** — `uib-alert` is attribute-only (`restrict:"A"`) in 2.5.6 and has no
   `type` attribute API; the element form `<uib-alert type="info">` rendered as unstyled text.
   Now `<div uib-alert class="alert alert-info">`.
2. **Top alerts** — interpolating the class (`class="alert-{{a.type}}"`) overwrote the whole
   `class` attribute on each digest, dropping the `alert` base class the directive's controller
   adds via `addClass()`. Alerts appeared invisible. Fixed to `class="alert alert-{{a.type}}"`.
3. **Tablet navigation (768–991px)** — the sidebar collapsed below 992px but the hamburger was
   `visible-xs` (hidden at ≥768px), leaving no way to navigate. Replaced with `.lp-sidebar-toggle`,
   displayed below 992px only.
4. **Mobile backdrop** — markup used `ng-show` (toggles `ng-hide`) while the CSS expected a
   `.show` class, so the drawer overlay never rendered. The backdrop is now a fixed overlay
   controlled purely by `ng-show`/`ng-hide`, hidden ≥992px.
5. **KPI icon colors** — Bootstrap 3's `bg-success`/`bg-info`/`bg-warning` utilities are pale
   pastels, leaving white glyphs nearly invisible. Overridden with the contextual *button*
   palette (`#5cb85c` / `#5bc0de` / `#f0ad4e`) to stay on-system.
6. **JSON export** — Angular prefixed the `data:` download href with `unsafe:`, breaking the
   Settings export link. `$compileProvider.aHrefSanitizationWhitelist(/^\s*(https?|data):/)`
   added in `js/app.js`.
7. **Stage distribution labels** — fixed-width stretched labels replaced with compact
   `.label` pills in a fixed 96px column.

## Notes for the next iteration

- Swap `Store` in `js/app.js` for a real REST/GraphQL client — the controller API
  (CRUD + activity log) is already isolated around it.
- Campaigns view is intentionally a stub until the backend contract exists.
- UI Bootstrap 2.5.6 is the final release of the library and pairs with AngularJS 1.x
  and Bootstrap 3; do not mix it with Bootstrap 4/5 CSS.
