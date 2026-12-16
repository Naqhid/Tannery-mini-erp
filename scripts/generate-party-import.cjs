/**
 * Generates server/sql/migrations/080_import_suppliers_customers.sql
 * from "ERP-2026- MASTER.xlsx" (sheet 1 = suppliers, sheet 2 = customers).
 *
 *   node scripts/generate-party-import.cjs
 */
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'ERP-2026- MASTER.xlsx');
const OUT = path.join(ROOT, 'server', 'sql', 'migrations', '080_import_suppliers_customers.sql');

// GSTIN first two digits -> [state code, state name]
const GST_STATES = {
  '01': ['JK', 'Jammu and Kashmir'], '02': ['HP', 'Himachal Pradesh'], '03': ['PB', 'Punjab'],
  '04': ['CH', 'Chandigarh'], '05': ['UK', 'Uttarakhand'], '06': ['HR', 'Haryana'], '07': ['DL', 'Delhi'],
  '08': ['RJ', 'Rajasthan'], '09': ['UP', 'Uttar Pradesh'], '10': ['BR', 'Bihar'], '11': ['SK', 'Sikkim'],
  '12': ['AR', 'Arunachal Pradesh'], '13': ['NL', 'Nagaland'], '14': ['MN', 'Manipur'], '15': ['MZ', 'Mizoram'],
  '16': ['TR', 'Tripura'], '17': ['ML', 'Meghalaya'], '18': ['AS', 'Assam'], '19': ['WB', 'West Bengal'],
  '20': ['JH', 'Jharkhand'], '21': ['OD', 'Odisha'], '22': ['CG', 'Chhattisgarh'], '23': ['MP', 'Madhya Pradesh'],
  '24': ['GJ', 'Gujarat'], '26': ['DN', 'Dadra and Nagar Haveli and Daman and Diu'], '27': ['MH', 'Maharashtra'],
  '29': ['KA', 'Karnataka'], '30': ['GA', 'Goa'], '31': ['LD', 'Lakshadweep'], '32': ['KL', 'Kerala'],
  '33': ['TN', 'Tamil Nadu'], '34': ['PY', 'Puducherry'], '35': ['AN', 'Andaman and Nicobar Islands'],
  '36': ['TS', 'Telangana'], '37': ['AP', 'Andhra Pradesh'], '38': ['LA', 'Ladakh'],
};

// Foreign countries recognised from address text: keyword -> [code, name, phone code]
const FOREIGN = [
  ['BANGLADESH', ['BD', 'Bangladesh', '+880']],
  ['VIETNAM', ['VN', 'Vietnam', '+84']],
  ['INDONESIA', ['ID', 'Indonesia', '+62']],
  ['SINGAPORE', ['SG', 'Singapore', '+65']],
];

// Known cities, matched against the address text (the one appearing last wins).
const CITIES = [
  'Ranipet', 'Chennai', 'Vellore', 'Ambur', 'Agra', 'Kolkata', 'New Delhi', 'Delhi', 'Gurgaon', 'Bangalore',
  'Bengaluru', 'Walajapet', 'Melvisharam', 'Gudiyatham', 'Arcot', 'Jalandhar', 'Dindigul', 'Villupuram',
  'Peranamput', 'Katpadi', 'Dhaka', 'Hochi Minh City', 'Dong Nai City', 'Singapore',
];
const CITY_ALIAS = { BENGALURU: 'Bangalore', 'NEW DELHI': 'Delhi', PERANAMPUT: 'Peranampattu' };

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const q = (v) => (v === null || v === undefined || v === '' ? 'NULL'
  : `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`);

function parse(row) {
  const name = clean(row[0]).replace(/,+$/, '');
  const gstin = clean(row[1]).toUpperCase();
  const address = clean(row[2]);
  const up = address.toUpperCase();

  // pincode: last 6-digit group (allow "632 513")
  // must be at the end of the address (no words after it), else it is probably a street/door number
  const pins = [...address.matchAll(/(?<!\d)(\d{3})\s?(\d{3})(?!\d)/g)]
    .filter((m) => !/[A-Za-z]{3,}/.test(address.slice(m.index + m[0].length)));
  const pincode = pins.length ? pins[pins.length - 1][1] + pins[pins.length - 1][2] : null;

  let country = ['IN', 'India', '+91'];
  let state = null;
  if (/^\d{2}[0-9A-Z]{13}$/.test(gstin) && GST_STATES[gstin.slice(0, 2)]) {
    state = GST_STATES[gstin.slice(0, 2)];
  } else {
    const f = FOREIGN.find(([k]) => up.includes(k));
    if (f) country = f[1];
  }

  // city: latest-occurring known city in the address
  let city = null; let best = -1;
  for (const c of CITIES) {
    const idx = up.lastIndexOf(c.toUpperCase());
    if (idx >= best && idx >= 0 && (idx > best || (city && c.length > city.length))) { best = idx; city = c; }
  }
  if (city) city = CITY_ALIAS[city.toUpperCase()] || city;

  const pan = /^\d{2}[A-Z]{5}\d{4}[A-Z]/.test(gstin) ? gstin.slice(2, 12) : null;
  return { name, gstin: gstin || null, pan, address: address || null, pincode, city, state, country };
}

function readSheet(wb, idx, headerRegex) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[idx]], { header: 1, defval: '' });
  const out = []; const seen = new Set();
  for (const r of rows) {
    const n = clean(r[0]);
    if (!n || headerRegex.test(n)) continue;
    const p = parse(r);
    const key = p.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

const wb = XLSX.readFile(SRC);
const suppliers = readSheet(wb, 0, /^Sundry Creditors/i);
const customers = readSheet(wb, 1, /^Sundry Debtors/i);
const all = [...suppliers, ...customers];

// reference data needed
const countries = new Map([['IN', ['IN', 'India', '+91']]]);
const states = new Map();
const cities = new Map();
for (const p of all) {
  countries.set(p.country[0], p.country);
  if (p.state) states.set(p.state[0], p.state);
  if (p.city) {
    const sKey = p.state ? p.state[0] : '';
    cities.set(`${p.country[0]}|${sKey}|${p.city.toLowerCase()}`, { city: p.city, state: p.state, country: p.country, pincode: p.pincode });
  }
}

const L = [];
L.push(`-- Import suppliers (Sundry Creditors) and customers (Sundry Debtors) from ERP-2026- MASTER.xlsx`);
L.push(`-- Generated by scripts/generate-party-import.cjs. ${suppliers.length} suppliers, ${customers.length} customers.`);
L.push(`-- Idempotent: parties whose name already exists (not deleted) are skipped; countries/states/cities are created only if missing.`);
L.push(`-- State comes from the GSTIN prefix; country is India unless the address names another country.`);
L.push('');
L.push('START TRANSACTION;');
L.push('');
L.push('-- ---------- Countries ----------');
for (const [code, name, ph] of countries.values()) {
  L.push(`INSERT INTO countries (code, name, phone_code, status) SELECT ${q(code)}, ${q(name)}, ${q(ph)}, 'Active' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM countries WHERE code = ${q(code)});`);
}
L.push('');
L.push('-- ---------- States ----------');
for (const [code, name] of states.values()) {
  L.push(`INSERT INTO states (code, name, country_id, status) SELECT ${q(code)}, ${q(name)}, (SELECT id FROM countries WHERE code='IN'), 'Active' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM states WHERE name = ${q(name)} AND country_id = (SELECT id FROM countries WHERE code='IN'));`);
}
L.push('');
L.push('-- ---------- Cities ----------');
for (const c of cities.values()) {
  const cid = `(SELECT id FROM countries WHERE code=${q(c.country[0])})`;
  if (c.state) {
    const sid = `(SELECT id FROM states WHERE name=${q(c.state[1])} AND country_id=${cid} LIMIT 1)`;
    L.push(`INSERT INTO cities (name, state_id, country_id, pincode, status) SELECT ${q(c.city)}, ${sid}, ${cid}, ${q(c.pincode)}, 'Active' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM cities WHERE name = ${q(c.city)} AND state_id = ${sid} AND country_id = ${cid});`);
  }
}
// Foreign cities need a state_id (NOT NULL); skip them: stored as text on the party only.
L.push('');

function stage(table, list) {
  L.push(`DROP TEMPORARY TABLE IF EXISTS ${table};`);
  L.push(`CREATE TEMPORARY TABLE ${table} (seq INT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(200), gstin VARCHAR(20), pan VARCHAR(15), address TEXT, pincode VARCHAR(10), city VARCHAR(100), state VARCHAR(100), country VARCHAR(100), country_code VARCHAR(10)) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`);
  L.push(`INSERT INTO ${table} (name, gstin, pan, address, pincode, city, state, country, country_code) VALUES`);
  L.push(list.map((p) => `  (${[p.name, p.gstin, p.pan, p.address, p.pincode, p.city, p.state ? p.state[1] : null, p.country[1], p.country[0]].map(q).join(', ')})`).join(',\n') + ';');
  L.push('');
}

L.push('-- ---------- Suppliers ----------');
stage('tmp_import_suppliers', suppliers);
L.push(`SET @n := (SELECT COALESCE(MAX(CAST(SUBSTRING(code, 5) AS UNSIGNED)), 0) FROM suppliers WHERE code REGEXP '^SUP-[0-9]+$');`);
L.push(`INSERT INTO suppliers (code, name, city, state, country, address, pincode, gstin, pan, status, country_id, state_id, city_id)
SELECT CONCAT('SUP-', LPAD(@n := @n + 1, 5, '0')), t.name, t.city, t.state, t.country, t.address, t.pincode, t.gstin, t.pan, 'Active',
  co.id, st.id, ci.id
FROM tmp_import_suppliers t
LEFT JOIN countries co ON co.code = t.country_code
LEFT JOIN states st ON st.name = t.state AND st.country_id = co.id
LEFT JOIN cities ci ON ci.name = t.city AND ci.state_id = st.id AND ci.country_id = co.id
WHERE NOT EXISTS (SELECT 1 FROM suppliers s WHERE LOWER(s.name) = LOWER(t.name) AND s.deleted_at IS NULL)
ORDER BY t.seq;`);
L.push('DROP TEMPORARY TABLE tmp_import_suppliers;');
L.push('');
L.push('-- ---------- Customers ----------');
stage('tmp_import_customers', customers);
L.push(`SET @n := (SELECT COALESCE(MAX(CAST(SUBSTRING(code, 6) AS UNSIGNED)), 0) FROM customers WHERE code REGEXP '^CUST-[0-9]+$');`);
L.push(`INSERT INTO customers (code, name, city, state, country, status, category, currency, billing_address, shipping_address, pin_code, gstin, pan, country_id, state_id, city_id)
SELECT CONCAT('CUST-', LPAD(@n := @n + 1, 5, '0')), t.name, t.city, t.state, t.country, 'Active',
  IF(t.country_code = 'IN', 'domestic', 'export'), IF(t.country_code = 'IN', 'inr', 'usd'),
  t.address, t.address, t.pincode, t.gstin, t.pan, co.id, st.id, ci.id
FROM tmp_import_customers t
LEFT JOIN countries co ON co.code = t.country_code
LEFT JOIN states st ON st.name = t.state AND st.country_id = co.id
LEFT JOIN cities ci ON ci.name = t.city AND ci.state_id = st.id AND ci.country_id = co.id
WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE LOWER(c.name) = LOWER(t.name) AND c.deleted_at IS NULL)
ORDER BY t.seq;`);
L.push('DROP TEMPORARY TABLE tmp_import_customers;');
L.push('');
L.push('COMMIT;');

fs.writeFileSync(OUT, L.join('\n') + '\n');
console.log(`Wrote ${OUT}`);
console.log(`suppliers=${suppliers.length} customers=${customers.length}`);
console.log('--- parsed (name | state | city | pin | country) ---');
for (const [label, list] of [['SUP', suppliers], ['CUS', customers]]) {
  for (const p of list) console.log(`${label} ${p.name.slice(0, 34).padEnd(34)} | ${(p.state ? p.state[1] : '-').padEnd(14)} | ${(p.city || '-').padEnd(12)} | ${p.pincode || '-'} | ${p.country[1]}`);
}
