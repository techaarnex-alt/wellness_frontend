import { useState } from "react";
import { displayDate, localDate, money, nightReport, paymentMethods } from "./hotel";

export default function NightAudit({ data, onCloseDay, busy }) {
  const [day, setDay] = useState(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return localDate(yesterday).slice(0, 10);
  });
  const [draft, setDraft] = useState({});
  const saved = (data.nightAudits || []).find((item) => item.day === day);
  const report = saved || nightReport(data.bookings, day);
  return <section className="panel">
    <div className="panel-head"><div><h2>Night audit</h2><p>{saved ? "Closed by " + saved.by + " · " + displayDate(saved.at) : "Reconcile payments and close a completed business date."}</p></div>
      <input aria-label="Business date" type="date" value={day} onChange={(event) => { if (event.target.value) setDay(event.target.value); setDraft({}); }} /></div>
    <div className="fields">{[["Checked-in arrivals", report.arrivals], ["Departures", report.departures], ["Pending arrivals", report.pendingArrivals], ["Departed room revenue", money(report.roomRevenue)], ["Departed extras", money(report.extras)], ["Net payments", money(report.net)]].map(([label, value]) =>
      <div className="summary-line" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <form onSubmit={(event) => {
      event.preventDefault();
      onCloseDay(day, Object.fromEntries(paymentMethods.map((method) => [method, Number(draft[method])])));
    }}>
      <div className="table-wrap"><table><thead><tr><th>Payment method</th><th>Recorded net</th><th>Counted net</th><th>Difference</th></tr></thead><tbody>
        {paymentMethods.map((method) => {
          const counted = saved ? saved.counted[method] : draft[method];
          return <tr key={method}><td>{method}</td><td>{money(report.methods[method])}</td><td>{saved ? money(counted) :
            <input aria-label={"Counted " + method} type="number" step="0.01" required value={counted ?? ""} onChange={(event) => setDraft({ ...draft, [method]: event.target.value })} />}</td>
            <td>{counted === "" || counted === undefined ? "—" : money(Number(counted) - report.methods[method])}</td></tr>;
        })}
      </tbody></table></div>
      {!saved && <div className="actions operation-table">
        <button type="button" className="button secondary" onClick={() => setDraft(report.methods)}>Use recorded amounts</button>
        <button className="button primary" disabled={busy || !!report.pendingArrivals || day >= localDate().slice(0, 10)}>Close business date</button>
      </div>}
      {!saved && report.pendingArrivals > 0 && <p className="desk-copy">Check in or resolve pending reservations before closing this day.</p>}
    </form>
  </section>;
}
