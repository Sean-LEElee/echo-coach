"""Write the fixed demo lines to a JSON manifest for local audio generation."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.scenarios import MOCK_STEPS, SCENARIOS  # noqa: E402


def main() -> None:
    manifest: list[dict[str, str]] = []
    for scenario in SCENARIOS:
        manifest.append(
            {
                "file": f"/static/audio/mock/{scenario['id']}-0.mp3",
                "text": scenario["opening"]["reply_en"],
            }
        )
    for scenario_id, steps in MOCK_STEPS.items():
        for index, step in enumerate(steps, start=1):
            manifest.append(
                {
                    "file": f"/static/audio/mock/{scenario_id}-{index}.mp3",
                    "text": step["reply_en"],
                }
            )
    out = ROOT / ".tmp" / "mock-audio-manifest.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(manifest)} lines to {out}")


if __name__ == "__main__":
    main()
