export default function ActionQueue({ groups, onNavigate, onOpen }) {
  const visible = groups.filter((group) => group.items.length > 0);
  const count = visible.reduce((total, group) => total + group.items.length, 0);
  return <section className="panel action-queue" aria-labelledby="action-queue-title">
    <div className="panel-head"><div><h2 id="action-queue-title">Today’s action queue</h2><p>{count ? count + " pending actions across reception and hotel operations" : "No pending actions in the queue."}</p></div></div>
    {visible.length > 0 && <div className="queue-grid">{visible.map((group) => <article key={group.id} className="queue-group">
      <div className="queue-heading"><h3>{group.title}</h3><span>{group.items.length}</span></div>
      <ul>{group.items.slice(0, 3).map((item) => <li key={item.id}><button className="queue-item" onClick={() => item.stay ? onOpen(item.stay) : onNavigate(group.view, group.tab)}><strong>{item.label}</strong><small>{item.detail}</small></button></li>)}</ul>
      <button className="button light" onClick={() => onNavigate(group.view, group.tab)}>{({ register: "Guest register", reservations: "Reservations", waitlist: "Booking inquiries", services: "Guest services" })[group.view] || group.title} →</button>
    </article>)}</div>}
  </section>;
}
