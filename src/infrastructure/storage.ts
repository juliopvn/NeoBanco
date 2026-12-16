import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getConfig, type Config } from "./config";

/** Almacenamiento de objetos tras una abstracción (NFR-012): RustFS en local, R2 desplegado; ambos hablan S3. */
export interface ObjectStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array>;
  remove(key: string): Promise<void>;
}

const TIMEOUT_MS = 5000; // 06-resilience

type S3Config = Pick<
  Config,
  | "S3_ENDPOINT"
  | "S3_REGION"
  | "S3_ACCESS_KEY_ID"
  | "S3_SECRET_ACCESS_KEY"
  | "S3_BUCKET"
  | "S3_FORCE_PATH_STYLE"
>;

export function createS3Storage(c: S3Config): ObjectStorage {
  const client = new S3Client({
    endpoint: c.S3_ENDPOINT,
    region: c.S3_REGION,
    forcePathStyle: c.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: c.S3_ACCESS_KEY_ID, secretAccessKey: c.S3_SECRET_ACCESS_KEY },
    maxAttempts: 2,
  });
  return {
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: c.S3_BUCKET, Key: key }), {
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
      });
    },
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: c.S3_BUCKET,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
        { abortSignal: AbortSignal.timeout(TIMEOUT_MS) },
      );
    },
    async get(key) {
      const r = await client.send(new GetObjectCommand({ Bucket: c.S3_BUCKET, Key: key }), {
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!r.Body) throw new Error(`objeto vacío: ${key}`);
      return r.Body.transformToByteArray();
    },
  };
}

/** Almacenamiento configurado por entorno; lanza ConfigError si faltan credenciales. */
export function getStorage(): ObjectStorage {
  return createS3Storage(getConfig());
}
