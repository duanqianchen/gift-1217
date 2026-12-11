import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export class ObjectStoreError extends Error {
  constructor(status, contentRange) {
    super('The private object is unavailable.');
    this.name = 'ObjectStoreError';
    this.status = status;
    this.contentRange = contentRange;
  }
}

const localHosts = new Set(['127.0.0.1', '[::1]', 'localhost']);

export function readS3Config(env = process.env) {
  const bucket = env.DELIVERY_S3_BUCKET;
  if (!bucket || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('Set DELIVERY_S3_BUCKET to the private bucket name.');
  }

  let endpoint;
  if (env.DELIVERY_S3_ENDPOINT) {
    try {
      const url = new URL(env.DELIVERY_S3_ENDPOINT);
      const secure =
        url.protocol === 'https:' ||
        (url.protocol === 'http:' && localHosts.has(url.hostname));
      if (!secure || url.username || url.password || url.search || url.hash) {
        throw new Error('Invalid S3 endpoint');
      }
      endpoint = url.href;
    } catch {
      throw new Error('The S3 endpoint must use HTTPS or loopback HTTP.');
    }
  }

  const pathStyle = env.DELIVERY_S3_FORCE_PATH_STYLE;
  if (
    pathStyle !== undefined &&
    pathStyle !== 'true' &&
    pathStyle !== 'false'
  ) {
    throw new Error('DELIVERY_S3_FORCE_PATH_STYLE must be true or false.');
  }
  const accessKeyId = env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = env.AWS_SECRET_ACCESS_KEY;
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
    throw new Error('Set both AWS access key variables or use a server role.');
  }

  return {
    bucket,
    options: {
      endpoint,
      region: env.DELIVERY_S3_REGION || env.AWS_REGION || 'us-east-1',
      forcePathStyle: pathStyle ? pathStyle === 'true' : Boolean(endpoint),
      ignoreConfiguredEndpointUrls: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      maxAttempts: 2,
      credentials:
        accessKeyId && secretAccessKey
          ? {
              accessKeyId,
              secretAccessKey,
              sessionToken: env.AWS_SESSION_TOKEN,
            }
          : undefined,
    },
  };
}

function mapStoreError(error) {
  const status = error?.$metadata?.httpStatusCode;
  if (status === 403 || status === 404) return new ObjectStoreError(404);
  if (status === 416) {
    const range = error?.$response?.headers?.['content-range'];
    return new ObjectStoreError(
      416,
      typeof range === 'string' && /^bytes \*\/\d+$/.test(range)
        ? range
        : undefined,
    );
  }
  return new ObjectStoreError(502);
}

export function createS3ObjectStore(env = process.env) {
  const { bucket, options } = readS3Config(env);
  const client = new S3Client(options);

  return {
    async get({ key, range, head = false, signal }) {
      const address = { Bucket: bucket, Key: key };
      const command = head
        ? new HeadObjectCommand(address)
        : new GetObjectCommand({ ...address, Range: range });
      let object;
      try {
        object = await client.send(command, { abortSignal: signal });
      } catch (error) {
        throw mapStoreError(error);
      }

      const status = object.$metadata.httpStatusCode;
      const length = object.ContentLength;
      const contentRange = object.ContentRange;
      const contentType = object.ContentType;
      const body = object.Body;
      const partial = !head && range !== undefined;
      if (
        (partial
          ? status !== 206 ||
            typeof contentRange !== 'string' ||
            !/^bytes \d+-\d+\/\d+$/.test(contentRange)
          : status !== 200) ||
        !Number.isSafeInteger(length) ||
        length < 0 ||
        typeof contentType !== 'string' ||
        !/^video\/[a-z0-9.!#$&^_+-]+$/i.test(contentType) ||
        (!head && typeof body?.pipe !== 'function')
      ) {
        body?.destroy?.();
        throw new ObjectStoreError(502);
      }

      return {
        status,
        contentType,
        contentLength: length,
        contentRange: partial ? contentRange : undefined,
        acceptRanges: 'bytes',
        body,
      };
    },

    close() {
      client.destroy();
    },
  };
}
