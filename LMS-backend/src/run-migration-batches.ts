import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

require('dotenv').config();

const FILES = ['012_batches_attendance_polls.sql', '013_question_sets_assignments_practice.sql', '014_exam_security.sql', '015_notes_jobs_support_projects.sql', '016_sql_practice.sql'];

async function run() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is missing');
  const client = new Client({
    connectionString: url,
    ssl: url.includes('localhost') ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query('BEGIN');
    for (const file of FILES) {
      await client.query(fs.readFileSync(path.join(__dirname, '../migrations', file), 'utf8'));
    }
    await client.query('COMMIT');
    console.log('Batch, assignment, practice, exam security and campus tables are ready');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
