const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');

const router = express.Router();
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

router.use(requireLogin);

// Show the profile page with the student's courses and availability
router.get('/', (req, res) => {
  const userId = req.session.userId;
  const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(userId);
  const slots = db.prepare('SELECT * FROM availability WHERE user_id = ?').all(userId)
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start_time.localeCompare(b.start_time));
  res.render('profile', { courses, slots, days: DAYS, error: req.query.error || null });
});

// US3a: add a course to the student's profile
router.post('/courses', (req, res) => {
  const code = (req.body.courseCode || '').trim().toUpperCase();
  const name = (req.body.courseName || '').trim();
  if (!code || !name) return res.redirect('/profile?error=' + encodeURIComponent('Course code and name are required.'));

  try {
    db.prepare('INSERT INTO user_courses (user_id, course_code, course_name) VALUES (?, ?, ?)').run(req.session.userId, code, name);
    req.session.flash = `${code} added to your courses.`;
  } catch {
    return res.redirect('/profile?error=' + encodeURIComponent(`${code} is already in your courses.`));
  }
  res.redirect('/profile');
});

// US3a: remove a course (only if it belongs to this student)
router.post('/courses/:id/delete', (req, res) => {
  db.prepare('DELETE FROM user_courses WHERE id = ? AND user_id = ?').run(req.params.id, req.session.userId);
  req.session.flash = 'Course removed.';
  res.redirect('/profile');
});

// US3b: add a weekly availability window
router.post('/availability', (req, res) => {
  const { day, startTime, endTime } = req.body;
  if (!DAYS.includes(day) || !startTime || !endTime) {
    return res.redirect('/profile?error=' + encodeURIComponent('Pick a day, start time and end time.'));
  }
  if (startTime >= endTime) {
    return res.redirect('/profile?error=' + encodeURIComponent('End time must be after start time.'));
  }
  db.prepare('INSERT INTO availability (user_id, day, start_time, end_time) VALUES (?, ?, ?, ?)').run(req.session.userId, day, startTime, endTime);
  req.session.flash = 'Availability saved.';
  res.redirect('/profile');
});

// US3b: remove an availability window (only if it belongs to this student)
router.post('/availability/:id/delete', (req, res) => {
  db.prepare('DELETE FROM availability WHERE id = ? AND user_id = ?').run(req.params.id, req.session.userId);
  req.session.flash = 'Availability removed.';
  res.redirect('/profile');
});

module.exports = router;
