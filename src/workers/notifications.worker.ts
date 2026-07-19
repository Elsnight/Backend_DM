import { Queue, Worker } from 'bullmq';
import { redis } from '../config/redis';
import { logger } from '../config/logger';

const QUEUE_NAME = 'notifications';

let notificationsQueue: Queue;

export function getQueue(): Queue {
  if (!notificationsQueue) {
    notificationsQueue = new Queue(QUEUE_NAME, {
      connection: redis,
    });
  }
  return notificationsQueue;
}

export function createWorker(): Worker {
  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      logger.info({ jobId: job.id, data: job.data }, 'Processing notification job');

      const { userId, reservationId, pickupCode } = job.data;

      // Simulate sending an email notification with the pickup code
      logger.info(
        {
          userId,
          reservationId,
          pickupCode,
          to: `user-${userId}@example.com`,
        },
        `[FAKE MAILER] Pickup code notification sent: ${pickupCode}`,
      );

      return { sent: true, pickupCode };
    },
    {
      connection: redis,
      concurrency: 5,
    },
  );

  worker.on('completed', (job) => {
    logger.info({ jobId: job.id }, 'Notification job completed');
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Notification job failed');
  });

  return worker;
}

if (require.main === module) {
  const worker = createWorker();
  logger.info('Notifications worker started');
  process.on('SIGTERM', async () => {
    await worker.close();
    process.exit(0);
  });
}