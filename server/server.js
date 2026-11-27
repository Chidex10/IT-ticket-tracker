const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const { pool, initDatabase } = require('./db');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH'],
  },
});

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

const VALID_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const VALID_STATUSES = ['Open', 'In Progress', 'Resolved'];

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

app.get('/api/tickets', async (req, res) => {
  try {
    const { status, priority } = req.query;
    const conditions = [];
    const values = [];

    if (status && VALID_STATUSES.includes(status)) {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }
    if (priority && VALID_PRIORITIES.includes(priority)) {
      values.push(priority);
      conditions.push(`priority = $${values.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT * FROM tickets
      ${whereClause}
      ORDER BY
        CASE priority
          WHEN 'Critical' THEN 1
          WHEN 'High' THEN 2
          WHEN 'Medium' THEN 3
          WHEN 'Low' THEN 4
        END,
        created_at DESC;
    `;

    const { rows } = await pool.query(query, values);
    res.json(rows);
  } catch (err) {
    console.error('GET /api/tickets error:', err);
    res.status(500).json({ error: 'Failed to fetch tickets' });
  }
});

app.post('/api/tickets', async (req, res) => {
  try {
    const {
      title,
      description,
      category = 'General',
      priority = 'Medium',
      assignee = 'Unassigned',
    } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }
    if (!VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority value' });
    }

    const { rows } = await pool.query(
      `INSERT INTO tickets (title, description, category, priority, assignee)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *;`,
      [title.trim(), description.trim(), category.trim(), priority, assignee.trim() || 'Unassigned']
    );

    const created = rows[0];
    io.emit('ticketCreated', created);
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/tickets error:', err);
    res.status(500).json({ error: 'Failed to create ticket' });
  }
});

app.patch('/api/tickets/:id', async (req, res) => {
  try {
    const ticketId = Number(req.params.id);
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      return res.status(400).json({ error: 'Invalid ticket ID' });
    }

    const { status, priority, assignee } = req.body;
    const updates = [];
    const values = [];

    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status value' });
      }
      values.push(status);
      updates.push(`status = $${values.length}`);
    }
    if (priority !== undefined) {
      if (!VALID_PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: 'Invalid priority value' });
      }
      values.push(priority);
      updates.push(`priority = $${values.length}`);
    }
    if (assignee !== undefined) {
      values.push(String(assignee).trim() || 'Unassigned');
      updates.push(`assignee = $${values.length}`);
    }

    if (!updates.length) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(ticketId);

    const { rows } = await pool.query(
      `UPDATE tickets
       SET ${updates.join(', ')}
       WHERE id = $${values.length}
       RETURNING *;`,
      values
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const updated = rows[0];
    io.emit('ticketUpdated', updated);
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/tickets/:id error:', err);
    res.status(500).json({ error: 'Failed to update ticket' });
  }
});

const PORT = process.env.PORT || 5001;

initDatabase()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Ticket Tracker API & WebSocket server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });