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

// Only allow redirects back to pages inside this app
const safeNext = (next, fallback) => (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : fallback);

// Read and clean the create/edit group form
function readGroupForm(body) {
  return {
    name: (body.name || '').trim(),
    courseCode: (body.courseCode || '').trim().toUpperCase(),
    courseName: (body.courseName || '').trim(),
    description: (body.description || '').trim(),
    meetingDay: DAYS.includes(body.meetingDay) ? body.meetingDay : '',
    meetingTime: body.meetingTime || ''
  };
}

// Load a group the current student owns, or null
const ownedGroup = (groupId, userId) => db.prepare('SELECT * FROM study_groups WHERE id = ? AND owner_id = ?').get(groupId, userId);

// US4a, US4c: browse all groups, search by course code or name, and filter by course
router.get('/', (req, res) => {
  const q = (req.query.q || '').trim();
  const course = (req.query.course || '').trim();
  const where = [];
  const params = [req.session.userId];
  if (q) { where.push('(g.course_code LIKE ? OR g.course_name LIKE ? OR g.name LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (course) { where.push('g.course_code = ?'); params.push(course); }
  const sql = `${GROUP_LIST_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY g.created_at DESC, g.id DESC`;
  const groups = db.prepare(sql).all(...params);
  const courseOptions = db.prepare('SELECT DISTINCT course_code FROM study_groups ORDER BY course_code').all().map(r => r.course_code);
  res.render('groups', { groups, q, course, courseOptions });
});

// US5: show the create-group form, pre-filled with the student's courses
router.get('/new', (req, res) => {
  const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(req.session.userId);
  res.render('group-new', { courses, days: DAYS, error: null, values: {}, editing: null });
});

// US5: create the group and add the creator as owner and first member
router.post('/', (req, res) => {
  const values = readGroupForm(req.body);
  if (!values.name || !values.courseCode || !values.courseName) {
    const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(req.session.userId);
    return res.status(400).render('group-new', { courses, days: DAYS, error: 'Group name, course code and course name are required.', values, editing: null });
  }

  const result = db.prepare(`INSERT INTO study_groups (name, course_code, course_name, description, meeting_day, meeting_time, owner_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(values.name, values.courseCode, values.courseName, values.description, values.meetingDay, values.meetingTime, req.session.userId);
  db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)').run(result.lastInsertRowid, req.session.userId);
  req.session.flash = `Study group "${values.name}" created. You are the owner.`;
  res.redirect(`/groups/${result.lastInsertRowid}`);
});

// US14: show one group's details, members, shared resources and (for the owner) invitations
router.get('/:id', (req, res) => {
  const group = db.prepare(`${GROUP_LIST_SQL} WHERE g.id = ?`).get(req.session.userId, req.params.id);
  if (!group) return res.status(404).render('404');
  const members = db.prepare(`SELECT u.id, u.full_name, m.joined_at FROM group_members m JOIN users u ON u.id = m.user_id
    WHERE m.group_id = ? ORDER BY m.joined_at`).all(group.id);
  const resources = db.prepare(`SELECT r.*, u.full_name AS uploader_name FROM resources r JOIN users u ON u.id = r.uploader_id
    WHERE r.group_id = ? ORDER BY r.created_at DESC, r.id DESC`).all(group.id);
  const isOwner = group.owner_id === req.session.userId;
  const invites = isOwner
    ? db.prepare(`SELECT i.status, u.full_name FROM invitations i JOIN users u ON u.id = i.invitee_id
        WHERE i.group_id = ? ORDER BY i.created_at DESC`).all(group.id)
    : [];
  res.render('group-detail', { group, members, resources, isOwner, invites, error: req.query.error || null });
});

// US6, US9d: join an existing group, then return to where the student came from
router.post('/:id/join', (req, res) => {
  const group = db.prepare('SELECT * FROM study_groups WHERE id = ?').get(req.params.id);
  if (!group) return res.status(404).render('404');
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(group.id, req.session.userId);
  db.prepare("UPDATE invitations SET status = 'accepted' WHERE group_id = ? AND invitee_id = ? AND status = 'pending'").run(group.id, req.session.userId);
  req.session.flash = `You joined "${group.name}".`;
  res.redirect(safeNext(req.body.next, `/groups/${group.id}`));
});

// US16: leave a group (owners must delete the group instead)
router.post('/:id/leave', (req, res) => {
  const group = db.prepare('SELECT * FROM study_groups WHERE id = ?').get(req.params.id);
  if (!group) return res.status(404).render('404');
  if (group.owner_id === req.session.userId) {
    return res.redirect(`/groups/${group.id}?error=` + encodeURIComponent('Owners cannot leave their own group. Delete it instead.'));
  }
  db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(group.id, req.session.userId);
  req.session.flash = `You left "${group.name}".`;
  res.redirect('/groups');
});

// US17: show the edit form to the group owner
router.get('/:id/edit', (req, res) => {
  const group = ownedGroup(req.params.id, req.session.userId);
  if (!group) return res.status(403).render('403');
  const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(req.session.userId);
  const values = { name: group.name, courseCode: group.course_code, courseName: group.course_name, description: group.description, meetingDay: group.meeting_day, meetingTime: group.meeting_time };
  res.render('group-new', { courses, days: DAYS, error: null, values, editing: group });
});

// US17: save changes to a group the student owns
router.post('/:id/edit', (req, res) => {
  const group = ownedGroup(req.params.id, req.session.userId);
  if (!group) return res.status(403).render('403');
  const values = readGroupForm(req.body);
  if (!values.name || !values.courseCode || !values.courseName) {
    const courses = db.prepare('SELECT * FROM user_courses WHERE user_id = ? ORDER BY course_code').all(req.session.userId);
    return res.status(400).render('group-new', { courses, days: DAYS, error: 'Group name, course code and course name are required.', values, editing: group });
  }
  db.prepare(`UPDATE study_groups SET name = ?, course_code = ?, course_name = ?, description = ?, meeting_day = ?, meeting_time = ? WHERE id = ?`)
    .run(values.name, values.courseCode, values.courseName, values.description, values.meetingDay, values.meetingTime, group.id);
  req.session.flash = 'Group details updated.';
  res.redirect(`/groups/${group.id}`);
});

// US17: delete a group the student owns (members and invitations go with it)
router.post('/:id/delete', (req, res) => {
  const group = ownedGroup(req.params.id, req.session.userId);
  if (!group) return res.status(403).render('403');
  db.prepare('DELETE FROM study_groups WHERE id = ?').run(group.id);
  req.session.flash = `Deleted "${group.name}".`;
  res.redirect('/groups');
});

// US12: owner invites a classmate by email, or by id from the classmate search
router.post('/:id/invite', (req, res) => {
  const group = ownedGroup(req.params.id, req.session.userId);
  if (!group) return res.status(403).render('403');
  const back = safeNext(req.body.next, `/groups/${group.id}`);
  const fail = (msg) => res.redirect(back + (back.includes('?') ? '&' : '?') + 'error=' + encodeURIComponent(msg));

  const invitee = req.body.inviteeId
    ? db.prepare("SELECT * FROM users WHERE id = ? AND status = 'active'").get(req.body.inviteeId)
    : db.prepare("SELECT * FROM users WHERE email = ? AND status = 'active'").get((req.body.email || '').trim().toLowerCase());
  if (!invitee) return fail('No active student has that email.');
  if (db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(group.id, invitee.id)) {
    return fail(`${invitee.full_name} is already a member.`);
  }

  db.prepare(`INSERT INTO invitations (group_id, inviter_id, invitee_id) VALUES (?, ?, ?)
    ON CONFLICT (group_id, invitee_id) DO UPDATE SET status = 'pending', created_at = datetime('now')`).run(group.id, req.session.userId, invitee.id);
  req.session.flash = `Invitation sent to ${invitee.full_name}.`;
  res.redirect(back);
});

module.exports = router;
