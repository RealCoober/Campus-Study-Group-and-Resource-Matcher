const db = require('../src/db');

// Usage: npm run make-admin -- someone@school.ca
const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run make-admin -- <email>');
  process.exit(1);
}

const result = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
console.log(result.changes ? `${email} is now an administrator.` : `No account found for ${email}. Register it first.`);
