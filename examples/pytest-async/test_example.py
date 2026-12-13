import pytest


def test_synchronous():
    assert 2 + 2 == 4


@pytest.mark.asyncio
async def test_asynchronous():
    assert 2 + 2 == 4
