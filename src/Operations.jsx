import { useState } from "react";
import { rooms, money, localDate, displayDate, sum, stayDays } from "./hotel";

const taskTypes = ["Cleaning", "Inspection", "Maintenance", "Linen", "Room service", "Laundry", "Wake-up call", "Special request", "Complaint"];
const transactionTypes = ["Cash", "UPI", "Paytm", "Card", "Bank transfer"];
const formatDay = (date) => localDate(date).slice(0, 10);
function offsetDate(day, offset) {
  const date = new Date(day + "T12:00");
  date.setDate(date.getDate() + offset);
  return formatDay(date);
}

export function Calendar({ bookings, onOpen, onCreate, onMove }) {
  const [start, setStart] = useState(() => formatDay(new Date()));
  const [floor, setFloor] = useState(1);
  const days = Array.from({ length: 7 }, (_, index) => offsetDate(start, index));
  return <section className="panel">
    <div className="panel-head"><h2>Reservation calendar</h2><div className="actions">
      <button className="button secondary" onClick={() => setStart(offsetDate(start, -7))}>Previous week</button>
      <input type="date" aria-label="Calendar start" value={start} onChange={(event) => event.target.value && setStart(event.target.value)} />
      <button className="button secondary" onClick={() => setStart(offsetDate(start, 7))}>Next week</button>
      <select aria-label="Calendar floor" value={floor} onChange={(event) => setFloor(Number(event.target.value))}>{[1, 2, 3].map((item) => <option value={item} key={item}>Floor {item}</option>)}</select>
    </div></div>
    <div className="table-wrap"><table className="calendar"><thead><tr><th>Room</th>{days.map((day) => <th key={day}>{new Date(day + "T12:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</th>)}</tr></thead>
    <tbody>{rooms.filter((room) => Math.floor(room / 100) === floor).map((room) => <tr key={room}><th>{room}</th>{days.map((day) => {
      const stays = bookings.filter((item) => item.room === room && ["in", "reserved"].includes(item.status) && item.inAt < offsetDate(day, 1) + "T00:00" && item.expectedOut > day + "T00:00");
      return <td key={day} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const id = event.dataTransfer.getData("text/plain"); if (id) onMove(id, room, day); }}>
        {stays.length ? stays.map((stay) => <button key={stay.id} className="button light" draggable={stay.status === "reserved"} onDragStart={(event) => event.dataTransfer.setData("text/plain", stay.id)} onClick={() => onOpen(stay)}>{stay.name}</button>) :
          <button className="calendar-add" aria-label={`Reserve room ${room} for ${day}`} onClick={() => onCreate(room, day)}>+</button>}
      </td>;
    })}</tr>)}</tbody></table></div>
  </section>;
}

export function Operations({ view, data, commit, onReserve }) {
  const [draft, setDraft] = useState({});
  const [date, setDate] = useState(() => formatDay(new Date()));
  const [taskFilter, setTaskFilter] = useState("Open");
  const [rateFloor, setRateFloor] = useState(1);
  const { bookings, tasks = [], requests = [], rates = {}, closings = [], linen = {} } = data;
  const patch = (name) => ({ value: draft[name] ?? "", onChange: (event) => setDraft({ ...draft, [name]: event.target.value }) });
  const persist = async (key, values, notice) => { if (await commit({ ...data, [key]: values }, notice)) setDraft({}); };
  const selected = rates[rateFloor] || { category: "Standard", standard: 700, weekend: 700, minimum: 7, discount: 0 };
  if (view === "inventory") return <section className="panel">
    <div className="panel-head"><h2>Linen inventory</h2></div>
    <form onSubmit={(event) => {
      event.preventDefault();
      const item = draft.item.trim();
      if (item) persist("linen", { ...linen, [item]: { clean: Number(draft.clean), used: Number(draft.used), laundry: Number(draft.laundry) } }, "Linen count saved.");
    }}>
      <div className="fields"><label>Item<input {...patch("item")} placeholder="Bath towels" required /></label>
      {["clean", "used", "laundry"].map((key) => <label key={key}>{key[0].toUpperCase() + key.slice(1)}<input {...patch(key)} type="number" min="0" step="1" required /></label>)}</div>
      <button className="button primary">Save count</button>
    </form>
    <div className="table-wrap operation-table"><table><thead><tr><th>Item</th><th>Clean</th><th>Used</th><th>Laundry</th><th></th></tr></thead>
      <tbody>{Object.entries(linen).map(([item, stock]) => <tr key={item}><td>{item}</td><td>{stock.clean}</td><td>{stock.used}</td><td>{stock.laundry}</td><td><button className="button light" onClick={() => setDraft({ item, ...stock })}>Update</button></td></tr>)}</tbody>
    </table></div>
  </section>;
  if (view === "rates") return <section className="panel">
    <div className="panel-head"><h2>Room categories and rates</h2><select aria-label="Rate floor" value={rateFloor} onChange={(event) => { setRateFloor(Number(event.target.value)); setDraft({}); }}>{[1, 2, 3].map((floor) => <option key={floor} value={floor}>Floor {floor}</option>)}</select></div>
    <form onSubmit={(event) => { event.preventDefault(); persist("rates", { ...rates, [rateFloor]: { ...selected, ...draft } }, "Rates saved."); }}>
      <div className="fields">{[["category", "Room category"], ["standard", "Weekday rate (₹)"], ["weekend", "Weekend rate (₹)"], ["minimum", "Minimum nights for discount"], ["discount", "Long-stay discount (%)"]].map(([key, label]) => <label key={key}>{label}<input {...patch(key)} value={draft[key] ?? selected[key]} required type={key === "category" ? "text" : "number"} min={key === "minimum" ? 1 : 0} max={key === "discount" ? 100 : undefined} step={["standard", "weekend"].includes(key) ? "0.01" : undefined} /></label>)}</div>
      <button className="button primary">Save rates</button>
    </form>
  </section>;
  if (view === "services") return <section className="panel">
    <div className="panel-head"><h2>Guest services and work orders</h2><select aria-label="Task status" value={taskFilter} onChange={(event) => setTaskFilter(event.target.value)}><option>Open</option><option>Completed</option><option>All</option></select></div>
    <form onSubmit={(event) => { event.preventDefault(); persist("tasks", [...tasks, { id: crypto.randomUUID(), room: Number(draft.room), type: draft.type || taskTypes[0], notes: draft.notes.trim(), assignee: draft.assignee?.trim(), due: draft.due, state: "Open" }], "Work order added."); }}>
      <div className="fields"><label>Room<select required {...patch("room")}><option value="">Choose a room</option>{rooms.map((room) => <option key={room}>{room}</option>)}</select></label>
      <label>Service<select {...patch("type")} value={draft.type || taskTypes[0]}>{taskTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
      <label>Assigned to<input {...patch("assignee")} /></label><label>Due<input type="datetime-local" {...patch("due")} /></label>
      <label>Details<input required {...patch("notes")} /></label></div><button className="button primary">Add work order</button>
    </form>
    <div className="table-wrap operation-table"><table><thead><tr>{["Room", "Service", "Details", "Assigned to", "Due", "Status", "Action"].map((title) => <th key={title}>{title}</th>)}</tr></thead><tbody>{tasks.filter((task) => taskFilter === "All" || task.state === taskFilter).map((task) => <tr key={task.id}>
      <td>{task.room}</td><td>{task.type}</td><td>{task.notes}</td><td>{task.assignee || "—"}</td><td>{displayDate(task.due)}</td><td>{task.state}</td><td><button className="button light" onClick={() => persist("tasks", tasks.map((item) => item.id === task.id ? { ...item, state: item.state === "Open" ? "Completed" : "Open" } : item), "Work order updated.")}>{task.state === "Open" ? "Complete" : "Reopen"}</button></td>
    </tr>)}</tbody></table></div>
  </section>;
  if (view === "waitlist") return <section className="panel">
    <div className="panel-head"><h2>Waitlist and booking inquiries</h2></div>
    <form onSubmit={(event) => { event.preventDefault(); if (draft.departure <= draft.arrival) return; persist("requests", [...requests, { ...draft, id: crypto.randomUUID(), rooms: Number(draft.rooms || 1), state: "Pending" }], "Request added."); }}>
      <div className="fields"><label>Guest name<input required {...patch("name")} /></label><label>Mobile<input required type="tel" pattern="[0-9]{10}" {...patch("mobile")} /></label>
      <label>Arrival<input required type="date" {...patch("arrival")} /></label><label>Departure<input required type="date" min={draft.arrival ? offsetDate(draft.arrival, 1) : undefined} {...patch("departure")} /></label>
      <label>Rooms requested<input min="1" max="36" type="number" {...patch("rooms")} value={draft.rooms ?? 1} /></label><label>Notes<input {...patch("notes")} /></label></div><button className="button primary">Add request</button>
    </form>
    <div className="table-wrap operation-table"><table><thead><tr>{["Guest", "Mobile", "Arrival", "Departure", "Rooms", "Notes", "Status", "Action"].map((title) => <th key={title}>{title}</th>)}</tr></thead><tbody>{requests.map((request) => <tr key={request.id}>
      <td>{request.name}</td><td>{request.mobile}</td><td>{request.arrival}</td><td>{request.departure}</td><td>{request.rooms}</td><td>{request.notes}</td><td>{request.state}</td><td><div className="actions">{request.state === "Pending" && <button className="button secondary" onClick={() => onReserve(request)}>Start reservation</button>}<button className="button light" onClick={() => persist("requests", requests.map((item) => item.id === request.id ? { ...item, state: item.state === "Pending" ? "Handled" : "Pending" } : item), "Request updated.")}>{request.state === "Pending" ? "Mark handled" : "Reopen"}</button></div></td>
    </tr>)}</tbody></table></div>
  </section>;

  const closedStays = bookings.filter((stay) => stay.status === "out");
  const payments = bookings.flatMap((stay) => stay.payments || []).filter((payment) => payment.at.startsWith(date));
  const daily = closedStays.filter((stay) => stay.outAt.startsWith(date));
  const outstanding = closedStays.reduce((total, stay) => total + Math.max(0, stay.total - sum(stay.payments)), 0);
  const stayNights = daily.reduce((total, stay) => total + stayDays(stay.inAt, stay.outAt), 0);
  const roomRevenue = daily.reduce((total, stay) => total + stayDays(stay.inAt, stay.outAt) * Number(stay.rate), 0);
  const counts = transactionTypes.map((mode) => ({ mode, amount: sum(payments.filter((payment) => payment.mode === mode)) }));
  const cash = counts[0].amount;
  return <section className="panel">
    <div className="panel-head"><h2>Cash closing and revenue</h2><input type="date" aria-label="Business date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} /></div>
    <div className="fields">{[["Closed-stay room revenue", money(roomRevenue)], ["Average room rate for closed stays", stayNights ? money(roomRevenue / stayNights) : "—"], ["Outstanding from checked-out guests", money(outstanding)], ...counts.map(({ mode, amount }) => [mode, money(amount)])].map(([label, value]) => <div className="summary-line" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <form onSubmit={(event) => { event.preventDefault(); persist("closings", [...closings, { id: crypto.randomUUID(), date, shift: draft.shift.trim(), actual: Number(draft.cash), expected: cash, at: localDate() }], "Cash closing recorded."); }}>
      <div className="fields"><label>Shift / cashier<input required {...patch("shift")} /></label><label>Counted cash (₹)<input required min="0" step="0.01" type="number" {...patch("cash")} /></label></div><button className="button primary">Record closing</button>
    </form>
    <div className="table-wrap operation-table"><table><thead><tr>{["Time", "Shift / cashier", "Expected cash", "Counted cash", "Variance"].map((title) => <th key={title}>{title}</th>)}</tr></thead><tbody>{closings.filter((item) => item.date === date).map((item) => <tr key={item.id}><td>{displayDate(item.at)}</td><td>{item.shift}</td><td>{money(item.expected)}</td><td>{money(item.actual)}</td><td>{money(item.actual - item.expected)}</td></tr>)}</tbody></table></div>
  </section>;
}
