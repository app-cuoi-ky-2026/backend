const isProd = process.env.NODE_ENV === 'production';

const requireInProd = (key: string, fallback: string): string => {
  const value = process.env[key];
  if (value) return value;
  if (isProd) throw new Error(`Missing required env: ${key}`);
  return fallback;
};

export const appConfig = () => ({
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  appName: process.env.APP_NAME || 'NestJS Base Project',
  jwt: {
    secret: requireInProd('JWT_SECRET', 'dev-only-secret'),
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '365d',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || '',
    db: Number(process.env.REDIS_DB) || 0,
  },
  file: {
    apiKey: process.env.FILE_API_KEY || 'default-file-api-key',
    apiPrivateKey: process.env.FILE_API_PRIVATE_KEY || 'default-file-api-private-key',
  },
});
