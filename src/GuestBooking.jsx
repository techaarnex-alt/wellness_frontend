import { useState } from "react";
import { localDate, money } from "./hotel";

export default function GuestBooking({ api, direct }) {
  const [dates, setDates] = useState({ arrival: "", departure: "" });
  const [offers, setOffers] = useState(null);
  const [choice, setChoice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const selected = offers?.[choice];
  function updateDate(key, value) {
    setDates({ ...dates, [key]: value });
    setOffers(null);
    setConfirmation(null);
    setError("");
  }
  async function submit(event, path, values, complete) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api(path, { ...dates, ...values });
      if (result.status >= 400) {
        setError(result.error);
        if (path === "reserve" && result.status === 409) setOffers(null);
      } else complete(result);
    } catch {
      setError("Could not reach reception. Please try again or call the hotel.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel guest-inquiry" id="inquiry"><div>
    <h2>Check room availability</h2>
    <p>Check-in from 2 pm · Checkout by noon</p>
    <p>{direct ? "Reserve a room at the displayed price and pay at the property." : "Check live room availability and contact reception for confirmation."}</p>
    <p>Call reception at <a href="tel:+917388880469">73888 80469</a>.</p>
    {confirmation && <div className="feedback" role="status">Booking confirmed. Reference {confirmation.reference}. Pay {money(confirmation.total)} at the property.</div>}
    {error && <p className="feedback error" role="alert">{error}</p>}
  </div><div>
    <form onSubmit={(event) => submit(event, "availability", {}, (result) => { setOffers(result.offers); setChoice(0); setConfirmation(null); })}>
      <label>Arrival<input type="date" required min={localDate().slice(0, 10)} value={dates.arrival} disabled={busy} onChange={(event) => updateDate("arrival", event.target.value)} /></label>
      <label>Departure<input type="date" required min={dates.arrival || localDate().slice(0, 10)} value={dates.departure} disabled={busy} onChange={(event) => updateDate("departure", event.target.value)} /></label>
      <button className="button secondary" disabled={busy}>Find rooms</button>
    </form>
    {offers && !offers.length && <p role="status">No rooms are available for these dates.</p>}
    {offers?.length > 0 && !confirmation && <>
      <fieldset className="booking-offers"><legend>Available rooms</legend>{offers.map((offer, index) => <label key={offer.category}>
        <input type="radio" name="offer" checked={index === choice} disabled={busy} onChange={() => setChoice(index)} />
        <span><strong>{offer.category}</strong> · {offer.available} available<br />{money(offer.total)} total for one room</span>
      </label>)}</fieldset>
      {direct && <form onSubmit={(event) => {
        const form = Object.fromEntries(new FormData(event.currentTarget));
        submit(event, "reserve", { ...form, category: selected.category, total: selected.total }, setConfirmation);
      }}>
        <label>Guest name<input name="name" autoComplete="name" maxLength="100" required /></label>
        <label>Mobile number<input name="mobile" type="tel" pattern="[0-9]{10}" autoComplete="tel-national" required /></label>
        <button className="button primary" disabled={busy}>Confirm reservation · {money(selected.total)}</button>
      </form>}
    </>}
  </div></section>;
}
