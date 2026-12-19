const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');

const router = express.Router();
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');
const ALLOWED = ['.pdf', '.docx', '.pptx', '.xlsx', '.txt', '.png', '.jpg', '.jpeg'];
const MAX_MB = 10;

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Save uploads under a random name and reject wrong types or files over 10 MB
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.includes(path.extname(file.originalname).toLowerCase())) return cb(null, true);
    cb(new Error(`Only ${ALLOWED.join(', ')} files are allowed.`));
  }
}).single('file');

router.use(requireLogin);

// Groups the student belongs to and courses they take, for the upload form and filters
const myGroups = (userId) => db.prepare(`SELECT g.id, g.name, g.course_code FROM study_groups g
  JOIN group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY g.name`).all(userId);
const myCourses = (userId) => db.prepare('SELECT course_code, course_name FROM user_courses WHERE user_id = ? ORDER BY course_code').all(userId);

// US4b, US4c: list resources, search by keyword and filter by course
router.get('/', (req, res) => {
  const q = (req.query.q || '').trim();
  const course = (req.query.course || '').trim();
  const where = [];
  const params = [];
  if (q) { where.push('(r.title LIKE ? OR r.description LIKE ? OR r.course_code LIKE ? OR r.original_name LIKE ?)'); params.push(...Array(4).fill(`%${q}%`)); }
  if (course) { where.push('r.course_code = ?'); params.push(course); }
  const resources = db.prepare(`SELECT r.*, u.full_name AS uploader_name, g.name AS group_name
    FROM resources r JOIN users u ON u.id = r.uploader_id LEFT JOIN study_groups g ON g.id = r.group_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.created_at DESC, r.id DESC`).all(...params);
  const courseOptions = db.prepare('SELECT DISTINCT course_code FROM resources ORDER BY course_code').all().map(r => r.course_code);
  res.render('resources', { resources, q, course, courseOptions });
});

// US7: show the upload form (a group can be pre-selected from its page)
router.get('/new', (req, res) => {
  res.render('resource-new', {
    error: null, values: { groupId: req.query.group || '' },
    groups: myGroups(req.session.userId), courses: myCourses(req.session.userId), allowed: ALLOWED, maxMb: MAX_MB
  });
});

// US7: save the uploaded file and its details
router.post('/', (req, res) => {
  upload(req, res, (err) => {
    const userId = req.session.userId;
    const values = {
      title: (req.body.title || '').trim(),
      description: (req.body.description || '').trim(),
      courseCode: (req.body.courseCode || '').trim().toUpperCase(),
      groupId: req.body.groupId || ''
    };
    const fail = (message) => {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).render('resource-new', { error: message, values, groups: myGroups(userId), courses: myCourses(userId), allowed: ALLOWED, maxMb: MAX_MB });
    };

    if (err) return fail(err.code === 'LIMIT_FILE_SIZE' ? `File is larger than ${MAX_MB} MB.` : err.message);
    if (!req.file) return fail('Choose a file to upload.');
    if (!values.title) return fail('Title is required.');

    let groupId = null;
    if (values.groupId) {
      const group = myGroups(userId).find(g => String(g.id) === String(values.groupId));
      if (!group) return fail('You can only share files with groups you belong to.');
      groupId = group.id;
      values.courseCode = values.courseCode || group.course_code;
    }
    if (!values.courseCode) return fail('Course code is required.');

    db.prepare(`INSERT INTO resources (title, description, course_code, group_id, uploader_id, original_name, stored_name, mime_type, size_bytes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(values.title, values.description, values.courseCode, groupId, userId,
      req.file.originalname, req.file.filename, req.file.mimetype, req.file.size);
    req.session.flash = `"${values.title}" uploaded.`;
    res.redirect(groupId ? `/groups/${groupId}` : '/resources');
  });
});

// US8: download a resource (logged-in users only, NFR6)
router.get('/:id/download', (req, res) => {
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(req.params.id);
  if (!resource) return res.status(404).render('404');
  const filePath = path.join(UPLOAD_DIR, resource.stored_name);
  if (!fs.existsSync(filePath)) return res.status(404).render('404');
  res.download(filePath, resource.original_name);
});

// US10c and owners: the uploader or an administrator can remove a resource
router.post('/:id/delete', (req, res) => {
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(req.params.id);
  if (!resource) return res.status(404).render('404');
  const isAdmin = res.locals.currentUser.role === 'admin';
  if (resource.uploader_id !== req.session.userId && !isAdmin) return res.status(403).render('403');
  db.prepare('DELETE FROM resources WHERE id = ?').run(resource.id);
  fs.unlink(path.join(UPLOAD_DIR, resource.stored_name), () => {});
  req.session.flash = `"${resource.title}" removed.`;
  const next = req.body.next;
  res.redirect(typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/resources');
});

module.exports = router;
