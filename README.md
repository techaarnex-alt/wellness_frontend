# Wellness Home front desk

Run `npm ci`, then `npm run dev`. Open the local URL printed by Vite. Run `npm run build` for a production bundle.

- Use the room board to view 36 rooms across three floors.
- Create future reservations or register walk-in guests. Overlapping reservations for the same room are blocked.
- Record advances, payments and additional charges in the guest folio. Print the folio from the stay details.
- Checkout sends the room to housekeeping. Mark the room ready after cleaning, or set it to maintenance.
- Use the guest register to look up stays and the reports tab to export payments by date.

The app stores records in the browser on the current device and site address. Clearing site data removes them. Use test data until server-side storage, staff authentication, access controls and backups are configured. Recorded payment entries are manual bookkeeping. Public booking, payment processing and external reservation channels require separate integrations.

## Staff and guest mode

For a local demo, run `npm run dev`. With no role passwords configured, the dashboard uses the existing browser records.

For a shared test, stop the server and set the role passwords in PowerShell before you restart. Set only the roles you want to enable. Each value must have at least 12 characters.

```powershell
$env:HOTEL_MANAGER_PASSWORD = Read-Host "Manager password" -MaskInput
$env:HOTEL_RECEPTION_PASSWORD = Read-Host "Reception password" -MaskInput
$env:HOTEL_HOUSEKEEPING_PASSWORD = Read-Host "Housekeeping password" -MaskInput
$env:HOTEL_ACCOUNTS_PASSWORD = Read-Host "Accounts password" -MaskInput
npm.cmd run dev
```

Open the address shown by Vite. The Guest site link opens `/?guest`. In shared mode the guest form writes into Booking inquiries, where reception can start a reservation. In demo mode it links to the hotel phone. Shared mode starts with its own file-based records under `.hotel-data/` and keeps the preceding file version. Manager can export the current record and audit history from Activity log. Existing browser records remain separate. Backups contain guest data and should be kept private.

The staff roles use one configured password per role. The prototype is intended for local testing with sample data. Public deployment with real guest data needs a production server, HTTPS, individual staff accounts, server-side record validation and operational backups. Booking holds, rates and folios are managed internally. A guest inquiry still needs reception confirmation.

The calendar allows reservation moves and opens the reservation for keyboard-based editing. Group reservations use the primary room plus any selected additional rooms. The weekday/weekend quote uses the arrival day, with an optional long-stay discount for the booking. Cash closing compares the entered count against all cash entries for the chosen business date.

## Desk tools

- Handover stores a note for the next shift and records acknowledgement.
- Long stays shows balance and deposit reminders. Record review keeps a folio snapshot and advances the review date. Charges and payments remain on the existing folio. Use Schedule linen change to open a work order.
- Reservation and stay forms save room preferences. The preferred floor sorts the room list first. Add any accessibility needs in the preferences field.
- Lost and found stores a storage location, optional photo and reference and named return. Supplies tracks counts, reorder levels, issues and purchase history.
- Approvals applies manager decisions to folios. Refund approvals record the refund in the ledger. The actual transfer is handled through the selected payment method outside the app.
- The printable emergency roster uses registered headcounts from active stays. The forecast shows projected overnight use for the next 7 or 30 days.
- Shared-mode checkouts generate a one-use feedback link and QR code on the folio. For a guest phone to reach it, print the folio using the address that phone can reach. Localhost links work only on the server computer. Feedback can also be recorded by staff in Desk tools.

## Invoices, night audit and direct booking

- Open a checked-out stay and choose **Issue invoice**. **Separate room and extras** issues two numbered documents when extras exist. Issued lines are snapshots. The folio still records payments and refunds separately. These are hotel invoice documents without an automatic GST breakdown.
- **Night audit** records expected and counted net payments for a past business date. Resolve pending arrivals or mark eligible reservations as no-shows before closing. The saved report is a snapshot. Later folio activity does not change it.
- For occupied rooms, use the folio transaction form to post a meal, laundry or room-service order. Record the order description and amount.
- Open a reserved or occupied folio to prepare a WhatsApp or email draft. Review and send it in your messaging app.
- In shared mode, the guest site checks availability and returns a room price for selected dates. Set `HOTEL_DIRECT_BOOKING=1` in the server environment and restart to allow confirmed one-room, pay-at-property bookings. Availability and price are rechecked at confirmation. Keep this setting off until the public deployment is ready. No payment is taken online.

Individual staff logins can be configured through the server-only `HOTEL_STAFF_JSON` environment variable. It accepts an object keyed by staff username, with each value containing a `role` and a unique `password` of at least 12 characters. Roles are `manager`, `reception`, `housekeeping` and `accounts`. Enter a username on the sign-in screen. Staff audit entries use that username. Keep credentials out of source control and set them through the server environment. Enable the legacy role passwords only if shared role sign-in is needed.

The server retains rolling daily copies of the preceding records file for up to seven weekdays, plus the immediate preceding file. Store additional backups securely outside the server. Online advances, automated message delivery and OTA integrations require provider configuration. Use verified property photos and amenities when preparing the public guest page.
