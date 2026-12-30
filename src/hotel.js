export const hotel = {
  name: "Wellness Home",
  address: "Manniganj, Saraswatipuram (near SGPGI), Raebareli Road, Lucknow 226014",
  phone: "0522-2668669 · 73888 80469",
};

export const rooms = [1, 2, 3].flatMap((floor) =>
  Array.from({ length: 12 }, (_, index) => floor * 100 + index + 1)
);

export const statuses = {
  ready: "Ready", occupied: "Occupied", reserved: "Reserved",
  dirty: "Needs cleaning", maintenance: "Maintenance",
  in: "Checked in", out: "Checked out", cancel: "Cancelled",
};

export const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0,
}).format(value);

export function localDate(date = new Date()) {
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function nextNoon(arrival) {
  const date = new Date(arrival);
  date.setDate(date.getDate() + 1);
  date.setHours(12, 0, 0, 0);
  return localDate(date);
}

export const displayDate = (value) => value ? new Date(value).toLocaleString("en-IN", {
  dateStyle: "medium", timeStyle: "short",
}) : "—";

export function stayDays(arrival, departure) {
  const start = new Date(arrival);
  const end = new Date(departure);
  const day = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const late = end.getHours() * 60 + end.getMinutes() > 720;
  return Math.max(1, (day(end) - day(start)) / 86_400_000 + Number(late));
}

export const sum = (entries = []) => Math.round(entries.reduce((total, item) => total + Number(item.amount), 0) * 100) / 100;
export const bill = (stay, departure) => Math.round(
  (stayDays(stay.inAt, departure) * Number(stay.rate) + sum(stay.charges)) * 100
) / 100;

export function overlap(bookings, room, arrival, departure, except) {
  return bookings.some((stay) => stay.id !== except && stay.room === Number(room) &&
    ["in", "reserved"].includes(stay.status) &&
    arrival < stay.expectedOut && stay.inAt < departure);
}

export const storageKey = "wellness-home.front-desk.v1";

export function loadHotel() {
  const empty = { bookings: [], condition: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved) return empty;
    if (!Array.isArray(saved.bookings) || !saved.condition) throw new Error("Invalid data");
    return saved;
  } catch {
    return { ...empty, storageError: true };
  }
}

const amount = (value) => Math.round(Number(value) * 100) / 100;

export function decisionPatch(data, request, approved) {
  if (request.state !== "Pending") throw new Error("This request has already been reviewed.");
  const approvals = data.approvals.map((item) => item.id === request.id ? {
    ...item, state: approved ? "Approved" : "Declined", decidedAt: localDate(),
  } : item);
  if (!approved) return { approvals };
  const stay = data.bookings.find((item) => item.id === request.stayId);
  if (!stay) throw new Error("The stay was not found.");
  const { type, reason, when, mode } = request;
  const value = amount(request.amount);
  const open = ["in", "reserved"].includes(stay.status);
  const update = { ...stay };
  if (type === "Refund") {
    if (!(value > 0) || value > sum(stay.payments)) throw new Error("The refund exceeds the payments on this folio.");
    update.payments = [...(stay.payments || []), { amount: -value, label: "Refund · " + reason, mode, at: localDate() }];
  } else if (type === "Discount" || type === "Complimentary stay") {
    if (!open || (type === "Discount" && (!(value > 0) || value > Number(stay.rate)))) throw new Error("Check the current room rate and stay status.");
    update.rate = type === "Complimentary stay" ? 0 : amount(Number(stay.rate) - value);
  } else if (type === "Bill adjustment") {
    if (stay.status !== "in" || !value || bill(stay, stay.expectedOut) + value < 0) throw new Error("Enter a valid adjustment for an occupied room.");
    update.charges = [...(stay.charges || []), { label: "Adjustment · " + reason, amount: value, at: localDate() }];
  } else {
    const early = type === "Early check-in";
    if (!when || (early ? stay.status !== "reserved" || when >= stay.inAt : !open || when <= stay.expectedOut)) {
      throw new Error("The requested time must extend the current reservation or stay.");
    }
    if (early) update.inAt = when;
    else update.expectedOut = when;
    if (overlap(data.bookings, stay.room, update.inAt, update.expectedOut, stay.id)) throw new Error("The room is booked at the requested time.");
    if (value > 0) update.charges = [...(stay.charges || []), { label: type, amount: value, at: localDate() }];
  }
  return { approvals, bookings: data.bookings.map((item) => item.id === stay.id ? update : item) };
}

export function deskQueue(data, now, allowed) {
  const { bookings, condition, requests = [], tasks = [], approvals = [], feedback = [] } = data;
  const dueRooms = bookings.filter((stay) => stay.status === "reserved" && stay.inAt.slice(0, 10) <= now.slice(0, 10));
  return [
    { id: "departures", title: "Overdue checkouts", view: "register",
      items: bookings.filter((stay) => stay.status === "in" && stay.expectedOut < now).map((stay) => ({ id: stay.id, label: "Room " + stay.room + " · " + stay.name, detail: "Due " + displayDate(stay.expectedOut), stay })) },
    { id: "arrival-rooms", title: "Arrival rooms needing attention", view: "reservations",
      items: dueRooms.flatMap((stay) => {
        const problem = condition[stay.room] || (bookings.some((item) => item.room === stay.room && item.status === "in") ? "occupied" : null);
        return problem ? [{ id: stay.id, label: "Room " + stay.room + " · " + stay.name, detail: statuses[problem], stay }] : [];
      }) },
    { id: "inquiries", title: "Pending booking inquiries", view: "waitlist",
      items: requests.filter((item) => item.state === "Pending").map((item) => ({ id: item.id, label: item.name, detail: item.arrival + " · " + item.rooms + (Number(item.rooms) === 1 ? " room" : " rooms") })) },
    { id: "balances", title: "Unpaid checkout balances", view: "register",
      items: bookings.filter((stay) => stay.status === "out").flatMap((stay) => {
        const balance = Math.round((Number(stay.total) - sum(stay.payments)) * 100) / 100;
        return balance > 0 ? [{ id: stay.id, label: "Room " + stay.room + " · " + stay.name, detail: money(balance) + " due", stay }] : [];
      }) },
    { id: "work", title: "Maintenance and overdue work", view: "services",
      items: tasks.filter((item) => item.state === "Open" && (item.type === "Maintenance" || (item.due && item.due <= now))).map((item) => ({ id: item.id, label: "Room " + item.room + " · " + item.type, detail: item.notes })) },
    { id: "approvals", title: "Pending approvals", view: "desk", tab: "approval",
      items: approvals.filter((item) => item.state === "Pending").map((item) => ({ id: item.id, label: item.type, detail: item.reason })) },
    { id: "feedback", title: "Open low-rated feedback", view: "desk", tab: "feedback",
      items: feedback.filter((item) => item.state === "Open" && item.rating <= 3).map((item) => ({ id: item.id, label: (item.room ? "Room " + item.room + " · " : "") + item.rating + "/5", detail: item.comment || "No comment" })) },
  ].filter((group) => allowed.includes(group.view)).map((group) => ({ ...group, items: group.items.slice().reverse() }));
}

export const feedbackCategories = ["General", "Cleanliness", "Staff service", "Room comfort", "Facilities", "Value"];

export function feedbackSummary(items) {
  const rated = items.filter((item) => Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5);
  return {
    count: rated.length,
    average: rated.length ? (rated.reduce((total, item) => total + item.rating, 0) / rated.length).toFixed(1) : null,
    lowOpen: rated.filter((item) => item.rating <= 3 && item.state === "Open").length,
    bands: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: rated.filter((item) => item.rating === rating).length })),
  };
}
export function findStays(bookings, query, limit = 12) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return bookings.filter((stay) => {
    const searchable = [stay.name, stay.mobile, stay.room, stay.id, stay.group, stay.company, statuses[stay.status]].join(" ").toLowerCase();
    return terms.every((term) => searchable.includes(term));
  }).sort((a, b) => {
    const rank = { in: 0, reserved: 1, out: 2, cancel: 3 };
    return (rank[a.status] ?? 4) - (rank[b.status] ?? 4) || (b.inAt || "").localeCompare(a.inAt || "");
  }).slice(0, limit);
}
export const paymentMethods = ["Cash", "UPI", "Paytm", "Card", "Bank transfer"];

export function invoiceBatch(stay, sequence, split, at = localDate()) {
  if (stay.status !== "out" || !stay.outAt) throw new Error("Check the guest out before issuing an invoice.");
  const nights = stayDays(stay.inAt, stay.outAt);
  const roomLine = { label: "Room " + stay.room + " · " + nights + " day(s)", amount: Math.round(nights * Number(stay.rate) * 100) / 100 };
  const extras = (stay.charges || []).map(({ label, amount }) => ({ label, amount }));
  const sets = split && extras.length ? [[roomLine], extras] : [[roomLine, ...extras]];
  return sets.map((lines, index) => ({
    number: "WH-" + String(sequence + index).padStart(6, "0"), stayId: stay.id, at,
    guest: stay.name, company: stay.company || "", room: stay.room, arrival: stay.inAt,
    departure: stay.outAt, lines, total: sum(lines),
  }));
}

export function nightReport(bookings, day) {
  const payments = bookings.flatMap((stay) => stay.payments || []).filter((entry) => entry.at?.slice(0, 10) === day);
  const departed = bookings.filter((stay) => stay.status === "out" && stay.outAt?.startsWith(day));
  return {
    day,
    arrivals: bookings.filter((stay) => ["in", "out"].includes(stay.status) && stay.inAt.startsWith(day)).length,
    departures: departed.length,
    pendingArrivals: bookings.filter((stay) => stay.status === "reserved" && stay.inAt.startsWith(day)).length,
    roomRevenue: sum(departed.map((stay) => ({ amount: stayDays(stay.inAt, stay.outAt) * Number(stay.rate) }))),
    extras: sum(departed.flatMap((stay) => stay.charges || [])),
    net: sum(payments),
    methods: Object.fromEntries(paymentMethods.map((method) => [method, sum(payments.filter((entry) => entry.mode === method))])),
  };
}

export function validDay(day) {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
}

export function availableRooms(data, arrival, departure, category) {
  const inAt = arrival + "T14:00";
  const expectedOut = departure + "T12:00";
  const vacant = rooms.filter((room) => data.condition[room] !== "maintenance" &&
    !overlap(data.bookings, room, inAt, expectedOut) &&
    !data.bookings.some((stay) => stay.room === room && stay.status === "in" && stay.expectedOut <= localDate()));
  return vacant.map((room) => {
    const floor = Math.floor(room / 100);
    const rate = quotedRate(data.rates, room, inAt, expectedOut);
    return { room, category: data.rates?.[floor]?.category || "Standard", rate, total: bill({ inAt, rate }, expectedOut) };
  }).filter((item) => !category || item.category === category).sort((a, b) => a.rate - b.rate);
}

export function quotedRate(rates, room, arrival, departure) {
  const rule = rates?.[Math.floor(Number(room) / 100)];
  if (!rule) return 700;
  const weekend = [0, 6].includes(new Date(arrival).getDay());
  const base = Number(weekend ? rule.weekend : rule.standard);
  const discount = stayDays(arrival, departure) >= Number(rule.minimum) ? Number(rule.discount) : 0;
  return Math.round(base * (100 - discount)) / 100;
}

