"""Keep repository-relative links in project documentation usable."""

import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
INLINE_LINK = re.compile(r"\]\((<[^>]+>|[^\s)]+)\)")


def test_project_documentation_relative_links() -> None:
    """Check file targets in inline Markdown links without network access."""
    documents = sorted([*ROOT.glob("*.md"), *(ROOT / "docs").rglob("*.md")])
    broken_links = []
    for document in documents:
        for line_number, line in enumerate(document.read_text(encoding="utf-8").splitlines(), 1):
            for match in INLINE_LINK.finditer(line):
                target = urlsplit(match[1].strip("<>"))
                if target.scheme or target.netloc or not target.path:
                    continue
                if not (document.parent / unquote(target.path)).exists():
                    broken_links.append(f"{document.relative_to(ROOT)}:{line_number}: {match[1]}")

    assert not broken_links, "Broken documentation links:\n" + "\n".join(broken_links)
