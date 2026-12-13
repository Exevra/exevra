import os

import pytest


def test_synchronous():
    assert 2 + 2 == 4


@pytest.mark.asyncio
@pytest.mark.skipif(
    os.environ.get("EXEVRA_DEMO_SKIP_ASYNC") == "1",
    reason="simulate an async test being skipped",
)
async def test_asynchronous():
    assert 2 + 2 == 4
