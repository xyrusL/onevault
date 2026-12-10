import { infraProbeService } from '../services/infra-probe.service';
import type { Env } from '../types/env.types';

/** Cron entry (every minute): probe all subsystems; prune old telemetry once an hour. */
export async function handleScheduled(
  event: ScheduledController,
  env: Env
): Promise<void> {
  await infraProbeService.runAll(env);
  if (new Date(event.scheduledTime).getUTCMinutes() === 0) {
    await infraProbeService.prune(env);
  }
}
