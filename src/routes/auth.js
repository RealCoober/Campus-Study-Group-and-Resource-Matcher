const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');

const router = express.Router();

// Landing page: send logged-in students to the dashboard, everyone else to login
router.get('/', (req, res) => res.redirect(req.session.userId ? '/dashboard' : '/login'));

// Old Sprint 2 home page now points to the dashboard
router.get('/home', (req, res) => res.redirect('/dashboard'));

// US1: show the registration form
router.get('/register', (req, res) => res.render('register', { error: null, values: {} }));

// US1: create a new account with a hashed password
router.post('/register', (req, res) => {
  const fullName = (req.body.fullName || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const { password, confirmPassword } = req.body;
  const values = { fullName, email };

  if (!fullName || !email || !password) {
    return res.status(400).render('register', { error: 'All fields are required.', values });
  }
  if (password.length < 8) {
    return res.status(400).render('register', { error: 'Password must be at least 8 characters.', values });
  }
  if (password !== confirmPassword) {
    return res.status(400).render('register', { error: 'Passwords do not match.', values });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(400).render('register', { error: 'An account with that email already exists.', values });
  }

  const hash = bcrypt.hashSync(password, 10);
  db.prepare('INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)').run(fullName, email, hash);
  req.session.flash = 'Account created. Please log in.';
  res.redirect('/login');
});

// US2: show the login form
router.get('/login', (req, res) => res.render('login', { error: null, email: '' }));

// US2, US10b: check email and password, block deactivated accounts, then start a session
router.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  if (!user || !bcrypt.compareSync(req.body.password || '', user.password_hash)) {
    return res.status(401).render('login', { error: 'Invalid email or password.', email });
  }
  if (user.status !== 'active') {
    return res.status(403).render('login', { error: 'This account has been deactivated. Contact an administrator.', email });
  }
  req.session.regenerate(() => {
    req.session.userId = user.id;
    res.redirect(user.role === 'admin' ? '/admin' : '/dashboard');
  });
});

// US13: log out and end the session
router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
