import dotenv from 'dotenv';
dotenv.config();

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://rescatefresco:rescatefresco@localhost:5432/rescatefresco_test?schema=public';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-min-32-characters-long!!';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-min-32-characters-long!';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
process.env.PORT = '0';