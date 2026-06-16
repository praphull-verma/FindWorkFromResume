const db = require('./src/intelligence/db');
db.getDb().prepare(`UPDATE companies SET career_url = 'https://www.metacareers.com/jobs/' WHERE company_name = 'Meta'`).run();
console.log('DB fixed');
