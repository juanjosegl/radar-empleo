import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { PublicJobsFile } from '../contract.ts';
import type { PublicJob } from './normalize.ts';

export const PUBLIC_JOBS_KEY = 'data/jobs.json';
const s3 = new S3Client({});

export function buildPublicFile(jobs: PublicJob[], now: Date): PublicJobsFile {
  return { updatedAt: now.toISOString(), source: { name: 'Get on Board', url: 'https://www.getonbrd.com' }, jobs };
}

// Se sirve por CloudFront desde el bucket del panel. Cinco minutos de caché: el collector corre cada 2 horas.
export async function publishJobs(file: PublicJobsFile): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.SITE_BUCKET,
      Key: PUBLIC_JOBS_KEY,
      Body: JSON.stringify(file),
      ContentType: 'application/json; charset=utf-8',
      CacheControl: 'public, max-age=300',
    }),
  );
}
