import pool from '../config/db.js';

// For GET responses, add created_by_name / updated_by_name next to the numeric
// created_by / updated_by ids so every list and detail screen can show who
// created and last changed a record. Rows without those ids are left unchanged.
const isId = (v) => Number.isInteger(Number(v)) && Number(v) > 0 && v !== null && v !== '';

export function auditNames(req, res, next) {
  if (req.method !== 'GET') return next();

  const original = res.json.bind(res);
  res.json = (body) => {
    const records = Array.isArray(body?.data) ? body.data : (body?.data && typeof body.data === 'object' ? [body.data] : []);
    const targets = records.filter((r) => r && typeof r === 'object' && ('created_by' in r || 'updated_by' in r));
    if (targets.length === 0) return original(body);

    const ids = new Set();
    for (const r of targets) {
      if (isId(r.created_by)) ids.add(Number(r.created_by));
      if (isId(r.updated_by)) ids.add(Number(r.updated_by));
    }
    // Rows with no recorded user still get the (null) name fields, so list
    // screens show the columns with "—" instead of hiding them.
    if (ids.size === 0) {
      for (const r of targets) {
        if (r.created_by_name === undefined) r.created_by_name = null;
        if (r.updated_by_name === undefined) r.updated_by_name = null;
      }
      return original(body);
    }

    pool.query('SELECT id, full_name, username FROM users WHERE id IN (?)', [[...ids]])
      .then(([users]) => {
        const names = new Map(users.map((u) => [u.id, u.full_name || u.username]));
        for (const r of targets) {
          if (r.created_by_name === undefined) r.created_by_name = names.get(Number(r.created_by)) || null;
          if (r.updated_by_name === undefined) r.updated_by_name = names.get(Number(r.updated_by)) || null;
        }
      })
      .catch(() => { /* names are optional; never fail the request */ })
      .finally(() => original(body));
    return res;
  };
  next();
}
