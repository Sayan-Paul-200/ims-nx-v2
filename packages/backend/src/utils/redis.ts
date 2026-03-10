// import Redis from 'ioredis';

// const redisHost = process.env.REDIS_HOST || 'localhost';
// const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
// const redisUsername = process.env.REDIS_USERNAME || undefined;
// const redisPassword = process.env.REDIS_PASSWORD || undefined;

// MOCKED Redis Client for Verification (Redis Removal)
export const redisClient = {
    on: (event: string, cb: (...args: any[]) => void) => {
        // console.log(`[MOCK] Redis.on(${event}) registered`);
    },
    get: async (key: string) => null,
    set: async (key: string, val: string, mode?: string, ttl?: number) => 'OK',
    del: async (key: string) => 0,
    scanStream: (options: any) => {
        return {
            on: (event: string, cb: (...args: any[]) => void) => {
                if (event === 'end') cb();
                return this;
            }
        };
    },
    pipeline: () => ({
        del: (key: string) => {},
        exec: async () => {}
    })
};

/*
// Original Redis Connection
export const redisClient = new Redis({
  host: redisHost,
  port: redisPort,
  username: redisUsername,
  password: redisPassword,
  maxRetriesPerRequest: null, // Required for BullMQ
  enableReadyCheck: false,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redisClient.on('connect', () => {
  console.log('🔌 Redis connected');
});

redisClient.on('error', (err) => {
  console.error('❌ Redis error:', err);
});
*/

// Helper to get Typed keys (Optional but good practice)
export const RedisKeys = {
  DASHBOARD: 'dashboard',
  MASTER_DATA: 'master_data',
  PROJECTS: 'projects',
  INVOICE_COUNTS: 'invoice_counts',
};

// Helper methods can be added here (getOrSet, etc.)
export const getOrSet = async <T>(
  key: string,
  cb: () => Promise<T>,
  ttlSeconds = 3600
): Promise<T> => {
    // DIRECT EXECUTION - REDIS REMOVED
//   const cached = await redisClient.get(key);
//   if (cached) {
//       try {
//           return JSON.parse(cached);
//       } catch (e) {
//           console.warn(`Failed to parse cache for key ${key}`, e);
//       }
//   }

  console.log(`[NO-REDIS] Fetching fresh data for ${key}`);
  const freshData = await cb();

//   if (freshData !== undefined && freshData !== null) {
//     await redisClient.set(key, JSON.stringify(freshData), 'EX', ttlSeconds);
//   }
  return freshData;
};

export const invalidateKeys = async (pattern: string) => {
  console.log(`[NO-REDIS] Skipping invalidation for ${pattern}`);
  return Promise.resolve();
};

export const deleteKey = async (key: string) => {
  console.log(`[NO-REDIS] Skipping delete for ${key}`);
  return Promise.resolve();
};
