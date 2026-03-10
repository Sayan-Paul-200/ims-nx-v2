import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { importJWK } from 'jose';
import { readFileSync } from 'fs';
import { resolve } from 'path'; // Removed 'dirname'

// Import Routers
import { IAMv1Router } from './iam/v1';
import { APIv1Router } from './api/v1';

// Import from db shared library
import { CreateDrizzleClient, CreateS3Client } from '@invoice-management-system/db';
import type { CreateNativeDbClientInput } from '@invoice-management-system/db';

// Load env vars if not already present (failsafe for Nx execution)
import dotenv from 'dotenv';

if (!process.env.DATABASE_URL) {
  dotenv.config({
  path: resolve(process.cwd(), 'config/.env.development'),
  });
}

import { JWKS } from './utils/types';
import { addGlobalContext, errorHandler } from './utils/middlewares';
import { publicJwkValidator, privateJwkValidator } from './utils/validators';
import { ensureBucketExists } from './utils/minio';

// Type augmentation for Express
// declare module 'express-serve-static-core' {
//   interface Request {
//     globalContext: GlobalContext;
//     context: RequestContext;
//     jwks: JWKS;
//   }
// }

// NOTE: We use process.cwd() to avoid ESM/CommonJS conflicts with __dirname
// process.cwd() in Nx points to the workspace root.

const host = process.env.HOST ?? '0.0.0.0';
const port = process.env.PORT ? Number(process.env.PORT) : 3000;

// Validate environment variables
const requiredEnv = [
  'DATABASE_URL',
  'IAM_JWK_PUBLIC_KEY_PATH',
  'IAM_JWK_PRIVATE_KEY_PATH',
  'MINIO_ENDPOINT',
  'MINIO_PORT',
  'MINIO_ACCESS_KEY',
  'MINIO_SECRET_KEY',
  'MINIO_BUCKET_NAME',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_FROM',
];

requiredEnv.forEach((envVar) => {
  if (!(envVar in process.env)) {
    throw new Error(`${envVar} is not defined`);
  }
});

const dbConfig: CreateNativeDbClientInput = {
  connectionString: process.env.DATABASE_URL!,
};

async function main() {
  console.log('🚀 Starting Server...');

  // 1. Parse JWKs using process.cwd() (Workspace Root)
  const publicJwkPath = process.env.IAM_JWK_PUBLIC_KEY_PATH ?? '';
  const privateJwkPath = process.env.IAM_JWK_PRIVATE_KEY_PATH ?? '';

  // Use resolve to handle both absolute paths (for Render secrets) and relative paths (local dev)
  const publicJwk = publicJwkValidator.parse(
    JSON.parse(readFileSync(resolve(process.cwd(), publicJwkPath), 'utf8')),
  );
  const privateJwk = privateJwkValidator.parse(
    JSON.parse(readFileSync(resolve(process.cwd(), privateJwkPath), 'utf8')),
  );

  const jwks: JWKS = {
    publicKey: await importJWK(publicJwk, 'RS256'),
    privateKey: await importJWK(privateJwk, 'RS256'),
  };

  // 2. Initialize Database Client
  // Note: automatic migrations on startup are removed for Neon serverless environment
  // You should run migrations via CI/CD or manually using `npm run db:migrate`
  const dbClient = CreateDrizzleClient(dbConfig);

  // 3. Initialize Bucket (Only if using MinIO)
  const storageProvider = process.env.STORAGE_PROVIDER || 'minio';
  console.log(`🪣 Storage Provider: ${storageProvider}`);

  if (storageProvider === 'minio') {
    await ensureBucketExists();
  } else {
    console.log('   Skipping bucket check for cloud provider.');
  }

  // Construct Endpoint
  let endpoint = '';
  // Default to forcePathStyle=true for MinIO/S3-compat, can be false for AWS if needed
  // For Backblaze B2 S3 API, forcePathStyle=true is often safer or required depending on the client.
  const forcePathStyle = true;

  if (storageProvider === 'minio') {
    const protocol = process.env.MINIO_USE_SSL === 'true' ? 'https' : 'http';
    endpoint = `${protocol}://${process.env.MINIO_ENDPOINT}:${process.env.MINIO_PORT}`;
  } else {
    // For B2/S3, use HTTPS and the endpoint directly
    endpoint = `https://${process.env.MINIO_ENDPOINT}`;
  }

  // Determine Region
  let region = process.env.AWS_REGION || 'us-east-1';
  if (storageProvider !== 'minio' && process.env.MINIO_ENDPOINT?.includes('backblazeb2.com')) {
    // Extract region from B2 endpoint (e.g. s3.us-east-005.backblazeb2.com -> us-east-005)
    const match = process.env.MINIO_ENDPOINT.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/);
    if (match) {
      region = match[1];
      console.log(`   Detected B2 Region: ${region}`);
    }
  }

  const s3Client = CreateS3Client({
    region,
    endpoint,
    forcePathStyle,
    credentials: {
      accessKeyId: process.env.MINIO_ACCESS_KEY || 'minioadmin',
      secretAccessKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
    },
    // FIX: Disable AWS SDK v3 default checksums (CRC32) which break B2 compatibility
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  // 4. Start express server
  express()
    .use(cors({
      origin: true,
      credentials: true, // Allow cookies to be sent
    }))
    .use(express.json({ limit: '50gb' }))
    .use(cookieParser())

    // Setup global context middleware
    .use(addGlobalContext({ dbClient, s3Client, jwks }))

    // Add delay middleware (Dev only)
    // .use(addDelay(1000))

    // Setup API Routes
    .use('/iam/v1', IAMv1Router)
    .use('/api/v1', APIv1Router)

    .get('/', (_req, res) => {
      res.send({ message: 'Invoice Management System API' });
    })

    // Add error handling middleware
    .use(errorHandler)

    // Start the server
    // .on('error', console.error)
    .listen(port, host, () => {
      console.log(`✅ Listening at http://${host}:${port}`);
    });
}

main().catch(console.error);
