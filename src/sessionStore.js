const session = require('express-session');
const db = require('./db');

// Keep sessions in SQLite so students stay logged in when the server restarts
db.exec(`CREATE TABLE IF NOT EXISTS sessions (
  sid     TEXT PRIMARY KEY,
  data    TEXT NOT NULL,
  expires INTEGER NOT NULL
)`);

class SQLiteStore extends session.Store {
  // Read a session, ignoring it if it has expired
  get(sid, cb) {
    try {
      const row = db.prepare('SELECT data, expires FROM sessions WHERE sid = ?').get(sid);
      cb(null, row && row.expires > Date.now() ? JSON.parse(row.data) : null);
    } catch (err) { cb(err); }
  }

  // Save or update a session with its expiry time
  set(sid, sess, cb = () => {}) {
    try {
      const expires = sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 4 * 60 * 60 * 1000;
      db.prepare(`INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?)
        ON CONFLICT (sid) DO UPDATE SET data = excluded.data, expires = excluded.expires`).run(sid, JSON.stringify(sess), expires);
      cb(null);
    } catch (err) { cb(err); }
  }

  // Remove a session on logout
  destroy(sid, cb = () => {}) {
    try {
      db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      cb(null);
    } catch (err) { cb(err); }
  }

  // Push back the expiry while the student is active
  touch(sid, sess, cb = () => {}) {
    this.set(sid, sess, cb);
  }
}

// Clear out expired sessions once an hour
setInterval(() => db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now()), 60 * 60 * 1000).unref();

module.exports = SQLiteStore;
