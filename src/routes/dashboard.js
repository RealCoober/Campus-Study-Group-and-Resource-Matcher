const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');
const { recommendGroups, recommendClassmates } = require('../matching');

const router = express.Router();

// US11: one page with the student's groups, invitations, top matches and recent resources
router.get('/', requireLogin, (req, res) => {
  const userId = req.session.userId;

  const myGroups = db.prepare(`SELECT g.*, (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id) AS member_count
    FROM study_groups g JOIN group_members gm ON gm.group_id = g.id
    WHERE gm.user_id = ? ORDER BY g.name`).all(userId);

  const invites = db.prepare(`SELECT i.id, g.name AS group_name, g.course_code, u.full_name AS inviter_name
    FROM invitations i JOIN study_groups g ON g.id = i.group_id JOIN users u ON u.id = i.inviter_id
    WHERE i.invitee_id = ? AND i.status = 'pending' ORDER BY i.created_at DESC`).all(userId);

  const recentResources = db.prepare(`SELECT r.*, u.full_name AS uploader_name FROM resources r JOIN users u ON u.id = r.uploader_id
    WHERE r.course_code IN (SELECT course_code FROM user_courses WHERE user_id = ?)
       OR r.group_id IN (SELECT group_id FROM group_members WHERE user_id = ?)
    ORDER BY r.created_at DESC, r.id DESC LIMIT 5`).all(userId, userId);

  const courseCount = db.prepare('SELECT COUNT(*) AS n FROM user_courses WHERE user_id = ?').get(userId).n;
  const slotCount = db.prepare('SELECT COUNT(*) AS n FROM availability WHERE user_id = ?').get(userId).n;

  res.render('dashboard', {
    myGroups, invites, recentResources, courseCount, slotCount,
    groupRecs: recommendGroups(userId, 3),
    classmateRecs: recommendClassmates(userId, 3)
  });
});

module.exports = router;
