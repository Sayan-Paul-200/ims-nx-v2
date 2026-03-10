import { Router, Request, Response } from 'express';
import busboy = require('busboy');
import { Upload } from '@aws-sdk/lib-storage';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v7 as uuidv7 } from 'uuid';
import { addContext } from '../../../utils/middlewares';
import { blockManagerWrite } from '../middleware';

const router = Router();

// Use env var or default (matches utils/minio.ts logic)
const BUCKET_NAME = process.env.MINIO_BUCKET_NAME || 'invoice-system-files';



// 1. POST /api/v1/storage/upload -> PROTECTED
// Streaming Upload using Busboy and @aws-sdk/lib-storage
router.post('/upload', addContext, blockManagerWrite, async (req: Request, res: Response) => {
  const { s3Client } = req.globalContext;
  if (!s3Client) {
    res.status(500).json({ error: 'Storage service unavailable' });
    return;
  }

  const bb = busboy({ headers: req.headers });
  let uploadPromise: Promise<any> | null = null;

  bb.on('file', (name, file, info) => {
    const { filename, mimeType } = info;
    const fileExtension = filename.split('.').pop();
    const objectName = `${uuidv7()}.${fileExtension}`;

    // Upload Stream directly to S3
    const upload = new Upload({
      client: s3Client,
      params: {
        Bucket: BUCKET_NAME,
        Key: objectName,
        Body: file, // Stream from busboy
        ContentType: mimeType,
      },
    });

    uploadPromise = upload.done().then(() => {
      return {
        url: `/api/v1/storage/file/${objectName}`,
        key: objectName,
        originalName: filename,
      };
    });
  });

  bb.on('close', async () => {
    if (uploadPromise) {
      try {
        const result = await uploadPromise;
        res.json(result);
      } catch (error) {
        console.error('Streaming Upload Error:', error);
        res.status(500).json({ error: 'Failed to upload file' });
      }
    } else {
      res.status(400).json({ error: 'No file found in request' });
    }
  });

  bb.on('error', (error) => {
    console.error('Busboy Error:', error);
    res.status(500).json({ error: 'Error processing upload' });
  });

  req.pipe(bb);
});

// 2. GET /api/v1/storage/file/:objectName -> PUBLIC
// No middleware here! This allows <img> tags to load the image.
router.get('/file/:objectName', async (req: Request, res: Response) => {
  const { objectName } = req.params;
  const { s3Client } = req.globalContext;

  if (!s3Client) {
    res.status(500).json({ error: 'Storage service unavailable' });
    return;
  }

  try {
    // Generate a presigned URL valid for 1 hour (3600 seconds)
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: objectName,
    });

    const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

    // Redirect the user to the presigned URL
    res.redirect(presignedUrl);

  } catch (error) {
    console.error('File Retrieval Error:', error);
    res.status(500).json({ error: 'Failed to generate file access URL' });
  }
});

export { router as storageRouter };
