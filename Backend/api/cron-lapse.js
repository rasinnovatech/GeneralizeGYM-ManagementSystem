// Daily job (see vercel.json "crons"): lapse members unpaid for more than the configured days.
// Vercel sends "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is set.
import { runLapseJob } from '../dist/src/services/gym.service.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const lapsed = await runLapseJob();
    res.status(200).json({ ok: true, lapsed });
  } catch (e) {
    console.error('Lapse job failed:', e);
    res.status(500).json({ ok: false });
  }
}
