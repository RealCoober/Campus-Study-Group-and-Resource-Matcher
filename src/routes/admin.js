const express = require('express');
const db = require('../db');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();
router.use(requireAdmin);

// Admin home: quick platform counts
router.get('/', (req, res) => {
  const count = (sql) => db.prepare(sql).get().n;
  res.render('admin/index', {
    stats: {
      students: count("SELECT COUNT(*) AS n FROM users WHERE role = 'student'"),
      inactive: count("SELECT COUNT(*) AS n FROM users WHERE status != 'active'"),
      groups: count('SELECT COUNT(*) AS n FROM study_groups'),
      resources: count('SELECT COUNT(*) AS n FROM resources')
    }
  });
});

// US10a: view and search all user accounts
router.get('/users', (req, res) => {
  const q = (req.query.q || '').trim();
  const users = db.prepare(`SELECT u.id, u.full_name, u.email, u.role, u.status, u.created_at,
      (SELECT COUNT(*) FROM group_members m WHERE m.user_id = u.id) AS group_count
    FROM users u WHERE u.full_name LIKE ? OR u.email LIKE ? ORDER BY u.full_name`).all(`%${q}%`, `%${q}%`);
  res.render('admin/users', { users, q });
});

// US10b: deactivate or reactivate an account without deleting its data
router.post('/users/:id/status', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).render('404');
  if (user.id === req.session.userId) {
    req.session.flash = 'You cannot deactivate your own account.';
    return res.redirect('/admin/users');
  }
  const newStatus = user.status === 'active' ? 'inactive' : 'active';
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(newStatus, user.id);
  req.session.flash = `${user.full_name} is now ${newStatus === 'active' ? 'active' : 'deactivated'}.`;
  res.redirect('/admin/users' + (req.body.q ? '?q=' + encodeURIComponent(req.body.q) : ''));
});

// US10c: list every resource so inappropriate ones can be removed
router.get('/resources', (req, res) => {
  const resources = db.prepare(`SELECT r.*, u.full_name AS uploader_name FROM resources r
    JOIN users u ON u.id = r.uploader_id ORDER BY r.created_at DESC, r.id DESC`).all();
  res.render('admin/resources', { resources });
});

module.exports = router;
