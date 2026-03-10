import { CreateS3Client } from '../libs/db/src/index';
import { ListBucketsCommand, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import dotenv from 'dotenv';
import { join } from 'path';

// Load Env
dotenv.config({ path: join(__dirname, '../config/.env.development') });

async function verify() {
    console.log('🧪 Testing S3 Connection...');

    const storageProvider = process.env.STORAGE_PROVIDER || 'minio';
    const endpointStr = process.env.MINIO_ENDPOINT || 'localhost';
    const portStr = process.env.MINIO_PORT || '9000';
    let endpoint = '';

    // Default region
    let region = process.env.AWS_REGION || 'us-east-1';

    // FIX 1: Determine Path Style based on Provider
    // MinIO (local) usually needs forcePathStyle: true
    // B2 / AWS usually prefer forcePathStyle: false (Virtual Hosted Style)
    const isMinio = storageProvider === 'minio';
    const forcePathStyle = isMinio;

    if (isMinio) {
        const protocol = process.env.MINIO_USE_SSL === 'true' ? 'https' : 'http';
        endpoint = `${protocol}://${endpointStr}:${portStr}`;
    } else {
        // Force HTTPS for B2
        endpoint = `https://${endpointStr}`;

        // Auto-detect Region
        if (endpointStr.includes('backblazeb2.com')) {
            const match = endpointStr.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/);
            if (match) {
                region = match[1];
                console.log(`   ℹ️  Auto-detected Region: ${region}`);
            }
        }
    }

    console.log(`   Provider: ${storageProvider}`);
    console.log(`   Endpoint: ${endpoint}`);
    console.log(`   Region:   ${region}`);
    console.log(`   Style:    ${forcePathStyle ? 'Path-Style' : 'Virtual-Hosted-Style'}`);
    console.log(`   Bucket:   ${process.env.MINIO_BUCKET_NAME}`);

    const s3 = CreateS3Client({
        region,
        endpoint,
        forcePathStyle, // Pass the dynamic value
        credentials: {
            accessKeyId: process.env.MINIO_ACCESS_KEY || 'minioadmin',
            secretAccessKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
        },
        // Keep Checksums Disabled
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
    });

    try {
        // 1. List Buckets
        // We wrap this in a nested try/catch because if you are using
        // Application Keys restricted to a specific bucket, ListBuckets WILL fail (403).
        // This is expected and shouldn't fail the whole test.
        console.log('\nStep 1: Listing Buckets...');
        try {
            const { Buckets } = await s3.send(new ListBucketsCommand({}));
            console.log('   ✅ Connected!');
            console.log('   Buckets Found:', Buckets?.map(b => b.Name).join(', '));
        } catch (err: any) {
            console.warn('   ⚠️  ListBuckets failed. This is NORMAL if using App Keys restricted to one bucket.');
            console.warn(`   ⚠️  Error: ${err.name} - ${err.message}`);
            console.log('   ➡️  Proceeding to specific Bucket operations...');
        }

        const bucketName = process.env.MINIO_BUCKET_NAME || 'invoice-system-files';

        // 2. Upload Test
        console.log('\nStep 2: Uploading Test Object...');
        const testKey = `test-verify-${Date.now()}.txt`;
        await s3.send(new PutObjectCommand({
            Bucket: bucketName,
            Key: testKey,
            Body: 'Hello from AWS SDK Integration Test!',
            ContentType: 'text/plain'
        }));
        console.log(`   ✅ Upload Successful: ${testKey}`);

        // 3. Verify Existence
        console.log('\nStep 3: Verifying Object Exists...');
        await s3.send(new HeadObjectCommand({
            Bucket: bucketName,
            Key: testKey
        }));
        console.log('   ✅ Object Found');

        console.log('\n🎉 S3 Integration Verified Successfully!');
    } catch (err) {
        console.error('\n❌ S3 Test Failed:', err);
        process.exit(1);
    }
}

verify();
