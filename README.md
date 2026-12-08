# Ponda Kitchen ERP — ISKCON Kitchen Management System

A modern, easy-to-use **Kitchen Management & Prasadam Planning ERP** built for **ISKCON Centers & Temples**. It helps devotees, storekeepers, and temple admins plan 15-day menus, manage recipes and stock, respect Vaishnava fasting rules, and track daily & monthly kitchen costs—on desktop, Android, and iOS (PWA).

**Live App:** https://iskcon-ponda-kitchen-erp.web.app

---

## Screen-by-Screen Guide & Functionality

### 1. Sign In, Registration & Center Selection
- **Sign In**: Log in with Email & Password or **Continue with Google**.
- **New Registration (Email Verification)**: New email signups receive a verification email valid for **15 minutes**. Once the link is clicked, registration is completed and you are redirected to Sign In.
- **Google Onboarding**: First-time Google users are guided to **Choose Your Kitchen Center** before entering the dashboard.
- **Center Admin Approval**: Newly registered devotees are verified by their Center Admin in **Pending Devotee Approvals** before accessing the planner.
- **Session Protection**: Sessions last **30 minutes** with a **5-minute warning popup** allowing you to extend your session by another 30 minutes with one click.

---

### 2. 15-Day Menu Planner
![15-Day Menu Planner](docs/screenshots/menu-planner.png)
- **Advance Multi-Cycle Scheduling**: Create and manage up to **6 non-overlapping 15-day plans (3 months ahead)** with a visual horizon timeline bar, cycle copy (`Copy From...`), and real-time date conflict checks.
- **Stock-First, Non-Repeating Auto-Fill**: Pick a **Start Date** or click **Auto-Fill 2 Weeks** (applies default headcounts: General Breakfast `15`, Ashram Breakfast `10`, General Lunch `15`, Ashram Lunch `10`, General Dinner `30`). The planner maximizes consumption of existing inventory—especially **Use First / Surplus** Grocery items—via Day 1 → Day 15 virtual stock simulation while strictly preventing same-day, consecutive-day, cooldown, and previous-cycle Day 15 → Day 1 rollover repeats.
- **Schedule Patterns (Bulk Rule-Based Scheduling)**: Bulk-apply **Light**, **Medium**, or **Heavy** meal patterns across selected days and meals (`Breakfast`, `Lunch`, `Dinner`) while automatically enforcing Ekadashi, Special/General Program, stock, and non-repetition rules.
- **Smart Add Menu Ranking**: Live badges show `% In Stock`, `Uses Use-First` / surplus ingredients, and `Fresh` / cooldown variety status when adding or swapping menus manually.
- **Ekadashi, Programs & Ashram Rotation**: Automatically detects Ekadashi/fasting dates from the Vaishnava Calendar, merges recurring **Weekly Program** counts into matching meals, and provides one-click **Auto-Rotate Ashram** 7-day weekly rotation.
- **Save & Admin Review Approval**: Edit freely in draft mode, then click **Update** to save to Firestore and record the change in **Audit History**. Admins can approve or reject plans (with optional WhatsApp notification).

---

### 3. Menu Patterns
![Recipes & Patterns](docs/screenshots/recipes-patterns.png)
- **Create, Edit & Delete Menus**: Add, edit, or delete menus with Occasion (`Normal`, `Ekadashi`, `Fasting`), Meal Slot, Dish Type, **Program Usage Category (`General` / `Special`)**, Brahmacari Ashram flag, and **Base Yield & Unit** (`per person`, `piece`, `litre`, `kg`).
- **Batch → Per-Person Yield Scaling**: For `litre`, `kg`, or `piece` menus, enter **People Fed** by that batch *(e.g. `5 litre` feeds `30` persons → auto-calculates `166.67 ml/person`)* so headcount scaling stays exact.
- **Segregated Ingredients & ISKCON Brand Search**: Existing ingredients are grouped by category (`Grocery`, `Vegetables`, `Fruits`, `Dairy`). When typing a new ingredient directly from a menu, the category auto-suggests and lets you pick or type any ISKCON / Sattvic brand.
- **Create, Edit & Delete Meal Patterns**: Bundle multiple menus into reusable **Light / Medium / Heavy** and **General / Special** Meal Patterns for one-click assignment.

---

### 4. Weekly Programs
- **Flexible Meal Timing**: Schedule recurring weekly programs on any day of the week for **Breakfast**, **Lunch**, or **Dinner** with co-ordinator name, phone number, and attendee count.
- **General vs Special Rules**: **General** programs share the day's regular rotating menu; **Special** programs restrict that meal slot to **Special** category menus & patterns while combining headcounts automatically.

---

### 5. Day-Wise Demand & Shopping List
![Day-Wise & Shopping List](docs/screenshots/shopping-list.png)
- **Meal-by-Meal & Day-Wise Stock Confirmation**: Confirm individual meals (`Breakfast`, `Lunch`, `Dinner`) or an entire day with actual consumed quantities—stock is deducted only upon confirmation, with one-click **Revert** support.
- **Daily Usage & Costs**: Calculates exact scaled ingredient quantities (including Program headcounts and batch-to-person conversions) and ₹ costs day-by-day across all meals.
- **Consolidated Shopping List**: Automatically totals 15-day ingredient demand, **subtracts your current stock**, and shows only the net quantities you need to buy.
- **One-Click CSV Export**: Download a clean Purchase Order spreadsheet for storekeepers.

---

### 6. Stock & Weighted Average Price Adjuster
![Stock Management](docs/screenshots/stock.png)
- **KPI Summary Strip**: At-a-glance cards for **Total Inventory Value (₹)**, **Low / Out-of-Stock Items** (click to filter), and **Missing Unit Price (₹0)** (click to filter).
- **ISKCON & Sattvic Brand Directory**: Searchable brand selector covering Goshala/A2 dairy, Sattvic spices, staples, oils, and local mandi vendors—plus free-typing for custom center brands.
- **Use First Priority Flag**: Mark existing/surplus grocery or leftover items as **Use First** (`Use First (N)` quick filter) so auto-fill and menu suggestions prioritize consuming them before buying fresh stock.
- **Quick Row Actions**:
  - **Adjust**: Inline-edit stock counts, unit prices, **Category**, and **Brand** right on the row/card.
  - **Purchase**: Pre-selects the item and previews the **Purchase Total**, **New Stock Balance**, and **New Moving Weighted Average Price** live before saving.
- **Moving Weighted Average Formula**:
  $$\text{New Unit Price} = \frac{(\text{OldStock} \times \text{EffectiveOldPrice}) + (\text{PurchasedQty} \times \text{PurchasedUnitPrice})}{\text{OldStock} + \text{PurchasedQty}}$$
  *(If `OldPrice` is `₹0`, it uses `PurchasedUnitPrice` so placeholder items don't dilute the average.)*

---

### 7. Vaishnava Calendar
![Vaishnava Calendar](docs/screenshots/calendar.png)
- **GCAL / Gaurabda Engine**: Powered by the ISKCON Chowpatty GCAL dataset (2025–2030) with Gaurabda astronomical fallback for other years.
- **Focused Observances**: Shows **Ekadashi** (with Parana break-fast windows), **Vaishnava Acharya appearances/disappearances**, and **major Vaishnava festivals** (excluding Masik Shivaratri).
- **Custom `.ics` Import**: Upload `.ics` files from GCAL or vaisnavacalendar.info if needed.

---

### 8. Center Admin Dashboard (Analytics & Devotees) *(Admin Role)*
- **Monthly & Previous-Days Cost Analytics**: Filter by **Month**, **Yesterday**, **Last 7 Days**, **Last 15 Days**, or **Pick Date** with modern **Daily Cost Trend** & **Inventory Category** charts (spotlight hover + CSV export) and per-cycle cost cards.
- **Devotee Approvals & Management**: Review and approve/reject pending center signups, promote devotees to Center Admin or demote them, and raise requests for new centers.

---

### 9. Super Admin Console (SAdmin HQ) *(Super Admin Role)*
- **Center-Wise Report**: Compare 15-day menu costs vs stock asset valuations, net procurement, workforce, and **Plan Status** across every ISKCON center—with stacked mobile cards and CSV export.
- **Governance**: Approve/reject pending center creation requests, activate/pause centers, and switch between centers from the top bar.

---

### 10. Guided Tour, Responsive App UX & PWA Install
- **Interactive Guided Tour**: Automatically launches on a new user's first login and walks through every tab. Replay anytime via the **`?`** button in the header.
- **Desktop, Touch Tablet & Mobile Layouts**: Full multi-column tables and top navigation bar on desktop; touch-aware app-like bottom dock, expandable cards, and polished bottom-sheet modals on phones and touch tablets.
- **Installable App (PWA)**: Install directly from Chrome (Android/Desktop) or Safari (iOS → *Add to Home Screen*) for a full-screen app experience.
- **Day / Night Theme & Accessibility**: Instant light/dark mode toggle, and all modals close cleanly with **Escape** or **clicking outside**.

---

## Roles & Permissions Summary

| Role | What They Can Do |
|---|---|
| **Devotee (`user`)** | Plan 15-day menus, create/edit/delete menus, patterns & programs, confirm meal stock usage, view shopping lists, stock & Vaishnava calendar (once approved by Center Admin). |
| **Center Admin (`admin`)** | Everything a Devotee can do + approve pending center devotees, approve/reject center menus, manage stock purchases/counts, view Monthly/Daily Cost Analytics, request new centers. |
| **Super Admin (`sadmin`)** | Global oversight across all centers, Center-Wise Financial Reports, approve/pause/delete centers, manage global admins. |

---

## Local Setup & Deployment

### Prerequisites
- Node.js 18+ and a Firebase project (Auth + Firestore + Hosting) configured in `.env`.

### Run Locally & Tests
```powershell
npm install
npm test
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
