#!/usr/bin/env python3
"""
Local HTTP proxy for apt that forwards requests to CloudFront with signed cookies.

The device agent renews cookies via renew-session.sh and stores them in COOKIE_FILE.
apt is configured to use http://127.0.0.1:8888 as its proxy (see README).
"""

from __future__ import annotations

import http.client
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LISTEN_HOST = os.environ.get('PROXY_LISTEN_HOST', '127.0.0.1')
LISTEN_PORT = int(os.environ.get('PROXY_LISTEN_PORT', '8888'))
UPSTREAM_HOST = os.environ.get('CLOUDFRONT_DOMAIN', '')
COOKIE_FILE = os.environ.get('COOKIE_FILE', '/etc/apt-repo-proxy/cookies.env')


def load_cookies() -> str:
    if not os.path.exists(COOKIE_FILE):
        return ''
    pairs: list[str] = []
    with open(COOKIE_FILE, encoding='utf-8') as handle:
        for line in handle:
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                pairs.append(line)
    return '; '.join(pairs)


class CloudFrontProxyHandler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_GET(self) -> None:  # noqa: N802
        self._proxy('GET')

    def do_HEAD(self) -> None:  # noqa: N802
        self._proxy('HEAD')

    def _proxy(self, method: str) -> None:
        if not UPSTREAM_HOST:
            self.send_error(500, 'CLOUDFRONT_DOMAIN is not configured')
            return

        cookies = load_cookies()
        if not cookies:
            self.send_error(503, 'No signed cookies available — run renew-session first')
            return

        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path or '/'
        if parsed.query:
            path = f'{path}?{parsed.query}'

        conn = http.client.HTTPSConnection(UPSTREAM_HOST, timeout=60)
        headers = {'Host': UPSTREAM_HOST, 'Cookie': cookies}
        for key, value in self.headers.items():
            lower = key.lower()
            if lower in ('host', 'connection', 'cookie'):
                continue
            headers[key] = value

        try:
            conn.request(method, path, headers=headers)
            upstream = conn.getresponse()
            self.send_response(upstream.status, upstream.reason)
            for key, value in upstream.getheaders():
                if key.lower() == 'transfer-encoding':
                    continue
                self.send_header(key, value)
            self.end_headers()
            if method != 'HEAD':
                while True:
                    chunk = upstream.read(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except OSError as exc:
            self.send_error(502, f'Upstream error: {exc}')
        finally:
            conn.close()

    def log_message(self, fmt: str, *args: object) -> None:
        sys.stderr.write(f'apt-repo-proxy: {fmt % args}\n')


def main() -> None:
    if not UPSTREAM_HOST:
        sys.stderr.write('CLOUDFRONT_DOMAIN environment variable is required\n')
        sys.exit(1)

    server = ThreadingHTTPServer((LISTEN_HOST, LISTEN_PORT), CloudFrontProxyHandler)
    sys.stderr.write(f'apt-repo-proxy listening on http://{LISTEN_HOST}:{LISTEN_PORT}\n')
    server.serve_forever()


if __name__ == '__main__':
    main()
