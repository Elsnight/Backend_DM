import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import yaml from 'js-yaml';
import fs from 'fs';
import path from 'path';
import { config } from './config';
import { logger } from './config/logger';
import { connectRedis } from './config/redis';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth/auth.routes';
import offerRoutes from './routes/offers/offers.routes';
import reservationRoutes from './routes/reservations/reservations.routes';
import paymentRoutes from './routes/payments/payments.routes';
import userRoutes from './routes/users/users.routes';
import adminRoutes from './routes/admin/admin.routes';

const app = express();

app.use(cors());
app.use(express.json());

const openapiPath = path.join(__dirname, '..', 'openapi.yaml');
if (fs.existsSync(openapiPath)) {
  const file = fs.readFileSync(openapiPath, 'utf-8');
  const swaggerDocument = yaml.load(file) as Record<string, unknown>;
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument as any));
  logger.info('Swagger docs available at /docs');
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);

app.use(errorHandler);

async function start() {
  await connectRedis();

  app.listen(config.port, () => {
    logger.info(`Server running on port ${config.port}`);
  });
}

if (require.main === module) {
  start();
}

export { app, start };