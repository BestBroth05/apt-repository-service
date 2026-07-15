/**
 * Maps APT repository file extensions to Content-Type values for presigned PUT
 * uploads. The firmware team signs metadata offline; correct types help S3 and
 * CloudFront serve objects with sensible defaults.
 */
const EXTENSION_CONTENT_TYPES: Record<string, string> = {
  '.deb': 'application/vnd.debian.binary-package',
  '.gz': 'application/gzip',
  '.bz2': 'application/x-bzip2',
  '.gpg': 'application/pgp-signature',
};

const DEFAULT_CONTENT_TYPE = 'text/plain';

export function contentTypeForPath(path: string, override?: string): string {
  if (override) return override;

  const lower = path.toLowerCase();
  for (const [ext, contentType] of Object.entries(EXTENSION_CONTENT_TYPES)) {
    if (lower.endsWith(ext)) return contentType;
  }

  return DEFAULT_CONTENT_TYPE;
}
