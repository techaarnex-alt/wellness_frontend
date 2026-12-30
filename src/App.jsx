import { useEffect, useRef, useState } from "react";
import {
  hotel, rooms, statuses, money, localDate, nextNoon, displayDate, stayDays,
  sum, bill, overlap, loadHotel, storageKey, deskQueue, quotedRate, invoiceBatch, nightReport,
} from "./hotel";
import "./app.css";
import { Calendar, Operations } from "./Operations";
import { api, FeedbackQr } from "./Portal";
import DeskTools from "./DeskTools";
import ActionQueue from "./ActionQueue";
import StaySearch from "./StaySearch";
import NightAudit from "./NightAudit";

const navigation = [
  ["Overview", "overview"], ["Desk tools", "desk"], ["Room board", "rooms"], ["Reservations", "reservations"],
  ["Guest register", "register"], ["Housekeeping", "housekeeping"], ["Reports", "reports"], ["Calendar", "calendar"], ["Rates", "rates"], ["Night audit", "night"], ["Guest services", "services"], ["Booking inquiries", "waitlist"], ["Accounts", "accounts"], ["Linen inventory", "inventory"], ["Activity log", "audit"],
];
const navigationGroups = [
  ["Front desk", ["overview", "desk", "rooms", "reservations", "calendar", "register", "waitlist"]],
  ["Hotel operations", ["housekeeping", "services", "inventory"]],
  ["Management", ["rates", "accounts", "night", "reports", "audit"]],
];
const icons = {
  desk: "M4 4h16v12H4z M2 20h20 M9 16v4m6-4v4 M8 8h8m-8 4h5",
  calendar: "M3 6h18v15H3z M3 10h18 M8 3v6m8-6v6 M7 14h2m3 0h2m3 0h2m-12 3h2m3 0h2",
  services: "M4 17a8 8 0 0 1 16 0 M12 9V6m-1 0h2 M2 20h20",
  inventory: "M4 6h16l1 3H3z M5 9v11h14V9 M10 13h4",
  waitlist: "M3 5h18v11H9l-4 4v-4H3z M7 9h10m-10 3h6",
  rates: "M3 4h8l10 10-7 7L3 10z M7 8h.01",
  accounts: "M3 5h15a2 2 0 0 1 2 2v2 M20 15v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M16 9h6v6h-6a3 3 0 0 1 0-6z M16 12h.01",
  night: "M20 15a8 8 0 0 1-11-11 8.5 8.5 0 1 0 11 11z M17 3v6m-3-3h6",
  audit: "M3 12a9 9 0 1 1 2.6 6.4 M3 6v6h6 M12 7v5l3 2",
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  rooms: "M3 18v-9m18 9v-5a2 2 0 0 0-2-2H3m0 5h18M7 11V7h5v4m0-4h5a2 2 0 0 1 2 2v2",
  reservations: "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z M14 9v1m0 4v1",
  register: "M4 3h16v18H4z M8 16a4 4 0 0 1 8 0 M14 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  housekeeping: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z",
  reports: "M4 3v17h17 M8 16v-4m5 4V7m5 9V4",
  occupied: "M3 18v-9m18 9v-5a2 2 0 0 0-2-2H3m0 5h18M7 11V7h5v4m0-4h5",
  money: "M5 5h14M5 9h14M7 5c9 0 9 8 0 8h-1l9 7",
  search: "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
};
function Icon({ name, size = 19 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}
function Badge({ status }) {
  return <span className={`badge ${status}`}><i />{statuses[status]}</span>;
}
function Dialog({ title, onClose, children, printable = false }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog className={printable ? "dialog printable" : "dialog"} ref={ref} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="dialog-head"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>×</button></div>
    {children}
  </dialog>;
}

const fields = [
  ["name", "Guest name", "text", true], ["mobile", "Mobile number", "tel", true],
  ["guardian", "Father’s / husband’s name", "text"], ["address", "Home address", "text"],
  ["thana", "Police station", "text"], ["district", "District", "text"],
  ["adults", "Adults", "number", true], ["children", "Children", "number"],
  ["relation", "Relation to patient", "text"], ["purpose", "Purpose of visit", "text"],
  ["idNo", "ID proof number", "text"], ["inAt", "Arrival", "datetime-local", true],
  ["expectedOut", "Expected departure", "datetime-local", true], ["rate", "Rate per day (₹)", "number", true],
  ["advance", "Advance (₹)", "number"], ["company", "Company / billing name", "text"], ["group", "Group name", "text"], ["preferences", "Room preferences / accessibility needs", "text"], ["billingInterval", "Billing review every (days)", "number"], ["depositTarget", "Deposit target (₹)", "number"],
];
const methods = ["Cash", "UPI", "Paytm", "Card", "Bank transfer"];
const today = () => localDate().slice(0, 10);
const csvCell = (value) => {
  const text = String(value ?? "");
  return '"' + (/^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
};

export default function App({ shared, setShared, onSignOut, portalMessage }) {
  const [local, setData] = useState(() => shared ? null : loadHotel());
  const data = shared?.data || local;
  const role = shared?.role || "manager";
  const [splitInvoice, setSplitInvoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const allowed = {
    manager: navigation.map(([, key]) => key),
    reception: ["overview", "rooms", "reservations", "calendar", "register", "housekeeping", "services", "waitlist", "desk"],
    housekeeping: ["housekeeping", "services", "inventory", "desk"],
    accounts: ["accounts", "night", "reports", "register"],
  }[role];
  const canBook = ["manager", "reception"].includes(role);
  const canSearch = allowed.includes("register");
  const [view, setView] = useState(allowed[0]);
  const [deskTab, setDeskTab] = useState("handover");
  const [floor, setFloor] = useState("all");
  const [preferredFloor, setPreferredFloor] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(null);
  const [departure, setDeparture] = useState("");
  const [entry, setEntry] = useState({ kind: "payment", label: "", amount: "", mode: "Cash" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reportDate, setReportDate] = useState(today);
  const { bookings, condition } = data;
  const live = bookings.filter((stay) => stay.status === "in");
  const reserved = bookings.filter((stay) => stay.status === "reserved");
  const active = (room) => live.find((stay) => stay.room === room);
  const due = (room) => reserved.filter((stay) => stay.room === room && stay.inAt.slice(0, 10) <= today()).sort((a, b) => a.inAt.localeCompare(b.inAt))[0];
  const roomStatus = (room) => active(room) ? "occupied" : condition[room] || (due(room) ? "reserved" : "ready");
  const ready = rooms.filter((room) => roomStatus(room) === "ready").length;
  const dirty = rooms.filter((room) => roomStatus(room) === "dirty").length;
  const maintenance = rooms.filter((room) => roomStatus(room) === "maintenance").length;
  const receipts = bookings.flatMap((stay) => stay.payments || []);
  const dailyPayments = receipts.filter((payment) => payment.at.slice(0, 10) === reportDate);
  const todaysArrivals = reserved.filter((stay) => stay.inAt.slice(0, 10) === today());
  const todaysDepartures = live.filter((stay) => stay.expectedOut.slice(0, 10) <= today());
  const current = bookings.find((stay) => stay.id === dialog?.id);
  const [cleanAssignee, setCleanAssignee] = useState("");
  const [cleanDue, setCleanDue] = useState("");
  useEffect(() => {
    if (!canSearch || dialog) return;
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setError("");
        setDialog({ kind: "search" });
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [canSearch, dialog]);

  async function commit(next, message) {
    if (saving) return false;
    if (shared) {
      setSaving(true);
      try {
        const patch = Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== data[key]));
        const result = await api("state", { version: shared.version, data: patch, action: message });
        if (result.version !== undefined) setShared(result);
        if (result.status !== 200) return fail(result.error);
        setError("");
        setNotice(message);
        return true;
      } catch {
        return fail("Could not save on the shared server. Try again.");
      } finally {
        setSaving(false);
      }
    }
    if (data.storageError) return fail("Saved records could not be read. Recover the browser data before making changes.");
    try {
      const latest = JSON.parse(localStorage.getItem(storageKey));
      if (latest && JSON.stringify(latest) !== JSON.stringify(data)) {
        setData(loadHotel());
        return fail("Another tab updated the records. Review the refreshed records and try again.");
      }
      localStorage.setItem(storageKey, JSON.stringify(next));
      setData(next);
      setError("");
      setNotice(message);
      return true;
    } catch {
      return fail("The browser could not save this change. Free up storage or enable site data, then retry.");
    }
  }
  function fail(message) {
    setError(message);
    return false;
  }
  function navigate(next, tab = "handover") {
    setDeskTab(tab);
    setView(next); setFilter("all"); setFloor("all"); setQuery(""); setError("");
  }
  function close() {
    setDialog(null); setForm(null); setError("");
  }
  function start(kind, room, existing, arrival) {
    const inAt = existing?.inAt || arrival || localDate();
    setError("");
    setPreferredFloor(existing?.preferredFloor || "");
    setForm(existing ? { ...existing, expectedOut: existing.expectedOut > inAt ? existing.expectedOut : nextNoon(inAt) } : {
      room: room || "", inAt, expectedOut: nextNoon(inAt), rate: quotedRate(data.rates, room, inAt, nextNoon(inAt)), adults: 1,
      children: 0, advance: 0, mode: "Cash", purpose: "Treatment (PGI)",
    });
    setDialog({ kind, id: existing?.id });
  }
  function startInquiry(request) {
    const inAt = request.arrival + "T14:00";
    setError("");
    setForm({
      requestId: request.id, room: "", name: request.name, mobile: request.mobile, inAt,
      expectedOut: request.departure + "T12:00", rate: 700, adults: 1, children: 0, advance: 0,
      mode: "Cash", group: request.rooms > 1 ? request.name : "",
    });
    setDialog({ kind: "reservation" });
  }
  function openStay(stay) {
    setSplitInvoice(false);
    setError("");
    setDeparture(stay.outAt || localDate());
    setEntry({ kind: "payment", label: "", amount: "", mode: "Cash" });
    setDialog({ kind: "stay", id: stay.id });
  }
  function updateStay(stay, message, roomCondition = condition) {
    return commit({ ...data, bookings: bookings.map((item) => item.id === stay.id ? stay : item), condition: roomCondition }, message);
  }
  async function save(event) {
    event.preventDefault();
    const { extraRooms = [], requestId, ...details } = form;
    const booking = { ...details, preferredFloor, room: Number(form.room), mobile: form.mobile.trim(), name: form.name.trim() };
    const checkIn = dialog.kind === "checkin";
    const change = dialog.kind === "amend";
    if (change && current.status !== "in") return fail("This stay is no longer checked in.");
    if (!booking.name || !/^\d{10}$/.test(booking.mobile)) return fail("Enter a guest name and a 10-digit mobile number.");
    if (booking.expectedOut <= booking.inAt) return fail("Expected departure must be after arrival.");
    if (checkIn && booking.inAt > localDate()) return fail("Use a reservation for future arrivals.");
    if (!rooms.includes(booking.room) || condition[booking.room] === "maintenance") return fail("Select a serviceable room.");
    if ((checkIn || change) && ((active(booking.room) && active(booking.room).id !== booking.id) || condition[booking.room] === "dirty")) return fail("This room must be vacant and clean before check-in.");
    if (overlap(bookings, booking.room, booking.inAt, booking.expectedOut, booking.id)) return fail("This room already has a stay or reservation overlapping these dates.");
    const payments = Number(booking.advance) > 0 ? [{ label: "Advance", amount: Number(booking.advance), mode: booking.mode, at: localDate() }] : [];
    const stay = { ...booking, id: booking.id || crypto.randomUUID(), status: checkIn || change ? "in" : "reserved", payments: booking.payments || payments };
    if (extraRooms.includes(booking.room)) return fail("Choose each room only once.");
    if (extraRooms.some((room) => !rooms.includes(room) || condition[room] === "maintenance" ||
      overlap(bookings, room, booking.inAt, booking.expectedOut))) return fail("An additional room is unavailable for these dates.");
    const group = booking.group || (extraRooms.length ? booking.name : "");
    const additional = extraRooms.map((room) => ({ ...stay, group, room, id: crypto.randomUUID(), rate: quotedRate(data.rates, room, booking.inAt, booking.expectedOut), advance: 0, payments: [] }));
    const next = booking.id ? bookings.map((item) => item.id === booking.id ? stay : item) : [...bookings, { ...stay, group }, ...additional];
    const requests = requestId && (data.requests || []).some((request) => request.id === requestId && request.state === "Pending") ? data.requests.map((request) => request.id === requestId ? { ...request, state: "Handled" } : request) : data.requests;
    const moved = change && current.room !== booking.room;
    if (await commit({ ...data, bookings: next, ...(requests !== data.requests ? { requests } : {}), condition: moved ? { ...condition, [current.room]: "dirty" } : condition },
      change ? "Stay updated." : checkIn ? "Guest checked in." : "Reservation saved.")) close();
  }
  async function moveReservation(id, room, day) {
    const stay = reserved.find((item) => item.id === id);
    if (!stay) return;
    const offset = Date.parse(day) - Date.parse(stay.inAt.slice(0, 10));
    const expectedDate = new Date(Date.parse(stay.expectedOut.slice(0, 10)) + offset).toISOString().slice(0, 10);
    const arrival = day + stay.inAt.slice(10);
    const expectedOut = expectedDate + stay.expectedOut.slice(10);
    if (condition[room] === "maintenance" || overlap(bookings, room, arrival, expectedOut, id)) return fail("That room is unavailable for the requested dates.");
    await updateStay({ ...stay, room, inAt: arrival, expectedOut }, "Reservation moved.");
  }
  async function runServerAction(path, params, message) {
    if (saving) return;
    setSaving(true);
    try {
      const result = await api(path, { ...params, version: shared.version });
      if (result.version !== undefined) setShared(result);
      if (result.status !== 201) return fail(result.error);
      setError("");
      setNotice(message);
    } catch {
      fail("Could not contact the hotel server. Try again.");
    } finally {
      setSaving(false);
    }
  }
  function issueInvoice() {
    if (shared) return runServerAction("invoice", { id: current.id, split: splitInvoice }, "Invoice issued.");
    const existing = data.invoices || [];
    if (existing.some((item) => item.stayId === current.id)) return;
    return commit({ ...data, invoices: [...existing, ...invoiceBatch(current, existing.length + 1, splitInvoice)] }, "Invoice issued.");
  }
  function closeBusinessDay(day, counted) {
    if (shared) return runServerAction("night-audit", { day, counted }, "Business date closed.");
    const existing = data.nightAudits || [];
    const report = nightReport(bookings, day);
    if (existing.some((item) => item.day === day) || report.pendingArrivals || day >= today()) return fail("This business date is unavailable for closing.");
    return commit({ ...data, nightAudits: [...existing, { ...report, counted, at: localDate(), by: "Local staff" }] }, "Business date closed.");
  }
  async function recordEntry(event) {
    event.preventDefault();
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) return fail("Enter a positive amount.");
    const service = ["Meal", "Laundry", "Room service"].includes(entry.kind);
    const key = entry.kind === "charge" || service ? "charges" : "payments";
    if (key === "charges" && !entry.label.trim()) return fail("Enter a description for the charge.");
    const refund = entry.kind === "refund";
    if (refund) return fail("Submit a refund request from Desk tools → Approvals.");
    if (refund && amount > sum(current.payments)) return fail("Refund cannot exceed payments received.");
    const item = { label: service ? entry.kind + " · " + entry.label.trim() : entry.label.trim() || "Payment", amount, ...(service ? { service: entry.kind } : {}), mode: entry.mode, at: localDate() };
    if (await updateStay({ ...current, [key]: [...(current[key] || []), item] }, key === "charges" ? "Charge added." : "Payment recorded.")) {
      setEntry({ ...entry, label: "", amount: "" });
    }
  }
  function checkOut() {
    if (!departure || departure < current.inAt || departure > localDate()) return fail("Enter a departure between arrival and the current time.");
    updateStay({ ...current, status: "out", outAt: departure, total: bill(current, departure), ...(shared ? { feedbackToken: crypto.randomUUID() } : {}) },
      "Guest checked out. Room sent to housekeeping.", { ...condition, [current.room]: "dirty" });
  }
  function openCleaning(room) {
    setCleanAssignee("");
    setCleanDue("");
    setError("");
    setDialog({ kind: "cleaning", room });
  }
  async function assignCleaning(event) {
    event.preventDefault();
    const room = dialog.room;
    const assignee = cleanAssignee.trim();
    if (!assignee) return fail("Enter a staff name.");
    if (roomStatus(room) !== "dirty") return fail("This room no longer needs cleaning.");
    const tasks = data.tasks || [];
    if (tasks.some((task) => task.room === room && task.type === "Cleaning" && task.state === "Open")) {
      return fail("A cleaning work order already exists for this room. See Guest services.");
    }
    const task = { id: crypto.randomUUID(), room, type: "Cleaning", notes: "Room turnover cleaning", assignee, due: cleanDue, state: "Open" };
    if (await commit({ ...data, tasks: [...tasks, task] }, "Cleaning assigned for room " + room + ".")) close();
  }
  async function setCondition(room, status) {
    if (active(room)) return fail("Check the guest out before changing this room’s condition.");
    if (status === "maintenance" && reserved.some((stay) => stay.room === room)) {
      return fail("Move or cancel this room’s reservations before marking it for maintenance.");
    }
    const next = { ...condition, [room]: status };
    if (status === "ready") delete next[room];
    if (await commit({ ...data, condition: next }, `Room ${room} marked ${statuses[status].toLowerCase()}.`)) close();
  }
  function exportReport() {
    const rows = [["Time", "Room", "Reference", "Description", "Method", "Amount"]];
    bookings.forEach((stay) => stay.payments?.filter((item) => item.at.slice(0, 10) === reportDate)
      .forEach((item) => rows.push([item.at, stay.room, stay.id, item.label, item.mode, item.amount])));
    const url = URL.createObjectURL(new Blob(["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `wellness-home-payments-${reportDate}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function stayList(items, empty) {
    return items.length ? <div className="table-wrap"><table><thead><tr>
      {["Guest", "Room", "Arrival", "Departure", "Paid", "Status", "Details"].map((label) => <th key={label}>{label}</th>)}
    </tr></thead><tbody>{items.map((stay) => <tr key={stay.id}>
      <td><strong>{stay.name}</strong><small>{stay.mobile}</small></td><td>{stay.room}</td>
      <td>{displayDate(stay.inAt)}</td><td>{displayDate(stay.outAt || stay.expectedOut)}</td>
      <td>{money(sum(stay.payments))}</td><td><Badge status={stay.status} /></td>
      <td><button className="button light" onClick={() => openStay(stay)}>Open</button></td>
    </tr>)}</tbody></table></div> : <div className="empty"><Icon name="reservations" size={24} /><p>{empty}</p></div>;
  }
  function activity(items, empty) {
    return items.length ? items.map((stay) => <button className="activity" key={stay.id} onClick={() => openStay(stay)}>
      <span><strong>{stay.name}</strong><small>Room {stay.room}</small></span><span>{displayDate(stay.status === "in" ? stay.expectedOut : stay.inAt)}</span>
    </button>) : <div className="empty"><Icon name="reservations" size={23} /><p>{empty}</p></div>;
  }
  const heading = navigation.find((item) => item[1] === view)[0];
  const shownRooms = rooms.filter((room) => (floor === "all" || Math.floor(room / 100) === Number(floor)) &&
    (filter === "all" || roomStatus(room) === filter));
  const filteredStays = bookings.filter((stay) => (view !== "reservations" || stay.status === "reserved") &&
    (filter === "all" || stay.status === filter) &&
    `${stay.name} ${stay.room} ${stay.mobile}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => view === "reservations" ? a.inAt.localeCompare(b.inAt) : b.inAt.localeCompare(a.inAt));

  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><div className="monogram">W</div><div><strong>Wellness Home</strong><small>HOTEL MANAGEMENT</small></div></div>
      <nav aria-label="Main navigation">{navigationGroups.map(([group, keys]) => {
        const links = keys.filter((key) => allowed.includes(key));
        return links.length > 0 && <div className="nav-group" key={group}><div className="nav-group-label">{group}</div>{links.map((key) =>
          <button key={key} aria-current={view === key ? "page" : undefined} onClick={() => navigate(key)}><Icon name={key} />{navigation.find((item) => item[1] === key)[0]}</button>)}</div>;
      })}</nav>
      <div className="property"><span className="property-dot" /><div><strong>Lucknow property</strong><small>Near SGPGI</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb">Operations <span>/</span> <strong>{heading}</strong></div>
        {canSearch && <button className="button search-trigger" onClick={() => { setError(""); setDialog({ kind: "search" }); }}><Icon name="search" size={17} /><span>Search stays</span><kbd>Ctrl K</kbd></button>}
        <div className="header-date">{shared && <button className="button light" onClick={onSignOut}>Sign out</button>}<a className="button light" href="?guest">Guest site</a>{new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}<span className="avatar" aria-hidden="true">WH</span></div>
      </header>
      <main>
        <div className="page-head"><div><h1>{view === "overview" ? "Front desk overview" : heading}</h1><p>{{
          overview: "Monitor rooms, guest arrivals and departures at Wellness Home.",
          rooms: "View room availability and open a stay or room action.", reservations: "Manage upcoming bookings and guest arrivals.",
          register: "Search guest records and open receipts.", housekeeping: "Track rooms that need cleaning or maintenance.",
          reports: "Review room occupancy and payments received.",
        }[view]}</p></div>{canBook && <div className="actions">
          <button className="button secondary" onClick={() => start("reservation")}>New reservation</button>
          <button className="button primary" onClick={() => start("checkin", rooms.find((room) => roomStatus(room) === "ready"))}>+ New check-in</button>
        </div>}</div>
        {portalMessage && <p className="feedback error" role="alert">{portalMessage}</p>}
        {saving && <p className="feedback" role="status">Saving changes…</p>}
        {data.storageError && <p className="feedback error" role="alert">Saved records could not be read. Changes are disabled to preserve those records.</p>}
        {notice && <div className="feedback" role="status">{notice}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice("")}>×</button></div>}
        {!dialog && error && <p className="feedback error" role="alert">{error}</p>}
        {(view === "overview" || view === "reports") && <div className="metrics">
          {[
            ["Ready rooms", ready, `of ${rooms.length} total rooms`, "rooms", "green"],
            ["Occupied", live.length, `${Math.round(live.length / rooms.length * 100)}% occupancy`, "occupied", "blue"],
            ["Upcoming reservations", reserved.length, `${todaysArrivals.length} arriving today`, "reservations", "gold"],
            ["Collected today", money(sum(receipts.filter((item) => item.at.slice(0, 10) === today()))), "Recorded payments", "money", "purple"],
          ].map(([label, value, hint, icon, color]) => <div className="metric" key={label}>
            <div className="metric-top"><span>{label}</span><span className={`metric-icon ${color}`}><Icon name={icon} size={18} /></span></div>
            <strong>{value}</strong><small>{hint}</small>
          </div>)}
        </div>}
        {view === "night" && <NightAudit data={data} onCloseDay={closeBusinessDay} busy={saving} />}
        {view === "desk" && <DeskTools initialTab={deskTab} data={data} commit={commit} role={role} onOpen={openStay} onError={fail} />}
        {view === "calendar" && <Calendar bookings={bookings} onOpen={openStay} onMove={moveReservation} onCreate={(room, day) => start("reservation", room, null, day + "T14:00")} />}
        {["rates", "services", "waitlist", "accounts", "inventory"].includes(view) && <Operations key={view} view={view} data={data} commit={commit} onReserve={startInquiry} />}
        {view === "audit" && <section className="panel"><div className="panel-head"><h2>Staff activity</h2>
          {shared && <button className="button secondary" onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify({ data, audit: shared.audit }, null, 2)], { type: "application/json" }));
            const link = document.createElement("a");
            link.href = url; link.download = "wellness-home-backup.json"; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>Download backup</button>}
          </div>{shared?.audit?.length ? <div className="table-wrap"><table><thead><tr><th>Time</th><th>Role</th><th>Action</th></tr></thead><tbody>{[...shared.audit].reverse().map((item, index) => <tr key={index}><td>{displayDate(item.at)}</td><td>{item.actor}</td><td>{item.action}</td></tr>)}</tbody></table></div> : <div className="empty">Shared staff activity will appear here.</div>}</section>}
        {view === "overview" && <ActionQueue groups={deskQueue(data, localDate(), allowed)} onNavigate={navigate} onOpen={openStay} />}
        {view === "overview" && <div className="overview-grid">
          <section className="panel room-summary"><div className="panel-head"><div><h2>Room status</h2><p>Availability across all 3 floors</p></div><button className="button light" onClick={() => navigate("rooms")}>View room board →</button></div>
            <div className="room-bar" aria-label="Room distribution">{[[ready, "ready"], [live.length, "occupied"], [rooms.length - ready - live.length - dirty - maintenance, "reserved"], [dirty, "dirty"], [maintenance, "maintenance"]].map(([count, status]) => count > 0 && <span key={status} className={status} style={{ flex: count }} />)}</div>
            <div className="status-summary">{["ready", "occupied", "reserved", "dirty", "maintenance"].map((status) => <div key={status}><Badge status={status} /><strong>{rooms.filter((room) => roomStatus(room) === status).length}</strong></div>)}</div>
          </section>
          <section className="panel housekeeping-summary"><div className="panel-head"><div><h2>Housekeeping</h2><p>Rooms requiring attention</p></div><span className="metric-icon gold"><Icon name="housekeeping" /></span></div>
            <div className="summary-line"><span>Needs cleaning</span><strong>{dirty}</strong></div><div className="summary-line"><span>Under maintenance</span><strong>{maintenance}</strong></div>
            <button className="button light" onClick={() => navigate("housekeeping")}>Open housekeeping →</button>
          </section>
          <section className="panel"><div className="panel-head"><h2>Today’s arrivals</h2><strong>{todaysArrivals.length}</strong></div>{activity(todaysArrivals, "No arrivals scheduled for today.")}</section>
          <section className="panel"><div className="panel-head"><h2>Departures due</h2><strong>{todaysDepartures.length}</strong></div>{activity(todaysDepartures, "No departures due today.")}</section>
        </div>}
        {view === "rooms" && <section className="panel">
          <div className="panel-head"><h2>Rooms</h2><div className="actions"><select aria-label="Floor" value={floor} onChange={(event) => setFloor(event.target.value)}><option value="all">All floors</option>{[1, 2, 3].map((number) => <option value={number} key={number}>Floor {number}</option>)}</select>
          <select aria-label="Room status" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{["ready", "occupied", "reserved", "dirty", "maintenance"].map((status) => <option key={status} value={status}>{statuses[status]}</option>)}</select></div></div>
          {[1, 2, 3].map((number) => {
            const group = shownRooms.filter((room) => Math.floor(room / 100) === number);
            return group.length > 0 && <div className="floor" key={number}><h3>Floor {number}</h3><div className="room-grid">{group.map((room) => {
              const status = roomStatus(room);
              const stay = active(room) || (status === "reserved" ? due(room) : null);
              const next = reserved.filter((item) => item.room === room).sort((a, b) => a.inAt.localeCompare(b.inAt))[0];
              const pendingClean = (data.tasks || []).some((task) => task.room === room && task.type === "Cleaning" && task.state === "Open");
              return <article className={"room-tile " + status} key={room}>
                <button className="room-tile-main" onClick={() => {
                  if (stay) openStay(stay);
                  else { setError(""); setDialog({ kind: "room", room }); }
                }} aria-label={"Open room " + room + ", " + statuses[status]}>
                  <span className="room-tile-heading"><strong>{room}</strong><Badge status={status} /></span>
                  {stay && <small>{stay.name}</small>}
                </button>
                {next && <button className="room-next" onClick={() => openStay(next)}><span>Next arrival</span><strong>{displayDate(next.inAt)}</strong></button>}
                {canBook && <div className="room-tile-actions">
                  {status === "ready" && <button className="button light" onClick={() => start("checkin", room)}>Check in</button>}
                  {status === "occupied" && <><button className="button light" onClick={() => openStay(stay)}>Checkout folio</button><button className="button light" onClick={() => start("amend", room, stay)}>Change room</button></>}
                  {status === "dirty" && (pendingClean ? <button className="button light" onClick={() => navigate("services")}>View cleaning jobs</button> : <button className="button light" onClick={() => openCleaning(room)}>Assign cleaning</button>)}
                </div>}
              </article>;
            })}</div></div>;
          })}
          {!shownRooms.length && <div className="empty">No rooms match these filters.</div>}
        </section>}
        {(view === "reservations" || view === "register") && <section className="panel">
          <div className="panel-head"><h2>{view === "reservations" ? "Upcoming reservations" : "Guest records"}</h2><div className="actions">
            <label className="search"><Icon name="search" size={16} /><input aria-label="Search guest records" placeholder="Name, room or mobile" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            {view === "register" && <select aria-label="Stay status" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{["in", "out", "reserved", "cancel"].map((status) => <option key={status} value={status}>{statuses[status]}</option>)}</select>}
          </div></div>{stayList(filteredStays, "No matching guest records.")}</section>}
        {view === "housekeeping" && <section className="panel"><div className="panel-head"><h2>Room conditions</h2><select aria-label="Room condition" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">Needs attention</option>{["dirty", "maintenance", "ready"].map((status) => <option value={status} key={status}>{statuses[status]}</option>)}
        </select></div><div className="room-grid">{rooms.filter((room) => filter === "all" ? ["dirty", "maintenance"].includes(roomStatus(room)) : roomStatus(room) === filter).map((room) =>
          <button className={`room-card ${roomStatus(room)}`} key={room} onClick={() => setDialog({ kind: "room", room })}><strong>{room}</strong><Badge status={roomStatus(room)} /></button>)}</div>
          {!(filter === "all" ? dirty + maintenance : rooms.filter((room) => roomStatus(room) === filter).length) && <div className="empty"><Icon name="housekeeping" size={24} /><p>No rooms to display.</p></div>}
        </section>}
        {view === "reports" && <section className="panel occupancy"><div className="panel-head"><h2>Seven-day occupancy</h2></div>
          {Array.from({ length: 7 }, (_, index) => {
            const date = new Date(reportDate + "T12:00");
            date.setDate(date.getDate() - 6 + index);
            const day = localDate(date).slice(0, 10);
            const recorded = new Set(bookings.filter((stay) => ["in", "out"].includes(stay.status) &&
              stay.inAt.slice(0, 10) <= day && (stay.outAt || localDate()).slice(0, 10) >= day).map((stay) => stay.room)).size;
            return <div className="occupancy-row" key={day}><span>{date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span><meter min="0" max={rooms.length} value={recorded} aria-label={"Rooms used on " + day} /><strong>{recorded}/{rooms.length}</strong></div>;
          })}
          <p>Rooms used at any time on each date, based on recorded stays.</p>
        </section>}
        {view === "reports" && <section className="panel"><div className="panel-head"><div><h2>Payment report</h2><p>{dailyPayments.length} payments · {money(sum(dailyPayments))} received</p></div><div className="actions"><input aria-label="Report date" type="date" value={reportDate} onChange={(event) => setReportDate(event.target.value)} /><button className="button secondary" onClick={exportReport}>Export CSV</button></div></div>
          {dailyPayments.length ? <div className="table-wrap"><table><thead><tr><th>Time</th><th>Description</th><th>Method</th><th>Amount</th></tr></thead><tbody>{dailyPayments.map((payment, index) => <tr key={index}><td>{displayDate(payment.at)}</td><td>{payment.label}</td><td>{payment.mode}</td><td>{money(payment.amount)}</td></tr>)}</tbody></table></div> : <div className="empty"><Icon name="reports" size={24} /><p>No payments recorded on this date.</p></div>}
        </section>}
      </main>
    </div>
    {dialog?.kind === "search" && <Dialog title="Search stays" onClose={close}><StaySearch bookings={bookings} onOpen={openStay} /></Dialog>}
    {dialog?.kind === "cleaning" && <Dialog title={"Assign cleaning · Room " + dialog.room} onClose={close}>
      <form onSubmit={assignCleaning}><div className="fields">
        <label>Staff name<input required autoFocus maxLength={80} value={cleanAssignee} onChange={(event) => setCleanAssignee(event.target.value)} /></label>
        <label>Due by<input type="datetime-local" value={cleanDue} onChange={(event) => setCleanDue(event.target.value)} /></label>
      </div>{error && <p className="feedback error" role="alert">{error}</p>}
      <div className="actions dialog-actions"><button type="button" className="button secondary" onClick={close}>Close</button><button className="button primary" disabled={saving}>Assign cleaning</button></div></form>
    </Dialog>}
    {form && <Dialog title={dialog.kind === "checkin" ? "Guest check-in" : dialog.kind === "amend" ? "Change room or extend stay" : current ? "Edit reservation" : "New reservation"} onClose={close}>
      <form onSubmit={save}><div className="fields"><label>Preferred floor<select value={preferredFloor} onChange={(event) => setPreferredFloor(event.target.value)}><option value="">Any floor</option>{[1, 2, 3].map((floor) => <option key={floor} value={floor}>Floor {floor}</option>)}</select></label><label>Room<select required value={form.room} onChange={(event) => {
        const room = event.target.value;
        setForm({ ...form, room, ...(!current ? { rate: quotedRate(data.rates, room, form.inAt, form.expectedOut) } : {}) });
      }}>
        <option value="">Select room</option>{[...rooms].sort((a, b) => Number(Math.floor(b / 100) === Number(preferredFloor)) - Number(Math.floor(a / 100) === Number(preferredFloor))).filter((room) => condition[room] !== "maintenance" && (dialog.kind !== "checkin" || (!active(room) && condition[room] !== "dirty"))).map((room) => <option key={room}>{room}</option>)}</select></label>
        {!current && dialog.kind === "reservation" && <label>Additional rooms for group
          <select multiple value={(form.extraRooms || []).map(String)} onChange={(event) => setForm({ ...form, extraRooms: Array.from(event.target.selectedOptions, (option) => Number(option.value)) })}>
            {rooms.filter((room) => room !== Number(form.room) && condition[room] !== "maintenance" && !overlap(bookings, room, form.inAt, form.expectedOut)).map((room) => <option key={room}>{room}</option>)}
          </select></label>}
        {fields.filter(([key]) => dialog.kind === "amend" ? ["expectedOut", "preferences", "billingInterval", "depositTarget"].includes(key) : key !== "advance" || !current).map(([key, label, type, required]) => <label key={key}>{label}<input type={type} required={required || (dialog.kind === "checkin" && ["guardian", "address", "idNo"].includes(key))}
          min={type === "number" ? (key === "adults" ? 1 : 0) : undefined} step={["rate", "advance", "depositTarget"].includes(key) ? "0.01" : undefined} value={form[key] ?? ""}
          onChange={(event) => { const value = event.target.value; const next = { ...form, [key]: value, ...(key === "inAt" && value && form.expectedOut <= value ? { expectedOut: nextNoon(value) } : {}) };
            if (!current && data.rates && ["inAt", "expectedOut"].includes(key) && next.inAt && next.expectedOut) next.rate = quotedRate(data.rates, next.room, next.inAt, next.expectedOut);
            setForm(next); }} /></label>)}
        {!current && <label>Payment method<select value={form.mode} onChange={(event) => setForm({ ...form, mode: event.target.value })}>{methods.map((method) => <option key={method}>{method}</option>)}</select></label>}
      </div>{error && <p className="feedback error" role="alert">{error}</p>}
      <div className="actions dialog-actions"><button className="button secondary" type="button" onClick={close}>Close</button><button className="button primary">{dialog.kind === "checkin" ? "Check in" : dialog.kind === "amend" ? "Save changes" : "Save reservation"}</button></div></form>
    </Dialog>}
    {dialog?.kind === "room" && <Dialog title={`Room ${dialog.room}`} onClose={close}>
      <Badge status={roomStatus(dialog.room)} />{error && <p className="feedback error" role="alert">{error}</p>}
      <div className="actions dialog-actions">
        {canBook && roomStatus(dialog.room) === "ready" && <button className="button primary" onClick={() => start("checkin", dialog.room)}>Check in</button>}
        {roomStatus(dialog.room) !== "ready" && <button className="button primary" onClick={() => setCondition(dialog.room, "ready")}>Mark ready</button>}
        {roomStatus(dialog.room) !== "dirty" && <button className="button secondary" onClick={() => setCondition(dialog.room, "dirty")}>Needs cleaning</button>}
        {roomStatus(dialog.room) !== "maintenance" && <button className="button secondary" onClick={() => setCondition(dialog.room, "maintenance")}>Mark maintenance</button>}
      </div>
    </Dialog>}
    {dialog?.kind === "invoice" && current && (() => {
      const invoice = (data.invoices || []).find((item) => item.number === dialog.number);
      if (!invoice) return null;
      return <Dialog title="Invoice" onClose={close} printable>
        <div className="receipt"><div className="receipt-head"><div><h3>{hotel.name}</h3><p>{hotel.address}<br />{hotel.phone}</p></div><strong>{invoice.number}</strong></div>
          <dl>{[["Issued", displayDate(invoice.at)], ["Billed to", invoice.company || invoice.guest], ["Guest", invoice.guest], ["Room", invoice.room],
            ["Arrival", displayDate(invoice.arrival)], ["Departure", displayDate(invoice.departure)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <table><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>{invoice.lines.map((line, index) => <tr key={index}><td>{line.label}</td><td>{money(line.amount)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th>{money(invoice.total)}</th></tr></tfoot></table>
        </div>
        <div className="actions dialog-actions no-print"><button className="button secondary" onClick={() => openStay(current)}>Back to folio</button><button className="button primary" onClick={() => window.print()}>Print invoice</button></div>
      </Dialog>;
    })()}
    {dialog?.kind === "stay" && current && (() => {
      const out = current.outAt || (current.status === "in" && departure >= current.inAt ? departure : current.expectedOut);
      const total = current.total ?? bill(current, out);
      const paid = sum(current.payments);
      const balance = Math.round((total - paid) * 100) / 100;
      const invoices = (data.invoices || []).filter((item) => item.stayId === current.id);
      const editable = canBook && ["in", "out", "reserved", "cancel"].includes(current.status);
      return <Dialog title={current.status === "reserved" ? "Reservation details" : "Guest folio"} onClose={close} printable>
        <div className="receipt"><div className="receipt-head"><div><h3>{hotel.name}</h3><p>{hotel.address}<br />{hotel.phone}</p></div><Badge status={current.status} /></div>
          <dl>{[
            ["Reference", current.id.slice(-8).toUpperCase()], ["Guest", current.name], ["Room", current.room],
            ["Mobile", current.mobile], ...(current.preferences ? [["Room preferences", current.preferences]] : []), ...(current.preferredFloor ? [["Preferred floor", current.preferredFloor]] : []), ...(current.company ? [["Billing name", current.company]] : []), ...(current.group ? [["Group", current.group]] : []), ["Arrival", displayDate(current.inAt)], ["Departure", displayDate(out)],
            ["Room charges", `${stayDays(current.inAt, out)} × ${money(current.rate)}`],
            ["Additional charges", money(sum(current.charges))], [current.status === "out" ? "Total bill" : "Estimated bill", money(total)],
            ["Payments received", money(paid)], [balance < 0 ? "Refund due" : "Balance due", money(Math.abs(balance))],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          {[...(current.charges || []), ...(current.payments || [])].length > 0 && <ul className="ledger">
            {[...(current.charges || [])].map((item, index) => <li key={`charge-${index}`}><span>{item.label} · Charge</span><strong>{money(item.amount)}</strong></li>)}
            {[...(current.payments || [])].map((item, index) => <li key={`payment-${index}`}><span>{item.label} · {item.mode}</span><strong>{money(item.amount)}</strong></li>)}
          </ul>}
          <p className="receipt-note">Standard checkout is 12:00 noon. Extra beds are unavailable.</p>
          {current.status === "out" && current.feedbackToken && role !== "accounts" && <FeedbackQr token={current.feedbackToken} />}
          <div className="signature"><span>Guest signature</span><span>Manager</span></div>
        </div>
        {["manager", "accounts", "reception"].includes(role) && current.status === "out" && <div className="actions operation-table no-print">
          {invoices.length ? invoices.map((item) => <button className="button light" key={item.number} onClick={() => setDialog({ kind: "invoice", id: current.id, number: item.number })}>{item.number}</button>) : <>
            <label className="inline-check"><input type="checkbox" checked={splitInvoice} onChange={(event) => setSplitInvoice(event.target.checked)} />Separate room and extras</label>
            <button className="button secondary" disabled={saving} onClick={issueInvoice}>Issue invoice</button>
          </>}
        </div>}
        {editable && <form className="entry no-print" onSubmit={recordEntry}>
          <label>Transaction<select value={entry.kind} onChange={(event) => setEntry({ ...entry, kind: event.target.value })}><option value="payment">Payment</option>{current.status === "in" && <><option value="charge">Additional charge</option>{["Meal", "Laundry", "Room service"].map((service) => <option key={service}>{service}</option>)}</>}</select></label>
          <label>Description<input value={entry.label} onChange={(event) => setEntry({ ...entry, label: event.target.value })} /></label>
          <label>Amount (₹)<input type="number" required min="0.01" step="0.01" value={entry.amount} onChange={(event) => setEntry({ ...entry, amount: event.target.value })} /></label>
          {entry.kind === "payment" && <label>Method<select value={entry.mode} onChange={(event) => setEntry({ ...entry, mode: event.target.value })}>{methods.map((method) => <option key={method}>{method}</option>)}</select></label>}
          <button className="button secondary">Add entry</button>
        </form>}
        {current.status === "in" && <label className="no-print departure">Actual departure<input type="datetime-local" required value={departure} onChange={(event) => setDeparture(event.target.value)} /></label>}
        {error && <p className="feedback error no-print" role="alert">{error}</p>}
        <div className="actions dialog-actions no-print">
          <button className="button secondary" onClick={() => window.print()}>Print folio</button>
          {canBook && ["reserved", "in"].includes(current.status) && /^\d{10}$/.test(current.mobile || "") && (() => {
            const text = current.status === "reserved"
              ? "Hello " + current.name + ", your Wellness Home reservation (" + current.id.slice(-8).toUpperCase() + ") is scheduled for " + displayDate(current.inAt) + ". Address: " + hotel.address + ". For help, call " + hotel.phone + "."
              : "Hello " + current.name + ", a reminder from Wellness Home that checkout is scheduled for " + displayDate(current.expectedOut) + ". Contact reception if you need assistance.";
            return <div className="actions"><a className="button light" href={"https://wa.me/91" + current.mobile + "?text=" + encodeURIComponent(text)} target="_blank" rel="noreferrer">WhatsApp draft</a><a className="button light" href={"mailto:?subject=" + encodeURIComponent("Wellness Home stay") + "&body=" + encodeURIComponent(text)}>Email draft</a></div>;
          })()}
          {canBook && current.status === "reserved" && <>
            <button className="button secondary" onClick={() => start("reservation", current.room, current)}>Edit reservation</button>
            <button className="button secondary" onClick={() => { if (window.confirm("Cancel this reservation?")) updateStay({ ...current, status: "cancel" }, "Reservation cancelled."); }}>Cancel reservation</button>
            {current.inAt < localDate() && <button className="button secondary" onClick={() => {
              if (window.confirm("Mark this reservation as a no-show?")) updateStay({ ...current, status: "cancel", noShow: true }, "Reservation marked as no-show.");
            }}>Mark no-show</button>}
            <button className="button primary" onClick={() => start("checkin", current.room, { ...current, inAt: localDate() })}>Check in</button>
          </>}
          {canBook && current.status === "in" && <><button className="button secondary" onClick={() => start("amend", current.room, current)}>Change room / extend</button><button className="button primary" onClick={checkOut}>Check out</button></>}
        </div>
      </Dialog>;
    })()}
  </div>;
}
