console.log('start');
import('dotenv/config').then(async () => {
  const mysql = (await import('mysql2/promise')).default;
  console.log('db', process.env.DB_HOST, process.env.DB_NAME);
  const c = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, connectTimeout: 5000 });
  const [a] = await c.query('select l.lot_no,l.article,p.grade,p.status,p.rack_location is not null as racked,count(*) n, max(p.graded_at) g, max(p.stored_at) s from rmw_pieces p join rmw_lots l on l.id=p.lot_id group by 1,2,3,4,5');
  console.log(JSON.stringify(a, null, 1));
  process.exit(0);
}).catch((e) => { console.log('ERR', e.message); process.exit(1); });
