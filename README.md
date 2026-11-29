# Ponda Kitchen ERP — ISKCON Kitchen Management System

A modern, easy-to-use **Kitchen Management & Prasadam Planning ERP** built for **ISKCON Centers & Temples**. It helps devotees, storekeepers, and temple admins plan 15-day menus, manage recipes and stock, respect Vaishnava fasting rules, and track daily & monthly kitchen costs—on desktop, Android, and iOS (PWA).

**Live App:** https://iskcon-ponda-kitchen-erp.web.app

---

## Screen-by-Screen Guide & Functionality

### 1. Sign In, Registration & Center Selection
- **Sign In**: Log in with Email & Password or **Continue with Google**.
- **New Registration (Email Verification)**: New email signups receive a verification email valid for **15 minutes**. Once the link is clicked, registration is completed and you are redirected to Sign In.
- **Google Onboarding**: First-time Google users are guided to **Choose Your Kitchen Center** before entering the dashboard.
- **Session Protection**: Sessions last **30 minutes** with a **5-minute warning popup** allowing you to extend your session by another 30 minutes with one click.

---

### 2. 15-Day Menu Planner
![15-Day Menu Planner](docs/screenshots/menu-planner.png)
- **Advance Multi-Cycle Scheduling**: Create and manage up to **6 non-overlapping 15-day plans (3 months ahead)** with a visual horizon timeline bar, cycle copy (`Copy From...`), and real-time date conflict checks.
- **Stock-First, Non-Repeating Auto-Fill**: Pick a **Start Date** (or **Auto-Fill 2 Weeks**) and the planner maximizes consumption of existing inventory—especially **Use First / Surplus** Grocery items—via Day 1 → Day 15 virtual stock simulation while strictly preventing same-day, consecutive-day, cooldown, and previous-cycle Day 15 → Day 1 rollover repeats.
- **Smart Add Dish Ranking**: Live badges show `% In Stock`, `Uses Use-First` / surplus ingredients, and `Fresh` / cooldown variety status when adding or swapping dishes manually.
- **Ekadashi Guard & Ashram Rotation**: Automatically detects Ekadashi/fasting dates from the Vaishnava Calendar and provides one-click **Auto-Rotate Ashram** 7-day weekly rotation.
- **Save & Maker-Checker Approval**: Edit freely in draft mode, then click **Update** to save to Firestore and record the change in **Audit History**. Admins can approve menus created by devotees or other admins (finalized approved plans automatically clear planning repetition warnings).

---

### 3. Recipes & Meal Patterns
![Recipes & Patterns](docs/screenshots/recipes-patterns.png)
- **Create & Edit Recipes**: Add or update recipes with Occasion (`Normal`, `Ekadashi`, `Fasting`), Meal Slot, Dish Type, Brahmacari Ashram flag, and **Base Yield & Unit** (`per person`, `piece`, `litre`, `kg`).
- **Dual Batch → Per-Person Yield Converter**: For `litre`, `kg`, or `piece` recipes, choose either **By People Fed** *(e.g. `5 litre` feeds `30` persons → auto-calculates `166.67 ml/person`)* OR **By Portion / Person** *(e.g. `150 ml/person` → auto-calculates `33.33` persons per batch)* so headcount scaling stays exact.
- **Works Without Pre-Existing Stock**: Add custom ingredients anytime—even at `0` stock—and missing items are automatically created in Inventory with `0` quantity so shopping lists stay accurate.
- **Create & Edit Meal Patterns**: Group multiple recipes into reusable Meal Patterns (e.g., *Classic Raj Bhog Lunch*) for quick menu planning.

---

### 4. Day-Wise Demand & Shopping List
![Day-Wise & Shopping List](docs/screenshots/shopping-list.png)
- **Daily Usage & Costs**: Calculates exact scaled ingredient quantities (including batch-to-person conversions) and ₹ costs day-by-day across all meals, with one-click daily store stock deduction/revert.
- **Consolidated Shopping List**: Automatically totals 15-day ingredient demand, **subtracts your current stock**, and shows only the net quantities you need to buy.
- **One-Click CSV Export**: Download a clean Purchase Order spreadsheet for storekeepers.

---

### 5. Stock & Weighted Average Price Adjuster
![Stock Management](docs/screenshots/stock.png)
- **KPI Summary Strip**: At-a-glance cards for **Total Inventory Value (₹)**, **Low / Out-of-Stock Items** (click to filter), and **Missing Unit Price (₹0)** (click to filter).
- **Use First Priority Flag**: Mark existing/surplus grocery or leftover items as **Use First** (`Use First (N)` quick filter) so auto-fill and dish suggestions prioritize consuming them before buying fresh stock.
- **Quick Row Actions**:
  - **Adjust**: Inline-edit stock counts or unit prices right on the row/card.
  - **Purchase**: Pre-selects the item and previews the **Purchase Total**, **New Stock Balance**, and **New Moving Weighted Average Price** live before saving.
- **Moving Weighted Average Formula**:
  $$\text{New Unit Price} = \frac{(\text{OldStock} \times \text{EffectiveOldPrice}) + (\text{PurchasedQty} \times \text{PurchasedUnitPrice})}{\text{OldStock} + \text{PurchasedQty}}$$
  *(If `OldPrice` is `₹0`, it uses `PurchasedUnitPrice` so placeholder items don't dilute the average.)*

---

### 6. Vaishnava Calendar
![Vaishnava Calendar](docs/screenshots/calendar.png)
- **GCAL / Gaurabda Engine**: Powered by the ISKCON Chowpatty GCAL dataset (2025–2030) with Gaurabda astronomical fallback for other years.
- **Focused Observances**: Shows **Ekadashi** (with Parana break-fast windows), **Vaishnava Acharya appearances/disappearances**, and **major Vaishnava festivals** (excluding Masik Shivaratri).
- **Custom `.ics` Import**: Upload `.ics` files from GCAL or vaisnavacalendar.info if needed.

---

### 7. Center Admin Dashboard (Analytics & Devotees) *(Admin Role)*
- **Monthly & Previous-Days Cost Analytics**: Filter by **Month**, **Yesterday**, **Last 7 Days**, **Last 15 Days**, or **Pick Date** with modern **Daily Cost Trend** & **Inventory Category** charts (spotlight hover + CSV export) and per-cycle cost cards.
- **Devotee Management**: Promote devotees to Center Admin or demote them, and raise requests for new centers.

---

### 8. Super Admin Console (SAdmin HQ) *(Super Admin Role)*
- **Center-Wise Report**: Compare 15-day menu costs vs stock asset valuations, net procurement, workforce, and **Plan Status** across every ISKCON center—with stacked mobile cards and CSV export.
- **Governance**: Approve/reject pending center creation requests, activate/pause centers, and switch between centers from the top bar.

---

### 9. First-Time Guided Tour, Modern UI & PWA Install
- **Interactive Guided Tour**: Automatically launches on a new user's first login and walks through every tab. Replay anytime via the **`?`** button in the header.
- **Modern Design & Mobile UX**: Google-inspired typography (`Inter`, `DM Sans`, `Roboto Mono`), distraction-free section headers, compact mobile footer, floating **Scroll-to-Top** button, and auto-collapsible focus cards on mobile.
- **Installable App (PWA)**: Install directly from Chrome (Android/Desktop) or Safari (iOS → *Add to Home Screen*) for a full-screen app experience.
- **Day / Night Theme & Accessibility**: Instant light/dark mode toggle, and all modals close cleanly with **Escape** or **clicking outside**.

---

## Roles & Permissions Summary

| Role | What They Can Do |
|---|---|
| **Devotee (`user`)** | Plan 15-day menus, create/edit recipes & patterns, view shopping lists & stock, view Vaishnava calendar. |
| **Center Admin (`admin`)** | Everything a Devotee can do + approve center menus (Maker-Checker), manage stock purchases/counts, view Monthly/Daily Cost Analytics, manage center devotees, request new centers. |
| **Super Admin (`sadmin`)** | Global oversight across all centers, Center-Wise Financial Reports, approve/pause/delete centers, manage global admins. |

---

## Local Setup & Deployment

### Prerequisites
- Node.js 18+ and a Firebase project (Auth + Firestore + Hosting) configured in `.env`.

### Run Locally
```powershell
npm install
npm run dev
```
Open `http://localhost:3000`.

### Build & Deploy to Firebase
```powershell
npm run build ; npx --yes firebase-tools deploy --only hosting
```
To also deploy updated Firestore security rules:
```powershell
npm run build ; npx --yes firebase-tools deploy --only hosting,firestore:rules
```
