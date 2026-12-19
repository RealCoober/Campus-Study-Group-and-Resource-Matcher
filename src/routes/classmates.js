const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');

const router = express.Router();

// US19: search classmates by name or course (emails stay hidden for privacy, NFR7)
router.get('/', requireLogin, (req, res) => {
  const q = (req.query.q || '').trim();
  let people = [];
  if (q) {
    people = db.prepare(`
      SELECT u.id, u.full_name, u.interests, u.study_mode,
             GROUP_CONCAT(c.course_code, ', ') AS courses
      FROM users u LEFT JOIN user_courses c ON c.user_id = u.id
      WHERE u.id != ? AND u.status = 'active' AND u.role = 'student'
      GROUP BY u.id
      HAVING u.full_name LIKE ? OR courses LIKE ?
      ORDER BY u.full_name`).all(req.session.userId, `%${q}%`, `%${q}%`);
  }
  // Groups the current student owns, so they can invite a classmate from the results
  const ownedGroups = db.prepare('SELECT id, name FROM study_groups WHERE owner_id = ? ORDER BY name').all(req.session.userId);
  res.render('classmates', { q, people, ownedGroups, error: req.query.error || null });
});

module.exports = router;
