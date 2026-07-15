import { describe, expect, it } from 'vitest';

import { contentTypeForPath } from '../../src/shared/repo/apt-content-type';

describe('contentTypeForPath', () => {
  it('maps known APT extensions', () => {
    expect(contentTypeForPath('stable/pool/pkg.deb')).toBe('application/vnd.debian.binary-package');
    expect(contentTypeForPath('stable/dists/stable/Contents-arm64.gz')).toBe('application/gzip');
    expect(contentTypeForPath('stable/dists/stable/Packages.bz2')).toBe('application/x-bzip2');
    expect(contentTypeForPath('stable/dists/stable/Release.gpg')).toBe('application/pgp-signature');
  });

  it('defaults to text/plain for extensionless metadata files', () => {
    expect(contentTypeForPath('stable/dists/stable/InRelease')).toBe('text/plain');
    expect(contentTypeForPath('stable/dists/stable/Release')).toBe('text/plain');
  });

  it('honours explicit override', () => {
    expect(contentTypeForPath('stable/custom', 'application/custom')).toBe('application/custom');
  });
});
