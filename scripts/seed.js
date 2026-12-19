const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const db = require('../src/db');
require('../src/sessionStore');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const PASSWORD = 'password123';

// Wipe existing data so every teammate starts from the same sample set
db.exec(`DELETE FROM sessions; DELETE FROM invitations; DELETE FROM resources; DELETE FROM group_members;
  DELETE FROM study_groups; DELETE FROM availability; DELETE FROM user_courses; DELETE FROM users;
  DELETE FROM sqlite_sequence;`);
fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const COURSES = {
  'CPAN 359': 'Software Development Methodologies',
  'CPAN 212': 'Web Development Frameworks',
  'CPAN 228': 'Database Design',
  'MATH 115': 'Statistics for Computing'
};

// Sample people: [name, email, role, courses, availability, interests, study mode, group size]
const PEOPLE = [
  ['Admin User', 'admin@campus.ca', 'admin', [], [], '', 'either', 'any'],
  ['Student One', 'student1@campus.ca', 'student', ['CPAN 359', 'CPAN 212'], [['Monday', '14:00', '17:00'], ['Wednesday', '18:00', '20:00']], 'web development, agile', 'in-person', 'small'],
  ['Student Two', 'student2@campus.ca', 'student', ['CPAN 359', 'CPAN 228'], [['Monday', '15:00', '18:00'], ['Thursday', '10:00', '12:00']], 'databases, agile', 'online', 'small'],
  ['Student Three', 'student3@campus.ca', 'student', ['CPAN 212', 'MATH 115'], [['Tuesday', '13:00', '16:00']], 'web development, statistics', 'in-person', 'large'],
  ['Student Four', 'student4@campus.ca', 'student', ['CPAN 359', 'MATH 115'], [['Wednesday', '17:00', '21:00']], 'exam prep', 'either', 'any'],
  ['Student Five', 'student5@campus.ca', 'student', ['CPAN 228'], [['Friday', '09:00', '12:00']], 'databases', 'online', 'any']
];

const hash = bcrypt.hashSync(PASSWORD, 10);
const ids = {};
for (const [name, email, role, courses, slots, interests, mode, size] of PEOPLE) {
  const { lastInsertRowid: id } = db.prepare(`INSERT INTO users (full_name, email, password_hash, role, interests, study_mode, group_size)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(name, email, hash, role, interests, mode, size);
  ids[email] = Number(id);
  for (const code of courses) db.prepare('INSERT INTO user_courses (user_id, course_code, course_name) VALUES (?, ?, ?)').run(id, code, COURSES[code]);
  for (const [day, start, end] of slots) db.prepare('INSERT INTO availability (user_id, day, start_time, end_time) VALUES (?, ?, ?, ?)').run(id, day, start, end);
}

// Sample groups: [name, course, description, day, time, owner, extra members]
const GROUPS = [
  ['CPAN 359 Exam Prep', 'CPAN 359', 'Weekly review of Scrum, user stories and UML before the final.', 'Monday', '15:30', 'student1@campus.ca', ['student2@campus.ca']],
  ['Agile Project Help', 'CPAN 359', 'Help with sprint reports and backlog grooming.', 'Wednesday', '18:30', 'student4@campus.ca', []],
  ['Express & EJS Study Crew', 'CPAN 212', 'Build small Express apps together and debug each other\'s code.', 'Tuesday', '14:00', 'student3@campus.ca', ['student1@campus.ca']],
  ['SQL Practice Night', 'CPAN 228', 'Practice joins, normalization and ER diagrams.', 'Friday', '10:00', 'student5@campus.ca', ['student2@campus.ca']],
  ['Stats Homework Group', 'MATH 115', 'Work through weekly problem sets.', 'Tuesday', '15:00', 'student3@campus.ca', ['student4@campus.ca']]
];

const groupIds = {};
for (const [name, code, desc, day, time, owner, members] of GROUPS) {
  const { lastInsertRowid: gid } = db.prepare(`INSERT INTO study_groups (name, course_code, course_name, description, meeting_day, meeting_time, owner_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(name, code, COURSES[code], desc, day, time, ids[owner]);
  groupIds[name] = Number(gid);
  for (const email of [owner, ...members]) db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)').run(gid, ids[email]);
}

// Sample resources written as small text files: [title, course, group or null, uploader, file name, body]
const RESOURCES = [
  ['Scrum Roles Cheat Sheet', 'CPAN 359', 'CPAN 359 Exam Prep', 'student1@campus.ca', 'scrum-roles.txt', 'Product Owner: owns the backlog.\nScrum Master: removes blockers.\nDevelopers: build the increment.'],
  ['User Story Template', 'CPAN 359', null, 'student2@campus.ca', 'user-story-template.txt', 'As a <role>, I want <goal> so that <reason>.\nPre-conditions:\nPost-conditions:'],
  ['Express Routing Notes', 'CPAN 212', 'Express & EJS Study Crew', 'student3@campus.ca', 'express-routing.txt', 'app.get(path, handler)\nrouter.use(middleware)\nres.render(view, data)'],
  ['Normalization Summary', 'CPAN 228', null, 'student5@campus.ca', 'normalization.txt', '1NF: atomic values\n2NF: no partial dependency\n3NF: no transitive dependency']
];

for (const [title, code, groupName, uploader, fileName, body] of RESOURCES) {
  const stored = crypto.randomUUID() + '.txt';
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), body);
  db.prepare(`INSERT INTO resources (title, course_code, group_id, uploader_id, original_name, stored_name, mime_type, size_bytes)
    VALUES (?, ?, ?, ?, ?, ?, 'text/plain', ?)`).run(title, code, groupName ? groupIds[groupName] : null, ids[uploader], fileName, stored, Buffer.byteLength(body));
}

// One pending invitation so the invite flow can be shown
db.prepare('INSERT INTO invitations (group_id, inviter_id, invitee_id) VALUES (?, ?, ?)')
  .run(groupIds['Agile Project Help'], ids['student4@campus.ca'], ids['student2@campus.ca']);

console.log('Sample data loaded.');
console.log(`Students: student1@campus.ca to student5@campus.ca  |  Admin: admin@campus.ca  |  Password for all: ${PASSWORD}`);
