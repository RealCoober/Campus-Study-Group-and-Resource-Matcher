const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');
const { recommendGroups, recommendClassmates } = require('../matching');

const router = express.Router();

// US9a-US9d: full ranked lists of recommended groups and classmates
router.get('/', requireLogin, (req, res) => {
  const userId = req.session.userId;
  const courseCount = db.prepare('SELECT COUNT(*) AS n FROM user_courses WHERE user_id = ?').get(userId).n;
  res.render('recommendations', {
    courseCount,
    groupRecs: recommendGroups(userId),
    classmateRecs: recommendClassmates(userId)
  });
});

module.exports = router;
