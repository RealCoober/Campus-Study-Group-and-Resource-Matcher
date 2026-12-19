const db = require('./db');

// Turn "HH:MM" into minutes so times can be compared
const toMinutes = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
};

// Split a comma-separated interests string into clean lowercase tags
const toTags = (text) => String(text || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

// Load everything the matching engine needs about one student
function loadProfile(userId) {
  const user = db.prepare('SELECT id, full_name, interests, study_mode, group_size FROM users WHERE id = ?').get(userId);
  const courses = db.prepare('SELECT course_code, course_name FROM user_courses WHERE user_id = ?').all(userId);
  const slots = db.prepare('SELECT day, start_time, end_time FROM availability WHERE user_id = ?').all(userId);
  return { ...user, courses, courseCodes: new Set(courses.map(c => c.course_code)), slots, tags: toTags(user.interests) };
}

// US9b: is a group's meeting time inside one of the student's free slots?
function fitsAvailability(slots, day, time) {
  if (!day || !time) return false;
  const t = toMinutes(time);
  return slots.some(s => s.day === day && toMinutes(s.start_time) <= t && t < toMinutes(s.end_time));
}

// Count overlapping free time (in minutes) between two students' weekly slots
function overlapMinutes(a, b) {
  let total = 0;
  for (const x of a) for (const y of b) {
    if (x.day !== y.day) continue;
    const start = Math.max(toMinutes(x.start_time), toMinutes(y.start_time));
    const end = Math.min(toMinutes(x.end_time), toMinutes(y.end_time));
    if (end > start) total += end - start;
  }
  return total;
}

// US9a, US9b, US9c: rank study groups the student has not joined, with reasons
function recommendGroups(userId, limit = 20) {
  const me = loadProfile(userId);
  if (me.courseCodes.size === 0) return [];

  const groups = db.prepare(`
    SELECT g.*, u.full_name AS owner_name,
           (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id) AS member_count
    FROM study_groups g JOIN users u ON u.id = g.owner_id
    WHERE g.id NOT IN (SELECT group_id FROM group_members WHERE user_id = ?)`).all(userId);

  return groups
    .filter(g => me.courseCodes.has(g.course_code))
    .map(g => {
      let score = 50;
      const reasons = [`Shares your course ${g.course_code}`];
      if (fitsAvailability(me.slots, g.meeting_day, g.meeting_time)) {
        score += 30;
        reasons.push(`Meets ${g.meeting_day} at ${g.meeting_time}, when you're free`);
      }
      if (me.group_size === 'small' && g.member_count < 5) { score += 10; reasons.push('Small group, as you prefer'); }
      if (me.group_size === 'large' && g.member_count >= 5) { score += 10; reasons.push('Larger group, as you prefer'); }
      return { ...g, score, reasons };
    })
    .sort((a, b) => b.score - a.score || b.member_count - a.member_count)
    .slice(0, limit);
}

// US9a, US9b, US9c: rank classmates by shared courses, free time, interests and study mode
function recommendClassmates(userId, limit = 20) {
  const me = loadProfile(userId);
  if (me.courseCodes.size === 0) return [];

  const others = db.prepare(`SELECT DISTINCT u.id FROM users u JOIN user_courses c ON c.user_id = u.id
    WHERE u.id != ? AND u.status = 'active' AND u.role = 'student'`).all(userId);

  return others
    .map(({ id }) => {
      const them = loadProfile(id);
      const shared = them.courses.filter(c => me.courseCodes.has(c.course_code));
      if (shared.length === 0) return null;

      let score = shared.length * 20;
      const reasons = [`Shares ${shared.map(c => c.course_code).join(', ')}`];
      const overlap = overlapMinutes(me.slots, them.slots);
      if (overlap > 0) {
        score += Math.min(30, Math.round(overlap / 30) * 5);
        reasons.push(`${Math.round(overlap / 60 * 10) / 10} h of free time in common each week`);
      }
      const commonTags = them.tags.filter(t => me.tags.includes(t));
      if (commonTags.length) { score += commonTags.length * 5; reasons.push(`Also interested in ${commonTags.join(', ')}`); }
      if (me.study_mode !== 'either' && me.study_mode === them.study_mode) { score += 5; reasons.push(`Also prefers studying ${me.study_mode === 'online' ? 'online' : 'in person'}`); }

      return { id, full_name: them.full_name, sharedCourses: shared, score, reasons };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

module.exports = { recommendGroups, recommendClassmates, toTags };
