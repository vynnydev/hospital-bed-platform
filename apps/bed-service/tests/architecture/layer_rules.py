"""Finds imports that break the dependency rule: layers only point inwards."""

import ast
import sys
from pathlib import Path

ROOT_PACKAGE = "bed_service"
OUTER_LAYERS = {"infrastructure", "presentation"}


def imported_names(source: str, package: str) -> set[str]:
    """Absolute dotted names imported by `source`, which lives in `package`."""
    names: set[str] = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            base = node.module or ""
            if node.level:
                parents = package.split(".")
                parents = parents[: len(parents) - node.level + 1]
                base = ".".join([*parents, base] if base else parents)
            names.update(f"{base}.{alias.name}" for alias in node.names)
    return names


def is_allowed(name: str, layer: str) -> bool:
    parts = name.split(".")
    if parts[0] in sys.stdlib_module_names:
        return True
    if parts[:2] != [ROOT_PACKAGE, "modules"] or len(parts) < 4:
        return False
    if layer == "domain":
        return parts[3] == "domain"
    return parts[3] not in OUTER_LAYERS


def find_violations(source_root: Path) -> list[str]:
    violations = []
    modules = source_root / ROOT_PACKAGE / "modules"
    for file in sorted(modules.rglob("*.py")):
        parts = file.relative_to(modules).parts
        layer = parts[1].removesuffix(".py") if len(parts) > 1 else ""
        if layer not in {"domain", "application"}:
            continue
        package = ".".join(file.parent.relative_to(source_root).parts)
        violations += [
            f"{file.relative_to(source_root)} imports {name}"
            for name in sorted(imported_names(file.read_text(encoding="utf-8"), package))
            if not is_allowed(name, layer)
        ]
    return violations
