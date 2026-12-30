import { mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync, existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { feedbackCategories, availableRooms, validDay, localDate, invoiceBatch, nightReport, paymentMethods } from "./src/hotel.js";

const home = resolve(".hotel-data");
const file = resolve(home, "records.json");
const blank = () => ({ version: 0, data: { bookings: [], condition: {} }, audit: [] });
const sessions = new Map();
const attempts = new Map();
const publicBookings = new Map();
const deskKeys = ["handover", "lostItems", "supplies", "supplyLog"];
const roles = {
  manager: ["bookings", "condition", "tasks", "requests", "rates", "closings", "linen", ...deskKeys, "approvals", "feedback"],
  reception: ["bookings", "condition", "tasks", "requests", ...deskKeys, "approvals", "feedback"],
  housekeeping: ["condition", "tasks", "linen", ...deskKeys],
  accounts: ["closings"],
};
const safeEqual = (a, b) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : blank();
}
function save(previous, data, actor, action) {
  mkdirSync(home, { recursive: true });
  const next = {
    version: previous.version + 1, data,
    audit: [...previous.audit.slice(-999), { at: new Date().toISOString(), actor, action }],
  };
  if (existsSync(file)) {
    copyFileSync(file, resolve(home, "records.previous.json"));
    const daily = resolve(home, "backup-" + new Date().getUTCDay() + ".json");
    if (!existsSync(daily) || new Date(statSync(daily).mtimeMs).toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10)) copyFileSync(file, daily);
  }
  const temporary = resolve(home, "records.tmp");
  writeFileSync(temporary, JSON.stringify(next, null, 2), { mode: 0o600 });
  renameSync(temporary, file);
  return next;
}
function visible(record, role) {
  if (role === "accounts") return {
    version: record.version, audit: [], data: {
      condition: record.data.condition, closings: record.data.closings || [], invoices: record.data.invoices || [], nightAudits: record.data.nightAudits || [],
      bookings: record.data.bookings.map(({ guardian, idNo, thana, district, relation, purpose, address, feedbackToken, ...stay }) => stay),
    },
  };
  if (role !== "housekeeping") return { ...record, audit: role === "manager" ? record.audit : [] };
  return { version: record.version, audit: [], data: {
    bookings: record.data.bookings.filter((stay) => ["in", "reserved"].includes(stay.status)).map(({ id, room, status, inAt, expectedOut }) => ({ id, room, status, inAt, expectedOut })),
    condition: record.data.condition, tasks: record.data.tasks || [], linen: record.data.linen || {},
    ...Object.fromEntries(deskKeys.map((key) => [key, record.data[key] || []])),
  } };
}
async function payload(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 4_000_000) throw new Error("Request too large.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function staffUsers() {
  const input = JSON.parse(process.env.HOTEL_STAFF_JSON || "{}");
  return Object.entries(input).filter(([name, user]) => /^[a-z0-9._-]{2,40}$/i.test(name) &&
    user && Object.hasOwn(roles, user.role) && typeof user.password === "string" && user.password.length >= 12);
}

export function hotelServer() {
  function configure(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = req.url.split("?")[0];
      if (!path.startsWith("/api/hotel/")) return next();
      const send = (status, result) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(result)); };
      let staff;
      try { staff = staffUsers(); } catch { return send(503, { error: "Staff configuration is invalid." }); }
      const canLogin = staff.length > 0 || Object.keys(roles).some((role) => (process.env["HOTEL_" + role.toUpperCase() + "_PASSWORD"] || "").length >= 12);
      if (req.method === "POST" && req.headers.origin) {
        try { if (new URL(req.headers.origin).host !== req.headers.host) return send(403, { error: "Invalid origin." }); }
        catch { return send(403, { error: "Invalid origin." }); }
      }
      if (path === "/api/hotel/config" && req.method === "GET") return send(200, { shared: canLogin, direct: canLogin && process.env.HOTEL_DIRECT_BOOKING === "1" });
      if (!canLogin) return send(503, { error: "Shared storage is disabled." });
      const token = (req.headers.cookie || "").match(/(?:^|; )hotel_session=([^;]+)/)?.[1];
      const session = sessions.get(token);
      const role = session?.expires > Date.now() ? session.role : null;
      try {
        if (path === "/api/hotel/login" && req.method === "POST") {
          const address = req.socket.remoteAddress;
          const last = attempts.get(address) || { count: 0, until: 0 };
          if (last.until > Date.now() && last.count >= 8) return send(429, { error: "Too many login attempts. Try again in a minute." });
          const input = await payload(req);
          const username = typeof input.username === "string" ? input.username.trim() : "";
          const individual = staff.find(([name]) => name === username)?.[1];
          const loginRole = username ? individual?.role : input.role;
          const password = username ? individual?.password : process.env["HOTEL_" + String(loginRole).toUpperCase() + "_PASSWORD"];
          if (!Object.hasOwn(roles, loginRole) || !password || password.length < 12 || typeof input.password !== "string" || !safeEqual(password, input.password)) {
            attempts.set(address, last.until > Date.now() ? { ...last, count: last.count + 1 } : { count: 1, until: Date.now() + 60_000 });
            return send(401, { error: "Invalid staff credentials." });
          }
          attempts.delete(address);
          if (token) sessions.delete(token);
          const id = randomUUID();
          sessions.set(id, { role: loginRole, actor: username || loginRole, expires: Date.now() + 8 * 3600_000 });
          res.setHeader("Set-Cookie", `hotel_session=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${req.socket.encrypted ? "; Secure" : ""}`);
          return send(200, { role: loginRole, ...visible(read(), loginRole) });
        }
        if (["/api/hotel/availability", "/api/hotel/reserve"].includes(path) && req.method === "POST") {
          const input = await payload(req);
          const { arrival, departure } = input;
          const nights = (Date.parse(departure) - Date.parse(arrival)) / 86400000;
          if (!validDay(arrival) || !validDay(departure) || arrival < localDate().slice(0, 10) || nights < 1 || nights > 90) {
            return send(400, { error: "Choose a stay of 1?90 nights starting today or later." });
          }
          const current = read();
          const available = availableRooms(current.data, arrival, departure);
          if (path.endsWith("/availability")) {
            const offers = available.map(({ category, rate, total }) => ({ category, rate, total }));
            return send(200, { offers: offers.filter((item, index) => offers.findIndex((offer) => offer.category === item.category) === index).map((item) => ({
              ...item, available: offers.filter((offer) => offer.category === item.category && offer.total === item.total).length,
            })) });
          }
          if (process.env.HOTEL_DIRECT_BOOKING !== "1") return send(403, { error: "Please contact reception for booking confirmation." });
          if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 100 || typeof input.mobile !== "string" || !/^\d{10}$/.test(input.mobile)) return send(400, { error: "Enter a guest name and a 10-digit mobile number." });
          const address = req.socket.remoteAddress;
          const previous = publicBookings.get(address);
          if (previous > Date.now()) return send(429, { error: "Please wait before booking another room from this connection or call reception." });
          if (current.data.bookings.some((stay) => stay.status === "reserved" && stay.mobile === input.mobile && stay.inAt.startsWith(arrival))) return send(409, { error: "A reservation already exists for this mobile number and arrival date. Please call reception." });
          const offer = available.find((item) => item.category === input.category && item.total === input.total);
          if (!offer) return send(409, { error: "Availability or price changed. Please search again." });
          const stay = { id: randomUUID(), room: offer.room, name: input.name.trim(), mobile: input.mobile, inAt: arrival + "T14:00",
            expectedOut: departure + "T12:00", adults: 1, children: 0, status: "reserved", rate: offer.rate, source: "Direct website", payments: [] };
          save(current, { ...current.data, bookings: [...current.data.bookings, stay] }, "guest", "Direct reservation created");
          publicBookings.set(address, Date.now() + 60_000);
          return send(201, { reference: stay.id.slice(-8).toUpperCase(), total: offer.total });
        }
        if (path === "/api/hotel/inquiry" && req.method === "POST") {
          const input = await payload(req);
          const validDate = (date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
          if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 100 || !/^\d{10}$/.test(input.mobile) || !validDate(input.arrival) || !validDate(input.departure) || input.departure <= input.arrival || !Number.isInteger(input.rooms) || input.rooms < 1 || input.rooms > 36) {
            return send(400, { error: "Check your name, mobile number, dates and room count." });
          }
          const current = read();
          const requests = current.data.requests || [];
          if (requests.filter((item) => item.state === "Pending").length >= 500) return send(429, { error: "Please call the hotel to inquire." });
          save(current, { ...current.data, requests: [...requests, { id: randomUUID(), name: input.name.trim(), mobile: String(input.mobile), arrival: input.arrival, departure: input.departure, rooms: input.rooms, state: "Pending", notes: "Website inquiry" }] }, "guest", "Booking inquiry");
          return send(201, { ok: true });
        }
        if (path === "/api/hotel/feedback" && req.method === "POST") {
          const input = await payload(req);
          if (typeof input.token !== "string" || !/^[a-f0-9-]{36}$/i.test(input.token) ||
              !Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5 ||
              typeof input.comment !== "string" || input.comment.length > 500) {
            return send(400, { error: "Enter a valid rating and a comment of up to 500 characters." });
          }
          const current = read();
          const stay = current.data.bookings.find((item) => item.status === "out" && item.feedbackToken === input.token);
          if (!stay || stay.feedbackReceived) return send(410, { error: "This feedback link has expired or was already used." });
          const data = {
            ...current.data,
            bookings: current.data.bookings.map((item) => item.id === stay.id ? { ...stay, feedbackReceived: true } : item),
            feedback: [...(current.data.feedback || []), { id: randomUUID(), at: new Date().toISOString(), room: stay.room, rating: input.rating, category: feedbackCategories.includes(input.category) ? input.category : "General", comment: input.comment.trim(), state: "Open", source: "Guest" }],
          };
          save(current, data, "guest", "Guest feedback received");
          return send(201, { ok: true });
        }
        if (!role) return send(401, { error: "Sign in to continue." });
        if (path === "/api/hotel/logout" && req.method === "POST") {
          sessions.delete(token);
          res.setHeader("Set-Cookie", "hotel_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
          return send(200, { ok: true });
        }
        if (path === "/api/hotel/invoice" && req.method === "POST") {
          if (!["manager", "accounts", "reception"].includes(role)) return send(403, { error: "Invoice access is restricted." });
          const input = await payload(req);
          const current = read();
          if (input.version !== current.version) return send(409, { error: "Records changed. Review the folio and retry.", role, ...visible(current, role) });
          const invoices = current.data.invoices || [];
          if (invoices.some((item) => item.stayId === input.id)) return send(409, { error: "This folio already has an invoice." });
          const stay = current.data.bookings.find((item) => item.id === input.id);
          if (!stay || stay.status !== "out") return send(400, { error: "Checkout must be completed first." });
          const issued = invoiceBatch(stay, invoices.length + 1, input.split === true);
          return send(201, { role, ...visible(save(current, { ...current.data, invoices: [...invoices, ...issued] }, session.actor || role, "Issued " + issued.map((item) => item.number).join(", ")), role) });
        }
        if (path === "/api/hotel/night-audit" && req.method === "POST") {
          if (!["manager", "accounts"].includes(role)) return send(403, { error: "Night audit access is restricted." });
          const input = await payload(req);
          const current = read();
          if (input.version !== current.version) return send(409, { error: "Records changed. Review the figures and retry.", role, ...visible(current, role) });
          const audits = current.data.nightAudits || [];
          if (!validDay(input.day) || input.day >= localDate().slice(0, 10) || audits.some((item) => item.day === input.day) ||
              paymentMethods.some((method) => !Number.isFinite(input.counted?.[method]))) {
            return send(400, { error: "Select an unclosed past date and enter each counted payment amount." });
          }
          const report = nightReport(current.data.bookings, input.day);
          if (report.pendingArrivals) return send(409, { error: "Resolve pending arrivals before closing this business date." });
          const audit = { ...report, counted: input.counted, at: localDate(), by: session.actor || role };
          return send(201, { role, ...visible(save(current, { ...current.data, nightAudits: [...audits, audit] }, session.actor || role, "Closed business day " + input.day), role) });
        }
        if (path !== "/api/hotel/state") return send(404, { error: "Unknown operation." });
        if (req.method === "GET") return send(200, { role, ...visible(read(), role) });
        if (req.method !== "POST") return send(405, { error: "Method unavailable." });
        const input = await payload(req);
        const current = read();
        if (input.version !== current.version) return send(409, { error: "Records changed. Review the updated information and retry.", role, ...visible(current, role) });
        if (!input.data || typeof input.data !== "object" || Array.isArray(input.data)) return send(400, { error: "Invalid records." });
        const changed = Object.keys(input.data);
        if (!changed.length || changed.some((key) => !roles[role].includes(key))) return send(403, { error: "Your staff role cannot make this change." });
        const objects = ["rates", "condition", "linen"];
        if (changed.some((key) => objects.includes(key) ? (!input.data[key] || typeof input.data[key] !== "object" || Array.isArray(input.data[key])) : !Array.isArray(input.data[key]))) {
          return send(400, { error: "Invalid record format." });
        }
        if (role === "housekeeping" && input.data.condition && current.data.bookings.some((stay) => stay.status === "in" && input.data.condition[stay.room] !== current.data.condition[stay.room])) {
          return send(400, { error: "Occupied rooms cannot be modified by housekeeping." });
        }
        if (role === "reception" && input.data.approvals) {
          const existing = current.data.approvals || [];
          const incoming = input.data.approvals;
          if (JSON.stringify(incoming.slice(0, existing.length)) !== JSON.stringify(existing) ||
              incoming.slice(existing.length).some((item) => item?.state !== "Pending")) {
            return send(403, { error: "Manager access is required to review approval requests." });
          }
        }
        if (input.data.bookings) {
          const previousById = new Map(current.data.bookings.map((stay) => [stay.id, stay]));
          const incoming = input.data.bookings;
          if (incoming.some((stay) => !stay || typeof stay.id !== "string") ||
              new Set(incoming.map((stay) => stay.id)).size !== incoming.length) {
            return send(400, { error: "Invalid booking records." });
          }
          if (role === "reception") {
            if (incoming.length < previousById.size || [...previousById.keys()].some((id) => !incoming.some((stay) => stay.id === id))) {
              return send(403, { error: "Reception cannot remove booking records." });
            }
            for (const stay of incoming) {
              const previous = previousById.get(stay.id);
              for (const key of ["payments", "charges"]) {
                const prior = previous?.[key] || [];
                const entries = stay[key] || [];
                if (!Array.isArray(entries) || JSON.stringify(entries.slice(0, prior.length)) !== JSON.stringify(prior) ||
                    entries.slice(prior.length).some((entry) => !entry || !Number.isFinite(entry.amount) || entry.amount <= 0)) {
                  return send(403, { error: "Refunds and ledger corrections require manager approval." });
                }
              }
              if (previous && Number(stay.rate) < Number(previous.rate)) return send(403, { error: "Rate reductions require manager approval." });
            }
          }
        }
        const action = typeof input.action === "string" ? input.action.slice(0, 120) : "Records updated";
        return send(200, { role, ...visible(save(current, { ...current.data, ...input.data }, session.actor || role, action), role) });
      } catch {
        return send(400, { error: "The server could not process this request." });
      }
    });
  }
  return { name: "wellness-hotel-records", configureServer: configure, configurePreviewServer: configure };
}
