import { useState } from "react";
import { displayDate, findStays, statuses } from "./hotel";

export default function StaySearch({ bookings, onOpen }) {
  const [query, setQuery] = useState("");
  const results = findStays(bookings, query, 13);
  return <form className="stay-search" onSubmit={(event) => {
    event.preventDefault();
    if (results.length) onOpen(results[0]);
  }}>
    <label>Guest name, mobile, room or booking reference
      <input type="search" autoFocus autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. 101 or a booking reference" />
    </label>
    <p className="search-count" role="status">{query.trim() ? results.length > 12 ? "Showing the first 12 matches. Refine your search for more specific results." : results.length + (results.length === 1 ? " match" : " matches") : "Search across reservations and past stays."}</p>
    {results.length > 0 && <ul>{results.slice(0, 12).map((stay) => <li key={stay.id}>
      <button type="button" onClick={() => onOpen(stay)}>
        <span><strong>{stay.name}</strong><small>Room {stay.room} · {stay.id.slice(-8).toUpperCase()}</small></span>
        <span><strong>{statuses[stay.status]}</strong><small>{displayDate(stay.inAt)}</small></span>
      </button>
    </li>)}</ul>}
  </form>;
}
