import 'dotenv/config';
import { createApp } from './app';
import { loadConfig } from './config';
import { createDatabase, migrate } from './db';
import { seedCatalog } from './products';

const config = loadConfig(process.env);
const db = createDatabase(config.databasePath);
migrate(db);
seedCatalog(db);

const app = createApp({ db, config });
app.listen(config.port, () => {
  console.log(`API da loja em http://localhost:${config.port} (modo ${config.paymentMode})`);
});
