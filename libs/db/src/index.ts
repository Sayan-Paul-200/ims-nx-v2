import { drizzle, NeonDatabase } from 'drizzle-orm/neon-serverless';
import { Pool, neonConfig } from '@neondatabase/serverless';
import { S3Client, S3ClientConfig } from '@aws-sdk/client-s3';
import ws from 'ws';

// Required for Neon to work in Node.js environment with WebSockets
neonConfig.webSocketConstructor = ws;

import * as schema from './schema/schema';
export * from './schema/schema';

// Native Client is now the Neon Pool
export type NativeDbClient = Pool;

// Drizzle Client is now NeonDatabase (serverless/websocket version)
export type DrizzleClient = NeonDatabase<typeof schema>;

export type CreateNativeDbClientInput = {
  connectionString: string;
};

// Database Client
export function createNativeDbClient(input: CreateNativeDbClientInput): NativeDbClient {
  return new Pool({ connectionString: input.connectionString });
}

// Drizzle Client
export function GetDrizzleClient(client: NativeDbClient): DrizzleClient {
  return drizzle(client, { schema });
}

export function CreateDrizzleClient(input: CreateNativeDbClientInput): DrizzleClient {
  const client = createNativeDbClient(input);
  return drizzle(client, { schema });
}

// S3 Client
export type CreateS3ClientInput = {
  region: string;
  endpoint: string;
  forcePathStyle?: boolean;
  credentials?: {
    accessKeyId: string;
    secretAccessKey: string;
  };
  requestChecksumCalculation?: S3ClientConfig['requestChecksumCalculation'];
  responseChecksumValidation?: S3ClientConfig['responseChecksumValidation'];
};

export function CreateS3Client(input: CreateS3ClientInput): S3Client {
  const config: S3ClientConfig = {
    region: input.region,
    endpoint: input.endpoint,
    forcePathStyle: input.forcePathStyle ?? true, // Default to true for MinIO
    credentials: input.credentials,
    requestChecksumCalculation: input.requestChecksumCalculation,
    responseChecksumValidation: input.responseChecksumValidation,
  };

  return new S3Client(config);
}

export { schema };
