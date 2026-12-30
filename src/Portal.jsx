import { useEffect, useState } from "react";
import QRCode from "qrcode";
import GuestBooking from "./GuestBooking";
import { hotel, localDate, feedbackCategories } from "./hotel";

const staticDemo = import.meta.env.MODE === "vercel-demo";

export async function api(path, body) {
  const response = await fetch("/api/hotel/" + path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return { status: response.status, ...await response.json() };
}

export function FeedbackQr({ token }) {
  const [image, setImage] = useState("");
  const url = new URL("?feedback=" + encodeURIComponent(token), location.origin);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url.href, { width: 132, margin: 2 }).then((value) => {
      if (live) setImage(value);
    }).catch(() => {});
    return () => { live = false; };
  }, [url.href]);
  return <div className="feedback-qr">{image && <img src={image} width="132" height="132" alt="Scan to leave guest feedback" />}<a href={url.href} target="_blank" rel="noreferrer">Leave feedback about your stay</a></div>;
}

export default function Portal({ App }) {
  const [mode, setMode] = useState("loading");
  const [shared, setShared] = useState(false);
  const [direct, setDirect] = useState(false);
  const [username, setUsername] = useState("");
  const [record, setRecord] = useState(null);
  const [role, setRole] = useState("reception");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const query = new URLSearchParams(location.search);
  const guest = query.has("guest");
  const feedbackToken = query.get("feedback");
  const [feedbackSent, setFeedbackSent] = useState(false);
  useEffect(() => {
    if (staticDemo) {
      if (feedbackToken) setMode("feedback-unavailable");
      else setMode(guest ? "guest" : "local");
      return;
    }
    api("config").then(async (config) => {
      if (config.status !== 200) throw new Error("Hotel configuration unavailable");
      setShared(Boolean(config.shared));
      setDirect(Boolean(config.direct));
      if (feedbackToken) return setMode("feedback");
      if (guest) return setMode("guest");
      if (!config.shared) return setMode("local");
      const current = await api("state");
      if (current.status === 200) setRecord(current);
      setMode("shared");
    }).catch(() => setMode("unavailable"));
  }, [guest, feedbackToken]);
  async function submit(event, path, body, success) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await api(path, body);
      if (result.status >= 400) setMessage(result.error);
      else success(result);
    } catch {
      setMessage("Could not contact the hotel server. Try again.");
    } finally {
      setBusy(false);
    }
  }
  if (mode === "loading") return <main>Loading Wellness Home…</main>;
  if (mode === "feedback-unavailable") return <main>Guest feedback requires the hotel server.</main>;
  if (mode === "unavailable") return <main>Hotel server unavailable. Reload after restarting the app.</main>;
  if (mode === "feedback") return <main className="portal"><section className="panel"><h1>How was your stay?</h1>
    <p>Wellness Home · Lucknow</p>
    {!feedbackSent && <form onSubmit={(event) => {
      const fields = new FormData(event.currentTarget);
      submit(event, "feedback", { token: feedbackToken, rating: Number(fields.get("rating")), comment: fields.get("comment"), category: fields.get("category") }, () => {
        setFeedbackSent(true);
        setMessage("Thank you for sharing your feedback.");
      });
    }}>
      <label>Rating<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label>
      <label>Category<select name="category">{feedbackCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label>Comment<textarea name="comment" maxLength={500} /></label>
      <button className="button primary" disabled={busy}>Submit feedback</button>
    </form>}{message && <p role="status">{message}</p>}
  </section></main>;
  if (mode === "local") return <App />;
  if (mode === "shared" && record) return <App shared={record} setShared={setRecord} onSignOut={async () => {
    try {
      const result = await api("logout", {});
      if (result.status === 200 || result.status === 401) setRecord(null);
      else setMessage("Could not sign out. Try again.");
    } catch { setMessage("Could not sign out. Try again."); }
  }} portalMessage={message} />;
  if (mode === "shared") return <main className="portal"><section className="panel">
    <h1>Staff sign-in</h1><p>Wellness Home · Lucknow</p>
    <form onSubmit={(event) => submit(event, "login", { username, role, password }, (result) => { setPassword(""); setRecord(result); })}>
      <label>Staff username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" placeholder="Leave blank for role login" /></label>
      {!username.trim() && <label>Staff role<select value={role} onChange={(event) => setRole(event.target.value)}>{["reception", "manager", "housekeeping", "accounts"].map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></label>}
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <button className="button primary" disabled={busy}>Sign in</button>
    </form>{message && <p role="status">{message}</p>}
  </section></main>;

  return <div className="guest-site"><header><strong>{hotel.name}</strong><a href="tel:+917388880469">Call reception</a></header>
    <main><div className="guest-cover"><p>NEAR SGPGI, LUCKNOW</p><h1>Wellness Home</h1><p>{hotel.address}</p><a className="button primary" href="#inquiry">Plan your stay</a></div>
    {shared && <GuestBooking api={api} direct={direct} />}
    <section className="panel guest-inquiry" id={shared ? "request-room" : "inquiry"}><div><h2>Request a room</h2><p>Share your travel dates. Reception will confirm room availability and rates by phone.</p><p>{hotel.phone}</p></div>
      {shared ? <form onSubmit={(event) => {
        const form = Object.fromEntries(new FormData(event.currentTarget));
        const element = event.currentTarget;
        submit(event, "inquiry", { ...form, rooms: Number(form.rooms) }, () => { element.reset(); setMessage("Request received. Reception will call to confirm availability."); });
      }}>
        <label>Guest name<input name="name" autoComplete="name" maxLength="100" required /></label>
        <label>Mobile number<input name="mobile" type="tel" autoComplete="tel-national" pattern="[0-9]{10}" required /></label>
        <label>Arrival<input name="arrival" type="date" min={localDate().slice(0, 10)} required /></label>
        <label>Departure<input name="departure" type="date" min={localDate().slice(0, 10)} required /></label>
        <label>Rooms<input name="rooms" type="number" min="1" max="36" defaultValue="1" required /></label>
        <button className="button primary" disabled={busy}>Send inquiry</button>
      </form> : <a className="button secondary" href="tel:+917388880469">Call to request a room</a>}
      {message && <p role="status">{message}</p>}
    </section></main>
  </div>;
}
