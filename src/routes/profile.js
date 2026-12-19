const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');
const { toTags } = require('../matching');

const router = express.Router();
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STUDY_MODES = ['either', 'online', 'in-person'];
const GROUP_SIZES = ['any', 'small', 'large'];

router.use(requireLogin);

// Show the profile page with courses, availability, interests and preferences
router.get('/', (req, res) => {
  const userId = req.session.userId;
  const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(userId);
  const slots = db.prepare('SELECT * FROM availability WHERE user_id = ?').all(userId)
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start_time.localeCompare(b.start_time));
  const prefs = db.prepare('SELECT interests, study_mode, group_size FROM users WHERE id = ?').get(userId);
  res.render('profile', { courses, slots, prefs, days: DAYS, error: req.query.error || null });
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

// US3c: save academic interests and study preferences
router.post('/preferences', (req, res) => {
  const interests = toTags(req.body.interests).slice(0, 10).join(', ');
  const studyMode = STUDY_MODES.includes(req.body.studyMode) ? req.body.studyMode : 'either';
  const groupSize = GROUP_SIZES.includes(req.body.groupSize) ? req.body.groupSize : 'any';
  db.prepare('UPDATE users SET interests = ?, study_mode = ?, group_size = ? WHERE id = ?').run(interests, studyMode, groupSize, req.session.userId);
  req.session.flash = 'Interests and study preferences saved.';
  res.redirect('/profile');
});

module.exports = router;
