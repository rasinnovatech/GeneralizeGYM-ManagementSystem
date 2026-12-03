import app from './app.js';
import { env } from './config/env.js';
import { testConnection } from './config/database.js';
import { runLapseJob } from './services/gym.service.js';

async function start() {
  const dbOk = await testConnection();
  if (!dbOk) {
    console.error('Cannot start without database');
    process.exit(1);
  }

  // Auto-lapse unpaid members: once at startup, then every 6 hours.
  const lapse = () => runLapseJob().catch((e) => console.error('Lapse job failed:', e));
  void lapse();
  setInterval(lapse, 6 * 60 * 60 * 1000).unref();

  app.listen(env.PORT, () => {
    console.log(`🚀 Server running on http://localhost:${env.PORT}`);
    console.log(`   Environment: ${env.NODE_ENV}`);
  });
}

start();
