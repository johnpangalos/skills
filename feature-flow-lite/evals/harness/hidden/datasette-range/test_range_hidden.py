"""Hidden tests for Range requests on static files and database downloads."""

import random

import pytest

from datasette.app import Datasette
from datasette.utils.sqlite import sqlite3

CONTENT = b"0123456789"


@pytest.fixture
def make(tmp_path):
    async def inner(name="digits.txt", content=CONTENT):
        static = tmp_path / "static"
        static.mkdir(exist_ok=True)
        (static / name).write_bytes(content)
        path = str(tmp_path / "data.db")
        conn = sqlite3.connect(path)
        with conn:
            conn.execute("create table if not exists t (id integer primary key, body text)")
            conn.executemany("insert into t (body) values (?)", [("x" * 500,)] * 60)
        conn.close()
        ds = Datasette([], immutables=[path], static_mounts=[("custom-static", str(static))], cors=True)
        await ds.invoke_startup()
        return ds

    return inner


URLS = ("/custom-static/digits.txt", "/data.db", "/-/static/app.css")


async def get(ds, url, **headers):
    return await ds.client.get(url, headers={k.replace("_", "-"): v for k, v in headers.items()})


@pytest.mark.asyncio
@pytest.mark.parametrize("url", URLS)
async def test_plain_request_is_unchanged_but_advertises_ranges(make, url):
    ds = await make()
    r = await get(ds, url)
    assert r.status_code == 200
    assert r.headers["accept-ranges"] == "bytes"
    assert "content-range" not in r.headers
    assert r.headers["content-length"] == str(len(r.content))
    assert r.headers["etag"]


@pytest.mark.asyncio
@pytest.mark.parametrize("url", URLS)
async def test_single_ranges(make, url):
    ds = await make()
    whole = await get(ds, url)
    body, n = whole.content, len(whole.content)
    cases = {
        "bytes=0-3": (0, 3), "bytes=4-": (4, n - 1), "bytes=-3": (n - 3, n - 1), "bytes=0-0": (0, 0),
        f"bytes={n - 1}-": (n - 1, n - 1), f"bytes=2-{n + 500}": (2, n - 1), f"bytes=-{n + 5}": (0, n - 1),
        "bytes=0-": (0, n - 1), f"bytes=1-{10**30}": (1, n - 1),
    }
    for header, (start, end) in cases.items():
        r = await get(ds, url, range=header)
        assert r.status_code == 206, header
        assert r.content == body[start : end + 1], header
        assert r.headers["content-range"] == f"bytes {start}-{end}/{n}", header
        assert r.headers["content-length"] == str(end - start + 1), header
        for name in ("etag", "content-type", "content-disposition", "access-control-allow-origin"):
            assert r.headers.get(name) == whole.headers.get(name), (header, name)


@pytest.mark.asyncio
@pytest.mark.parametrize("url", URLS)
async def test_not_satisfiable(make, url):
    ds = await make()
    n = len((await get(ds, url)).content)
    for header in (f"bytes={n}-", f"bytes={n + 10}-{n + 20}", "bytes=-0"):
        r = await get(ds, url, range=header)
        assert r.status_code == 416, header
        assert r.headers["content-range"] == f"bytes */{n}", header
        assert "content-disposition" not in r.headers or url == "/data.db"
        assert int(r.headers.get("content-length", len(r.content))) == len(r.content)


@pytest.mark.asyncio
@pytest.mark.parametrize("url", URLS)
@pytest.mark.parametrize(
    "header", ("bytes=5-2", "bytes=0-1,4-5", "items=0-3", "bytes=abc", "bytes=-", "bytes", "bytes=", "bytes=1-x", "bytes=--3", "bytes=+1-3", "bytes=1_0-", "0-3")
)
async def test_ignored_ranges_get_the_whole_file(make, url, header):
    ds = await make()
    whole = await get(ds, url)
    r = await get(ds, url, range=header)
    assert r.status_code == 200
    assert r.content == whole.content
    assert "content-range" not in r.headers


@pytest.mark.asyncio
@pytest.mark.parametrize("url", URLS)
async def test_if_range(make, url):
    ds = await make()
    whole = await get(ds, url)
    etag = whole.headers["etag"]
    assert (await get(ds, url, range="bytes=0-3", if_range=etag)).status_code == 206
    for stale in ('"something-else"', "W/" + etag, "Wed, 21 Oct 2015 07:28:00 GMT"):
        r = await get(ds, url, range="bytes=0-3", if_range=stale)
        assert (r.status_code, r.content) == (200, whole.content), stale
    # a stale validator also means an unsatisfiable range is ignored
    r = await get(ds, url, range="bytes=99999999-", if_range='"stale"')
    assert r.status_code == 200


@pytest.mark.asyncio
@pytest.mark.parametrize("url", URLS)
async def test_if_none_match_wins(make, url):
    ds = await make()
    etag = (await get(ds, url)).headers["etag"]
    r = await get(ds, url, range="bytes=0-3", if_none_match=etag)
    assert (r.status_code, r.content) == (304, b"")


@pytest.mark.asyncio
async def test_empty_file(make):
    ds = await make("empty.txt", b"")
    assert (await get(ds, "/custom-static/empty.txt")).status_code == 200
    for header in ("bytes=0-", "bytes=0-0", "bytes=-5"):
        r = await get(ds, "/custom-static/empty.txt", range=header)
        assert r.status_code in (416, 200) if header == "bytes=-5" else r.status_code == 416, header
        assert r.headers.get("content-range", "bytes */0") == "bytes */0"


@pytest.mark.asyncio
async def test_ranges_across_chunks(make):
    content = random.Random(1).randbytes(20000)
    ds = await make("data.bin", content)
    rnd = random.Random(2)
    edges = [0, 1, 4095, 4096, 4097, 8191, 8192, 8193, 19999]
    for _ in range(150):
        start, end = sorted(rnd.choice(edges) if rnd.random() < 0.6 else rnd.randrange(20000) for _ in range(2))
        r = await get(ds, "/custom-static/data.bin", range=f"bytes={start}-{end}")
        assert r.status_code == 206
        assert r.content == content[start : end + 1]


@pytest.mark.asyncio
async def test_other_pages_ignore_range(make):
    ds = await make()
    whole = await get(ds, "/data/t.json")
    r = await get(ds, "/data/t.json", range="bytes=0-3")
    assert r.status_code == 200
    assert "content-range" not in r.headers and "accept-ranges" not in r.headers
    assert len(r.content) == len(whole.content)
    assert (await get(ds, "/custom-static/missing.txt", range="bytes=0-3")).status_code == 404
