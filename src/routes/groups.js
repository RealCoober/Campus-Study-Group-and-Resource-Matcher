const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');

const router = express.Router();
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

router.use(requireLogin);

// Shared query: groups with member count and whether the current student has joined
const GROUP_LIST_SQL = `
  SELECT g.*, u.full_name AS owner_name,
         (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id) AS member_count,
         EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = ?) AS is_member
  FROM study_groups g JOIN users u ON u.id = g.owner_id`;

// US4a: browse all groups, or search by course code or course name
router.get('/', (req, res) => {
  const q = (req.query.q || '').trim();
  const userId = req.session.userId;
  const groups = q
    ? db.prepare(`${GROUP_LIST_SQL} WHERE g.course_code LIKE ? OR g.course_name LIKE ? ORDER BY g.created_at DESC`).all(userId, `%${q}%`, `%${q}%`)
    : db.prepare(`${GROUP_LIST_SQL} ORDER BY g.created_at DESC`).all(userId);
  res.render('groups', { groups, q });
});

// US5: show the create-group form, pre-filled with the student's courses
router.get('/new', (req, res) => {
  const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(req.session.userId);
  res.render('group-new', { courses, days: DAYS, error: null, values: {} });
});

// US5: create the group and add the creator as owner and first member
router.post('/', (req, res) => {
  const values = {
    name: (req.body.name || '').trim(),
    courseCode: (req.body.courseCode || '').trim().toUpperCase(),
    courseName: (req.body.courseName || '').trim(),
    description: (req.body.description || '').trim(),
    meetingDay: req.body.meetingDay || '',
    meetingTime: req.body.meetingTime || ''
  };
  if (!values.name || !values.courseCode || !values.courseName) {
    const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(req.session.userId);
    return res.status(400).render('group-new', { courses, days: DAYS, error: 'Group name, course code and course name are required.', values });
  }

  const result = db.prepare(`INSERT INTO study_groups (name, course_code, course_name, description, meeting_day, meeting_time, owner_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(values.name, values.courseCode, values.courseName, values.description, values.meetingDay, values.meetingTime, req.session.userId);
  db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)').run(result.lastInsertRowid, req.session.userId);
  req.session.flash = `Study group "${values.name}" created. You are the owner.`;
  res.redirect(`/groups/${result.lastInsertRowid}`);
});

// Show one group's details and members
router.get('/:id', (req, res) => {
  const group = db.prepare(`${GROUP_LIST_SQL} WHERE g.id = ?`).get(req.session.userId, req.params.id);
  if (!group) return res.status(404).render('404');
  const members = db.prepare(`SELECT u.full_name, m.joined_at FROM group_members m JOIN users u ON u.id = m.user_id
    WHERE m.group_id = ? ORDER BY m.joined_at`).all(group.id);
  res.render('group-detail', { group, members });
});

// US6: join an existing group
router.post('/:id/join', (req, res) => {
  const group = db.prepare('SELECT * FROM study_groups WHERE id = ?').get(req.params.id);
  if (!group) return res.status(404).render('404');
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(group.id, req.session.userId);
  req.session.flash = `You joined "${group.name}".`;
  res.redirect(`/groups/${group.id}`);
});

module.exports = router;
