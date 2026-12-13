"""Check internal page and fragment links in the built documentation."""

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import sys

ROOT = Path(__file__).resolve().parent.parent / "website" / "dist"
BASE = "https://exevra.github.io"
PREFIX = "/exevra/"


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])


def check():
    if not (ROOT / "index.html").is_file():
        raise RuntimeError("Build the documentation before checking its links.")
    pages = {}
    for path in ROOT.rglob("*.html"):
        relative = path.relative_to(ROOT).as_posix()
        url = PREFIX + (relative.removesuffix("index.html") if relative.endswith("index.html") else relative)
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        pages[url] = page

    errors = []
    for url, page in sorted(pages.items()):
        if url.endswith("/404.html"):
            continue
        for href in page.links:
            target = urlsplit(urljoin(BASE + url, href))
            if target.netloc != "exevra.github.io" or not target.path.startswith(PREFIX):
                continue
            path = unquote(target.path)
            destination = pages.get(path)
            if destination is None:
                asset = (ROOT / path.removeprefix(PREFIX)).resolve()
                if not asset.is_relative_to(ROOT.resolve()) or not asset.is_file():
                    errors.append(f"{url} -> {href}: page or asset not found")
            elif target.fragment and unquote(target.fragment) not in destination.ids:
                errors.append(f"{url} -> {href}: anchor not found")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"Checked internal links in {len(pages)} HTML pages.")
    return 0


if __name__ == "__main__":
    sys.exit(check())
