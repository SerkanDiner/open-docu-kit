#!/usr/bin/env python3
"""Check skill layout and local routed paths; standard library only."""
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parents[1]
manifest = root / 'SKILL.md'
text = manifest.read_text(encoding='utf-8')
assert text.startswith('---\n') and '\n---\n' in text[4:], 'Missing frontmatter'
front = text.split('---', 2)[1]
name = re.search(r'^name: ([a-z0-9-]+)$', front, re.M)
assert name and name.group(1) == root.name, 'Skill name/folder mismatch'
description = re.search(r'^description: (.+)$', front, re.M)
assert description and len(description.group(1)) <= 1024, 'Invalid description'
assert len(list(root.rglob('SKILL.md'))) == 1, 'Multiple skill manifests'
assert len(text.splitlines()) < 500, 'Main manifest too large'
for path in re.findall(r'`((?:references|assets)/[^`*]+\.(?:md|json))`', text):
    assert (root / path).is_file(), f'Missing routed file: {path}'
index = (root / 'references/style-index.md').read_text(encoding='utf-8')
linked = set(re.findall(r'\]\((styles/[^)]+\.md)\)', index))
actual = {str(x.relative_to(root / 'references')) for x in (root / 'references/styles').glob('*.md')}
assert linked == actual, f'Style index mismatch: {linked ^ actual}'
for relative in actual:
    content = (root / 'references' / relative).read_text(encoding='utf-8')
    for section in ['Geometry and asset construction', 'Materials and palette', 'Lighting, camera and composition', 'Motion and sound direction', 'Avoid', 'Acceptance and preview']:
        assert f'## {section}' in content, f'Missing {section}: {relative}'
json.loads((root / 'assets/visual-history.example.json').read_text(encoding='utf-8'))
print(f'PASS: one manifest, {len(actual)} indexed styles, {len(list((root / "references").rglob("*.md")))} reference Markdown files, valid optional history JSON.')
