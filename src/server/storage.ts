import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

/** Magazyn plików: lokalny katalog albo S3-kompatybilny (MinIO, GCS interop, R2) wg STORAGE_DRIVER. */
export interface Storage {
  put(key: string, body: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

class LocalStorage implements Storage {
  constructor(private root: string) {}
  private file(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Niepoprawny klucz pliku.");
    return p;
  }
  async put(key: string, body: Buffer) {
    const p = this.file(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  }
  get(key: string) {
    return readFile(this.file(key));
  }
  async remove(key: string) {
    await rm(this.file(key), { force: true });
  }
}

class S3Storage implements Storage {
  private client: Promise<import("@aws-sdk/client-s3").S3Client>;
  constructor(private bucket: string) {
    this.client = import("@aws-sdk/client-s3").then(
      ({ S3Client }) =>
        new S3Client({
          endpoint: process.env.S3_ENDPOINT || undefined,
          region: process.env.S3_REGION || "auto",
          forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
          credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
        }),
    );
  }
  async put(key: string, body: Buffer, mime: string) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.client).send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: mime }));
  }
  async get(key: string) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const r = await (await this.client).send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }
  async remove(key: string) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.client).send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

let instance: Storage | undefined;
export function storage(): Storage {
  if (!instance) {
    instance =
      process.env.STORAGE_DRIVER === "s3"
        ? new S3Storage(process.env.S3_BUCKET ?? "master-file")
        : new LocalStorage(process.env.STORAGE_LOCAL_DIR ?? ".data/files");
  }
  return instance;
}

export const MAX_UPLOAD = 15 * 1024 * 1024;
export const ALLOWED_MIME = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf|model\/stl|application\/(sla|vnd\.ms-pki\.stl|octet-stream)|text\/plain)$/;

export function newKey(entityType: string, entityId: string, filename: string) {
  const safe = filename.replace(/[^\w.\-]+/g, "_").slice(-80);
  return `${entityType}/${entityId}/${randomUUID()}-${safe}`;
}
