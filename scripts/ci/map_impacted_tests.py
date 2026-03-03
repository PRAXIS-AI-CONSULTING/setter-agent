#!/usr/bin/env python3

import argparse
import json
import subprocess


def run_git_diff(base_ref: str, target_ref: str) -> list[str]:
    result = subprocess.run(
        ["git", "diff", "--name-only", base_ref, target_ref],
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        return []
    return [line.strip() for line in result.stdout.splitlines() if line.strip()]


def map_file_to_tests(file_path: str) -> set[str]:
    mappings = {
        ("src/scoring/", "tests/scoring.test.js"),
        ("src/workflows/qualification-engine.js", "tests/qualification-engine.test.js"),
        ("src/workflows/conversation-state.js", "tests/qualification-engine.test.js"),
        ("src/integrations/messaging/whatsapp.js", "tests/whatsapp.test.js"),
        ("src/integrations/messaging/twilio.js", "tests/whatsapp.test.js"),
        ("src/index.js", "tests/qualification-engine.test.js"),
        ("src/index.js", "tests/scoring.test.js"),
        ("src/index.js", "tests/whatsapp.test.js"),
        ("src/prompts/", "tests/qualification-engine.test.js"),
    }

    output = set()
    for source, test in mappings:
        if file_path == source:
            output.add(test)
            continue
        if source.endswith("/") and file_path.startswith(source):
            output.add(test)
        elif not source.endswith("/") and file_path.startswith(source):
            output.add(test)
    return output


def build_all_tests() -> set[str]:
    return {
        "tests/qualification-engine.test.js",
        "tests/scoring.test.js",
        "tests/whatsapp.test.js",
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-ref", default="origin/main")
    parser.add_argument("--target-ref", default="HEAD")
    parser.add_argument("--format", choices=["text", "json"], default="text")
    args = parser.parse_args()

    changed_files = run_git_diff(args.base_ref, args.target_ref)
    affected = set()
    for changed_file in changed_files:
        affected |= map_file_to_tests(changed_file)

    if not affected:
        affected = build_all_tests()

    if args.format == "json":
        print(json.dumps(sorted(affected), indent=2))
    else:
        for path in sorted(affected):
            print(path)


if __name__ == "__main__":
    main()
