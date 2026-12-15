import json

import numpy as np

from earthhues.parity import write_fixture


def test_fixture_has_finite_samples_with_and_without_aerosol(tmp_path):
    path = tmp_path / "parity.json"
    write_fixture(path, count=40)
    samples = json.loads(path.read_text())["samples"]
    assert len(samples) == 40
    assert any(s["aod"] == 0 for s in samples) and any(s["aod"] > 0 for s in samples)
    values = [v for s in samples for v in s["expected"]["atmosphere"] + s["expected"]["space"]]
    assert np.isfinite(values).all()
