import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const pg = new EmbeddedPostgres({
  databaseDir: path.join(rootDir, '.pgdata'),
  user: 'syi_user',
  password: 'syi_dev_password',
  port: 5432,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

async function main() {
  try {
    await pg.initialise();
  } catch (err) {
    // ignore if already initialized
  }

  await pg.start();
  try {
    await pg.createDatabase('sell_your_idea');
    console.log('Created database sell_your_idea (UTF8).');
  } catch {
    // already exists
  }

  console.log('Local PostgreSQL running on postgresql://syi_user:syi_dev_password@localhost:5432/sell_your_idea');

  const shutdown = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start local PostgreSQL:', err);
  process.exit(1);
});
