import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const API_URL = 'http://localhost:5001';
const socket = io(API_URL);

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Open', 'In Progress', 'Resolved'];

export default function App() {
  const [tickets, setTickets] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [connected, setConnected] = useState(socket.connected);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'General',
    priority: 'Medium',
    assignee: 'Unassigned',
  });

  async function fetchTickets(nextStatus = statusFilter, nextPriority = priorityFilter) {
    try {
      setError('');
      const params = new URLSearchParams();
      if (nextStatus) params.set('status', nextStatus);
      if (nextPriority) params.set('priority', nextPriority);

      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`${API_URL}/api/tickets${query}`);
      if (!res.ok) throw new Error('Failed to load tickets');
      const data = await res.json();
      setTickets(data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    fetchTickets();
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    function onConnect() {
      setConnected(true);
    }
    function onDisconnect() {
      setConnected(false);
    }
    function onTicketCreated(created) {
      setTickets((prev) => {
        if (prev.some((t) => t.id === created.id)) return prev;
        return [created, ...prev];
      });
    }
    function onTicketUpdated(updated) {
      setTickets((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
    }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('ticketCreated', onTicketCreated);
    socket.on('ticketUpdated', onTicketUpdated);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('ticketCreated', onTicketCreated);
      socket.off('ticketUpdated', onTicketUpdated);
    };
  }, []);

  async function handleCreateTicket(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      setError('Title and description are required.');
      return;
    }

    try {
      setError('');
      const res = await fetch(`${API_URL}/api/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create ticket');

      setForm({
        title: '',
        description: '',
        category: 'General',
        priority: 'Medium',
        assignee: 'Unassigned',
      });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTicketPatch(id, patch) {
    try {
      setError('');
      const res = await fetch(`${API_URL}/api/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update ticket');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ maxWidth: 960, margin: '2rem auto', padding: '0 1rem', fontFamily: 'sans-serif' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>IT Incident & Ticket Tracker</h1>
        <span>Socket: {connected ? 'Live' : 'Disconnected'}</span>
      </header>

      {error && (
        <p style={{ color: '#b91c1c', background: '#fee2e2', padding: '0.5rem 0.75rem' }}>
          {error}
        </p>
      )}

      <form onSubmit={handleCreateTicket} style={{ display: 'grid', gap: '0.5rem', marginBottom: '1.5rem' }}>
        <input
          type="text"
          placeholder="Incident title (e.g., Core switch packet loss)"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <textarea
          rows={3}
          placeholder="Describe impact, affected systems, and steps observed"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Category"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <select
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Assignee"
            value={form.assignee}
            onChange={(e) => setForm({ ...form, assignee: e.target.value })}
          />
          <button type="submit">Create Ticket</button>
        </div>
      </form>

      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {tickets.length === 0 ? (
        <p>No tickets match the current filters.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '0.75rem' }}>
          {tickets.map((ticket) => (
            <li
              key={ticket.id}
              style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '0.75rem' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <strong>#{ticket.id} — {ticket.title}</strong>
                <span>{ticket.category}</span>
              </div>
              <p style={{ margin: '0.5rem 0' }}>{ticket.description}</p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <label>
                  Status:{' '}
                  <select
                    value={ticket.status}
                    onChange={(e) => handleTicketPatch(ticket.id, { status: e.target.value })}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Priority:{' '}
                  <select
                    value={ticket.priority}
                    onChange={(e) => handleTicketPatch(ticket.id, { priority: e.target.value })}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>

                <span>Assignee: {ticket.assignee || 'Unassigned'}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}