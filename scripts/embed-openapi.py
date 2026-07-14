#!/usr/bin/env python3
"""Embed docs/openapi/openapi.yaml into src/handlers/swagger/openapi-source.ts."""

from pathlib import Path

root = Path(__file__).resolve().parents[1]
yaml_path = root / 'docs' / 'openapi' / 'openapi.yaml'
out_path = root / 'src' / 'handlers' / 'swagger' / 'openapi-source.ts'

yaml_text = yaml_path.read_text(encoding='utf-8')
out_path.write_text(
    '/** Auto-generated from docs/openapi/openapi.yaml — do not edit by hand. */\n'
    f'export const OPENAPI_YAML = {yaml_text!r} as string;\n',
    encoding='utf-8',
)
print(f'Embedded {yaml_path.relative_to(root)} → {out_path.relative_to(root)}')
