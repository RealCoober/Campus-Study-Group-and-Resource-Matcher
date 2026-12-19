const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');

const router = express.Router();
router.use(requireLogin);

// Load a pending invitation that belongs to the current student
const myInvite = (id, userId) => db.prepare(`SELECT i.*, g.name AS group_name FROM invitations i JOIN study_groups g ON g.id = i.group_id
  WHERE i.id = ? AND i.invitee_id = ? AND i.status = 'pending'`).get(id, userId);

// US12: accept an invitation and join the group
router.post('/:id/accept', (req, res) => {
  const invite = myInvite(req.params.id, req.session.userId);
  if (!invite) return res.status(404).render('404');
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(invite.group_id, req.session.userId);
  db.prepare("UPDATE invitations SET status = 'accepted' WHERE id = ?").run(invite.id);
  req.session.flash = `You joined "${invite.group_name}".`;
  res.redirect(`/groups/${invite.group_id}`);
});

// US12: decline an invitation
router.post('/:id/decline', (req, res) => {
  const invite = myInvite(req.params.id, req.session.userId);
  if (!invite) return res.status(404).render('404');
  db.prepare("UPDATE invitations SET status = 'declined' WHERE id = ?").run(invite.id);
  req.session.flash = `Invitation to "${invite.group_name}" declined.`;
  res.redirect('/dashboard');
});

module.exports = router;
