import { useState } from "react";
import { bill, displayDate, localDate, money, rooms, sum, decisionPatch, feedbackCategories, feedbackSummary } from "./hotel";

const panels = [
  ["handover", "Handover"], ["longstay", "Long stays"], ["lost", "Lost and found"],
  ["emergency", "Emergency roster"], ["supply", "Supplies"], ["approval", "Approvals"],
  ["feedback", "Guest feedback"], ["forecast", "Forecast"],
];
const categories = ["Refund", "Discount", "Complimentary stay", "Bill adjustment", "Early check-in", "Late checkout"];
const dayOf = (date) => localDate(date).slice(0, 10);
const addDays = (value, days) => {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return localDate(date);
};
function Table({ headings, rows, empty = "No records yet." }) {
  return rows.length ? <div className="table-wrap operation-table"><table><thead><tr>{headings.map((heading) => <th key={heading}>{heading}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody></table></div> : <p className="empty">{empty}</p>;
}

export default function DeskTools({ data, commit, role, initialTab = "handover", onOpen, onError }) {
  const [tab, setTab] = useState(initialTab);
  const [draft, setDraft] = useState({});
  const [forecastDays, setForecastDays] = useState(7);
  const [filter, setFilter] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [photoBusy, setPhotoBusy] = useState(false);
  const { bookings, handover = [], lostItems = [], supplies = [], supplyLog = [], approvals = [], feedback = [] } = data;
  const tabs = panels.filter(([key]) => role !== "housekeeping" || ["handover", "lost", "supply"].includes(key));
  const feedbackStats = feedbackSummary(feedback);
  const filteredFeedback = feedback.filter((item) => (categoryFilter === "all" || (item.category || "General") === categoryFilter) && (feedbackFilter === "all" || (feedbackFilter === "low" ? item.rating <= 3 : item.state === feedbackFilter)));
  const active = bookings.filter((stay) => stay.status === "in");
  const bind = (key, fallback = "") => ({ value: draft[key] ?? fallback, onChange: (event) => setDraft({ ...draft, [key]: event.target.value }) });
  function changeTab(name) { setTab(name); setDraft({}); setFilter(""); }
  async function save(patch, message, clear = false) {
    if (await commit({ ...data, ...patch }, message)) { if (clear) setDraft({}); }
  }
  const add = (key, item, message) => save({ [key]: [...(data[key] || []), { id: crypto.randomUUID(), at: localDate(), ...item }] }, message, true);
  const map = (key, id, patch, message) => save({ [key]: data[key].map((item) => item.id === id ? { ...item, ...patch } : item) }, message);
  async function attachPhoto(event) {
    const file = event.target.files?.[0];
    setDraft((item) => ({ ...item, image: "" }));
    if (!file) return;
    if (file.size > 5_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      event.target.value = "";
      return onError("Choose a JPEG, PNG or WebP photo up to 5 MB.");
    }
    setPhotoBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const image = canvas.toDataURL("image/jpeg", 0.68);
      if (image.length > 90_000) throw new Error("Choose a smaller photo.");
      setDraft((item) => ({ ...item, image }));
    } catch {
      onError("Could not attach this photo. Try a smaller JPEG or PNG.");
    } finally {
      setPhotoBusy(false);
    }
  }
  function handle(event, callback) { event.preventDefault(); return callback(); }
  const text = (key) => draft[key]?.trim() || "";
  const number = (key) => Number(draft[key] || 0);
  const button = (label, action, primary = false) => <button type="button" className={primary ? "button primary" : "button light"} onClick={action}>{label}</button>;
  const type = draft.type || categories[0];
  const isTime = ["Early check-in", "Late checkout"].includes(type);
  const now = localDate();
  const selectedSupply = supplies.find((item) => item.id === draft.stockId);

  return <div className="desk-tools">
    <nav className="desk-tabs no-print" aria-label="Desk tools">{tabs.map(([key, label]) => <button key={key} className={tab === key ? "button primary" : "button secondary"} aria-current={tab === key ? "page" : undefined} onClick={() => changeTab(key)}>{label}</button>)}</nav>
    <section className={tab === "emergency" ? "panel roster-print" : "panel"}>
      {tab === "handover" && <>
        <h2>Shift handover</h2>
        <form onSubmit={(event) => handle(event, () => add("handover", { from: text("from"), to: text("to"), note: text("note"), priority: draft.priority || "Normal" }, "Handover posted."))}>
          <div className="fields"><label>From / shift<input required maxLength={80} {...bind("from")} /></label><label>For / next shift<input required maxLength={80} {...bind("to")} /></label>
          <label>Priority<select {...bind("priority", "Normal")}><option>Normal</option><option>Urgent</option></select></label><label>Pending work<input required maxLength={300} {...bind("note")} /></label></div>
          <button className="button primary">Post handover</button>
        </form>
        <Table headings={["Posted", "From", "For", "Priority", "Pending work", "Acknowledgement"]} rows={[...handover].reverse().map((item) => ({ id: item.id, cells: [
          displayDate(item.at), item.from, item.to, item.priority, item.note, item.ack ? displayDate(item.ack) : button("Acknowledge", () => map("handover", item.id, { ack: localDate(), acknowledgedBy: role }, "Handover acknowledged.")),
        ] }))} />
      </>}
      {tab === "longstay" && <>
        <h2>Long stays and billing reminders</h2>
        <p className="desk-copy">Review active stays of at least seven nights or stays with a custom billing schedule.</p>
        <Table headings={["Room", "Guest", "Next review", "Accrued through today", "Deposit target", "Action"]} rows={active.filter((stay) => stay.billingInterval || stay.expectedOut >= addDays(stay.inAt, 7)).map((stay) => {
          const review = stay.nextBilling || addDays(stay.inAt, Number(stay.billingInterval) || 7);
          const accrued = bill(stay, stay.inAt > now ? stay.inAt : now);
          const paid = sum(stay.payments);
          return { id: stay.id, cells: [
            stay.room, stay.name, (review <= now ? "Due · " : "") + displayDate(review), money(Math.max(0, accrued - paid)) + " due",
            stay.depositTarget ? money(stay.depositTarget) + (paid < Number(stay.depositTarget) ? " · short " + money(Number(stay.depositTarget) - paid) : " · met") : "—",
            <div className="actions">{button("Open folio", () => onOpen(stay))}{button("Record review", () => save({ bookings: bookings.map((item) => item.id === stay.id ? { ...item, nextBilling: addDays(review > now ? review : now, Number(stay.billingInterval) || 7), billingReviews: [...(item.billingReviews || []), { at: now, accrued, paid }] } : item) }, "Next billing review scheduled."))}
              {button("Schedule linen change", () => {
                if ((data.tasks || []).some((task) => task.room === stay.room && task.type === "Linen" && task.state === "Open")) return onError("This room already has an open linen work order.");
                add("tasks", { room: stay.room, type: "Linen", notes: "Scheduled long-stay linen change", state: "Open", due: localDate() }, "Linen change added to guest services.");
              })}
            </div>,
          ] };
        })} />
      </>}
      {tab === "lost" && <>
        <h2>Lost and found</h2>
        <form onSubmit={(event) => handle(event, () => add("lostItems", { item: text("item"), room: draft.room, storage: text("storage"), photo: text("photo"), image: draft.image || "", state: "Stored" }, "Found item recorded."))}>
          <div className="fields"><label>Item description<input required maxLength={200} {...bind("item")} /></label><label>Room<select {...bind("room")}><option value="">Common area</option>{rooms.map((room) => <option key={room}>{room}</option>)}</select></label>
          <label>Storage location<input required maxLength={100} {...bind("storage")} /></label><label>Photo reference<input maxLength={200} {...bind("photo")} placeholder="Optional reference" /></label>
          <label>Item photo<input key={lostItems.length} type="file" accept="image/jpeg,image/png,image/webp" onChange={attachPhoto} /></label>
          {draft.image && <img className="found-photo" src={draft.image} alt="Selected found item" />}</div><button className="button primary" disabled={photoBusy}>Log found item</button>
        </form>
        <div className="desk-search"><input aria-label="Search found items" placeholder="Search item or room" value={filter} onChange={(event) => setFilter(event.target.value)} /></div>
        <Table headings={["Found", "Item", "Room", "Storage", "Photo reference", "Handover"]} rows={[...lostItems].reverse().filter((item) => [item.item, item.room].join(" ").toLowerCase().includes(filter.trim().toLowerCase())).map((item) => ({ id: item.id, cells: [
          displayDate(item.at), item.item, item.room || "Common area", item.storage, item.image ? <div><img className="found-photo" src={item.image} alt={item.item} />{item.photo && <small>{item.photo}</small>}</div> : item.photo || "—",
          item.state === "Returned" ? "Returned to " + item.recipient + " · " + displayDate(item.returnedAt) : button("Record return", () => {
            const recipient = window.prompt("Name of the person receiving the item");
            if (recipient?.trim()) map("lostItems", item.id, { state: "Returned", recipient: recipient.trim().slice(0, 100), returnedAt: localDate() }, "Item return recorded.");
          }),
        ] }))} />
      </>}
      {tab === "emergency" && <>
        <div className="panel-head"><h2>Emergency room roster</h2><div className="no-print">{button("Print roster", () => window.print())}</div></div>
        <p className="desk-copy">{displayDate(now)} · {active.length} occupied rooms · {active.reduce((count, stay) => count + Number(stay.adults || 0) + Number(stay.children || 0), 0)} registered occupants</p>
        <Table headings={["Floor", "Room", "Registered guest", "Adults", "Children"]} rows={[...active].sort((a, b) => a.room - b.room).map((stay) => ({ id: stay.id, cells: [
          Math.floor(stay.room / 100), stay.room, stay.name, stay.adults || 0, stay.children || 0,
        ] }))} />
      </>}
      {tab === "supply" && <>
        <h2>Supplies and purchasing</h2>
        <form onSubmit={(event) => handle(event, () => {
          if (supplies.some((item) => item.name.toLowerCase() === text("name").toLowerCase())) return onError("This item already exists. Use the movement form.");
          add("supplies", { name: text("name"), unit: text("unit"), stock: number("stock"), minimum: number("minimum") }, "Supply item created.");
        })}><div className="fields"><label>Item<input required maxLength={80} {...bind("name")} /></label><label>Unit<input required maxLength={30} {...bind("unit")} placeholder="Bottles" /></label>
          <label>Opening stock<input type="number" min="0" step="1" required {...bind("stock", 0)} /></label><label>Minimum stock<input type="number" min="0" step="1" required {...bind("minimum", 0)} /></label></div>
          <button className="button primary">Add stock item</button></form>
        <Table headings={["Item", "Stock", "Minimum", "Status"]} rows={supplies.map((item) => ({ id: item.id, cells: [item.name, item.stock + " " + item.unit, item.minimum, item.stock <= item.minimum ? "Reorder" : "In stock"] }))} />
        {supplies.length > 0 && <form onSubmit={(event) => handle(event, () => {
          if (!selectedSupply) return;
          const purchase = (draft.movement || "Purchase") === "Purchase";
          const quantity = number("quantity");
          const stock = selectedSupply.stock + (purchase ? quantity : -quantity);
          if (stock < 0) return onError("This issue exceeds the available stock.");
          save({ supplies: supplies.map((item) => item.id === selectedSupply.id ? { ...item, stock } : item),
            supplyLog: [...supplyLog, { id: crypto.randomUUID(), at: localDate(), name: selectedSupply.name, purchase, quantity, supplier: purchase ? text("supplier") : "", cost: purchase ? number("cost") : 0 }] }, "Stock movement recorded.", true);
        })}><div className="fields">
          <label>Stock item<select required {...bind("stockId")}><option value="">Select item</option>{supplies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Movement<select {...bind("movement", "Purchase")}><option>Purchase</option><option>Issue</option></select></label>
          <label>Quantity<input type="number" min="1" step="1" required {...bind("quantity")} /></label>
          {draft.movement !== "Issue" && <><label>Supplier<input required maxLength={100} {...bind("supplier")} /></label><label>Total cost (₹)<input type="number" min="0" step="0.01" required {...bind("cost")} /></label></>}
          </div><button className="button primary">Record movement</button></form>}
        <Table headings={["Date", "Item", "Movement", "Quantity", "Supplier", "Cost"]} rows={[...supplyLog].reverse().map((item) => ({ id: item.id, cells: [displayDate(item.at), item.name, item.purchase ? "Purchase" : "Issue", item.quantity, item.supplier || "—", item.purchase ? money(item.cost) : "—"] }))} />
      </>}
      {tab === "approval" && <>
        <h2>Manager approvals</h2>
        <form onSubmit={(event) => handle(event, () => add("approvals", { type, stayId: draft.stayId, amount: number("amount"), when: draft.when, mode: draft.mode || "Cash", reason: text("reason"), state: "Pending" }, "Approval requested."))}>
          <div className="fields"><label>Stay<select required {...bind("stayId")}><option value="">Select folio</option>{[...bookings].reverse().map((stay) => <option value={stay.id} key={stay.id}>{stay.room} · {stay.name} · {stay.status}</option>)}</select></label>
          <label>Request<select {...bind("type", categories[0])}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          {type !== "Complimentary stay" && <label>{isTime ? "Optional fee (₹)" : type === "Discount" ? "Discount per night (₹)" : "Amount (₹)"}<input type="number" required={!isTime} min={type === "Bill adjustment" ? undefined : isTime ? 0 : 0.01} step="0.01" {...bind("amount")} /></label>}
          {isTime && <label>Requested time<input type="datetime-local" required {...bind("when")} /></label>}
          {type === "Refund" && <label>Refund method<select {...bind("mode", "Cash")}>{["Cash", "UPI", "Paytm", "Card", "Bank transfer"].map((method) => <option key={method}>{method}</option>)}</select></label>}
          <label>Reason<input required maxLength={200} {...bind("reason")} /></label></div><button className="button primary">Request approval</button>
        </form>
        <Table headings={["Date", "Room", "Request", "Reason", "Amount", "Requested time", "Status"]} rows={[...approvals].reverse().map((item) => ({ id: item.id, cells: [
          displayDate(item.at), bookings.find((stay) => stay.id === item.stayId)?.room || "—", item.type, item.reason, money(item.amount), displayDate(item.when),
          item.state !== "Pending" || role !== "manager" ? item.state : <div className="actions">{[true, false].map((approved) => <button key={String(approved)} className="button light" onClick={() => {
            try { save(decisionPatch(data, item, approved), approved ? "Approval applied to folio." : "Request declined."); }
            catch (error) { onError(error.message); }
          }}>{approved ? "Approve" : "Decline"}</button>)}</div>,
        ] }))} />
      </>}
      {tab === "feedback" && <>
        <h2>Guest feedback</h2>
        <div className="feedback-overview">
          <div><strong>{feedbackStats.average ? feedbackStats.average + " / 5" : "—"}</strong><small>Average rating</small></div>
          <div><strong>{feedbackStats.count}</strong><small>Total ratings</small></div>
          <div><strong>{feedbackStats.lowOpen}</strong><small>Open ratings of 3 or lower</small></div>
          <div className="feedback-bands">{feedbackStats.bands.map(({ rating, count }) => <div key={rating}><span>{rating}/5</span><meter min={0} max={Math.max(1, feedbackStats.count)} value={count} aria-label={rating + " star ratings"} /><span>{count}</span></div>)}</div>
        </div>
        <form onSubmit={(event) => handle(event, () => add("feedback", { rating: Number(draft.rating ?? 5), category: draft.category || "General", comment: text("comment"), room: draft.room, state: "Open", source: "Reception" }, "Feedback recorded."))}><div className="fields">
          <label>Room<select {...bind("room")}><option value="">Not specified</option>{rooms.map((room) => <option key={room}>{room}</option>)}</select></label>
          <label>Rating<select {...bind("rating", 5)}>{[5,4,3,2,1].map((rating) => <option key={rating}>{rating}</option>)}</select></label>
          <label>Category<select {...bind("category", "General")}>{feedbackCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label>Guest comment<input required maxLength={500} {...bind("comment")} /></label></div><button className="button primary">Record feedback</button>
        </form>
        <div className="actions feedback-filters">
          <select aria-label="Filter feedback by status or rating" value={feedbackFilter} onChange={(event) => setFeedbackFilter(event.target.value)}><option value="all">All feedback</option><option value="Open">Open</option><option value="Resolved">Resolved</option><option value="low">Ratings of 3 or lower</option></select>
          <select aria-label="Filter feedback by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{feedbackCategories.map((category) => <option key={category}>{category}</option>)}</select>
        </div>
        <Table empty="No feedback matches these filters." headings={["Date", "Room", "Rating", "Category", "Comment", "Resolution"]} rows={[...filteredFeedback].reverse().map((item) => ({ id: item.id, cells: [
          displayDate(item.at), item.room || "—", item.rating + "/5", item.category || "General", item.comment,
          item.state === "Resolved" ? item.assignee + " · " + item.resolution : <div className="actions"><span>{item.assignee || "Unassigned"}</span>{button("Assign", () => {
            const assignee = window.prompt("Assign to", item.assignee || "");
            if (assignee?.trim()) map("feedback", item.id, { assignee: assignee.trim().slice(0, 80) }, "Feedback assigned.");
          })}{button("Resolve", () => {
            const resolution = window.prompt("Resolution notes");
            if (resolution?.trim()) map("feedback", item.id, { state: "Resolved", resolution: resolution.trim().slice(0, 250), resolvedAt: localDate() }, "Feedback resolved.");
          })}</div>,
        ] }))} />
      </>}
      {tab === "forecast" && <>
        <div className="panel-head"><h2>Booking forecast</h2><select aria-label="Forecast period" value={forecastDays} onChange={(event) => setForecastDays(Number(event.target.value))}><option value={7}>Next 7 days</option><option value={30}>Next 30 days</option></select></div>
        <p className="desk-copy">Overnight bookings and arrivals based on the current reservation calendar.</p>
        <Table headings={["Night of", "Booked rooms", "Projected occupancy", "Expected arrivals"]} rows={Array.from({ length: forecastDays }, (_, index) => {
          const day = addDays(now, index).slice(0, 10);
          const next = addDays(day + "T12:00", 1).slice(0, 10);
          const reserved = bookings.filter((stay) => ["in", "reserved"].includes(stay.status));
          const booked = new Set(reserved.filter((stay) => stay.inAt < next + "T00:00" && stay.expectedOut > next + "T00:00").map((stay) => stay.room)).size;
          const arrivals = reserved.filter((stay) => stay.status === "reserved" && stay.inAt.startsWith(day)).length;
          return { id: day, cells: [day, booked + "/" + rooms.length, <div className="actions"><meter min={0} max={rooms.length} value={booked} aria-label={"Booked rooms on " + day} />{Math.round(booked / rooms.length * 100)}%</div>, arrivals] };
        })} />
      </>}
    </section>
  </div>;
}
