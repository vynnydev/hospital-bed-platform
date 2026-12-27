#!/usr/bin/env python3
"""Fails when a Markdown link points to a file or a heading that does not exist."""

import re
import subprocess
import sys
from pathlib import Path

LINK = re.compile(r"\]\((?!https?:|mailto:)([^)\s]+)\)")
HEADING = re.compile(r"^#+ (.+)$", re.MULTILINE)
CODE_BLOCK = re.compile(r"^```.*?^```", re.MULTILINE | re.DOTALL)


def anchors(path: Path) -> set[str]:
    """The heading ids GitHub creates."""
    text = CODE_BLOCK.sub("", path.read_text())
    return {re.sub(r"[^\w\- ]", "", h.strip().lower()).replace(" ", "-") for h in HEADING.findall(text)}


def problems(path: Path) -> list[str]:
    found = []
    for link in LINK.findall(CODE_BLOCK.sub("", path.read_text())):
        target, _, anchor = link.partition("#")
        file = path.parent / target if target else path
        if not file.exists():
            found.append(f"{path}: arquivo não existe: {link}")
        elif anchor and file.suffix == ".md" and anchor not in anchors(file):
            found.append(f"{path}: título não existe: {link}")
    return found


def main() -> int:
    listed = subprocess.run(
        ["git", "ls-files", "-co", "--exclude-standard", "*.md"], capture_output=True, text=True, check=True
    )
    files = [Path(name) for name in listed.stdout.splitlines()]
    found = [problem for file in files for problem in problems(file)]
    print("\n".join(found) or f"{len(files)} documentos, nenhum link quebrado.")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
