import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createS3ObjectStore, readS3Config } from './object-store.mjs';

const key = 'placeholders/quality-avc.mp4';
const source = new URL(
  '../public/assets/demo/quality-avc.mp4',
  import.meta.url,
);
const digest = (data) => createHash('sha256').update(data).digest('hex');

const { bucket, options } = readS3Config();
if (
  !options.endpoint ||
  !['127.0.0.1', '[::1]', 'localhost'].includes(
    new URL(options.endpoint).hostname,
  )
) {
  throw new Error('Placeholder seeding requires a loopback S3 endpoint.');
}

const sourceBytes = await readFile(source);
const sha256 = digest(sourceBytes);
const store = createS3ObjectStore();

try {
  let object;
  try {
    object = await store.get({ key });
  } catch (error) {
    if (error.status !== 404) throw error;
    const client = new S3Client(options);
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: sourceBytes,
          ContentType: 'video/mp4',
          CacheControl: 'private, no-store',
          ContentLength: sourceBytes.length,
          IfNoneMatch: '*',
          Metadata: { sha256 },
        }),
      );
    } finally {
      client.destroy();
    }
    object = await store.get({ key });
  }

  const received = createHash('sha256');
  for await (const chunk of object.body) received.update(chunk);
  if (
    object.contentLength !== sourceBytes.length ||
    received.digest('hex') !== sha256
  ) {
    throw new Error('The existing object differs. It was preserved.');
  }
  console.log(
    JSON.stringify({ bucket, key, bytes: sourceBytes.length, sha256 }),
  );
} finally {
  store.close();
}
