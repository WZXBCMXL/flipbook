from __future__ import annotations

import json
import re
from pathlib import Path

import fitz
import numpy as np
from docx import Document
from PIL import Image


ROOT = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT / "resource" / "用工的边界_精装版_插图版_修订版.pdf"
DOCX_PATH = ROOT / "resource" / "用工的边界_精装版_插图版_修订版.docx"
PAGES_DIR = ROOT / "pages"
THUMBS_DIR = ROOT / "thumbs"
MOBILE_DIR = ROOT / "pages-mobile"
MOBILE_THUMBS_DIR = ROOT / "thumbs-mobile"
DATA_DIR = ROOT / "data"
PAGE_DPI = 200
WEBP_QUALITY = 90
THUMB_WIDTH = 180
MOBILE_WIDTH = 1400
MOBILE_HEIGHT = 1980
MOBILE_MAX_SCALE = 1.2
MOBILE_SIDE_PADDING = 0.03
MOBILE_VERTICAL_PADDING = 0.05

BOOK_ID = "employment-boundary"
BOOK_TITLE = "用工的边界"
BOOK_SUBTITLE = "从招人到离职的二十九道合规断点"
BOOK_AUTHOR = "肖燕斌"
BOOK_PUBLISHER = "上海兰迪（天津）律师事务所"


def save_webp(image: Image.Image, path: Path, quality: int = WEBP_QUALITY) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=quality, method=6)


def get_page_offset(doc: fitz.Document) -> int:
    """Map printed page numbers shown in the TOC to PDF page numbers."""
    for index in range(min(20, doc.page_count)):
        text = doc[index].get_text("text")
        if "导论" in text and "企业的用工风险" in text:
            match = re.search(r"[\u2014-]\s*(\d+)\s*[\u2014-]", text)
            if match:
                return index + 1 - int(match.group(1))
    return 6


def build_toc(doc: fitz.Document) -> list[dict]:
    offset = get_page_offset(doc)
    source = Document(str(DOCX_PATH))
    paragraphs = source.paragraphs
    start = next(
        (
            index
            for index, paragraph in enumerate(paragraphs)
            if paragraph.text.replace("\u3000", "").strip() == "目录"
        ),
        None,
    )
    if start is None:
        raise RuntimeError("DOCX 中没有找到目录")

    items: list[dict] = []
    current_part: dict | None = None
    chapter_number = 0

    for paragraph in paragraphs[start + 1 :]:
        if paragraph.style.name.startswith("Heading"):
            break
        text = paragraph.text.strip()
        if not text:
            continue
        match = re.match(r"^(.*?)\t\s*(\d+)\s*$", text)
        if not match:
            continue

        entry_text = match.group(1).replace("\u3000", " ").strip()
        page = int(match.group(2)) + offset

        if entry_text.startswith("导论 "):
            items.append(
                {
                    "kind": "entry",
                    "label": "导论",
                    "title": entry_text[3:].strip(),
                    "page": page,
                }
            )
            current_part = None
            continue

        part_match = re.match(r"^(第[一二三四五六七八九十]+编)\s+(.*)$", entry_text)
        if part_match:
            current_part = {
                "kind": "part",
                "label": part_match.group(1),
                "title": part_match.group(2).strip(),
                "page": page,
                "children": [],
            }
            items.append(current_part)
            continue

        if entry_text in {"附 录", "附录"}:
            current_part = {
                "kind": "part",
                "label": "附录",
                "title": "六个案子，十六份文书",
                "page": page,
                "children": [],
            }
            items.append(current_part)
            continue

        appendix_match = re.match(r"^附录([一二三四五六七八九十]+)\s*(.*)$", entry_text)
        if appendix_match:
            child = {
                "kind": "appendix",
                "num": "附" + appendix_match.group(1),
                "title": appendix_match.group(2).strip(),
                "page": page,
            }
            if current_part:
                current_part["children"].append(child)
            else:
                items.append(child)
            continue

        subentry_match = re.match(r"^([一二三四五六七八九十]+)\s+(.*)$", entry_text)
        if subentry_match and current_part and current_part["label"] == "附录":
            current_part["children"].append(
                {
                    "kind": "appendix",
                    "num": subentry_match.group(1),
                    "title": subentry_match.group(2).strip(),
                    "page": page,
                }
            )
            continue

        chapter_number += 1
        child = {
            "kind": "chapter",
            "num": f"{chapter_number:02d}",
            "title": entry_text,
            "page": page,
        }
        if current_part:
            current_part["children"].append(child)
        else:
            items.append(child)

    return items


def flatten_toc(items: list[dict]) -> list[dict]:
    flattened: list[dict] = []
    for item in items:
        flattened.append(item)
        flattened.extend(item.get("children", []))
    return flattened


def render_pages() -> int:
    doc = fitz.open(PDF_PATH)
    total = doc.page_count
    PAGES_DIR.mkdir(parents=True, exist_ok=True)
    THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    for index in range(total):
        page = doc[index]
        out = PAGES_DIR / f"page-{index + 1:03d}.webp"
        thumb = THUMBS_DIR / f"page-{index + 1:03d}.webp"
        if not out.exists() or out.stat().st_mtime < PDF_PATH.stat().st_mtime:
            pix = page.get_pixmap(dpi=PAGE_DPI, colorspace=fitz.csRGB, alpha=False)
            image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            save_webp(image, out)
            print(f"page {index + 1}/{total}", flush=True)
        if not thumb.exists() or thumb.stat().st_mtime < out.stat().st_mtime:
            image = Image.open(out).convert("RGB")
            height = round(image.height * THUMB_WIDTH / image.width)
            save_webp(image.resize((THUMB_WIDTH, height), Image.LANCZOS), thumb, quality=80)
    return total


def content_bbox(image: Image.Image, side_padding_ratio: float, vertical_padding_ratio: float):
    array = np.asarray(image)
    mask = array.min(axis=2) < 246
    ys, xs = np.where(mask)
    if not len(xs):
        return (0, 0, image.width, image.height)
    pad_x = max(1, round(image.width * side_padding_ratio))
    pad_y = max(1, round(image.height * vertical_padding_ratio))
    return (
        max(0, int(xs.min()) - pad_x),
        max(0, int(ys.min()) - pad_y),
        min(image.width, int(xs.max()) + 1 + pad_x),
        min(image.height, int(ys.max()) + 1 + pad_y),
    )


def render_mobile_pages(page_count: int) -> None:
    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    MOBILE_THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    crops = []
    for index in range(1, page_count + 1):
        source = PAGES_DIR / f"page-{index:03d}.webp"
        out = MOBILE_DIR / f"page-{index:03d}.webp"
        thumb = MOBILE_THUMBS_DIR / f"page-{index:03d}.webp"
        image = Image.open(source).convert("RGB")
        if index == 1:
            x0, y0, x1, y1 = content_bbox(image, 0.0007, 0.0007)
        else:
            x0, y0, x1, y1 = content_bbox(image, MOBILE_SIDE_PADDING, MOBILE_VERTICAL_PADDING)
        cropped = image.crop((x0, y0, x1, y1))
        scale = min(MOBILE_WIDTH / cropped.width, MOBILE_HEIGHT / cropped.height, MOBILE_MAX_SCALE)
        new_size = (max(1, round(cropped.width * scale)), max(1, round(cropped.height * scale)))
        resized = cropped.resize(new_size, Image.LANCZOS)
        background = image.getpixel((min(x0 + 2, image.width - 1), min(y0 + 2, image.height - 1)))
        canvas = Image.new("RGB", (MOBILE_WIDTH, MOBILE_HEIGHT), background)
        offset_x = (MOBILE_WIDTH - new_size[0]) // 2
        offset_y = (MOBILE_HEIGHT - new_size[1]) // 2
        canvas.paste(resized, (offset_x, offset_y))
        save_webp(canvas, out)
        thumb_height = round(canvas.height * THUMB_WIDTH / canvas.width)
        save_webp(canvas.resize((THUMB_WIDTH, thumb_height), Image.LANCZOS), thumb, quality=80)
        crops.append(
            {
                "p": index,
                "srcW": image.width,
                "srcH": image.height,
                "x0": x0,
                "y0": y0,
                "x1": x1,
                "y1": y1,
                "scale": round(scale, 6),
                "ox": offset_x,
                "oy": offset_y,
                "outW": MOBILE_WIDTH,
                "outH": MOBILE_HEIGHT,
            }
        )
        print(f"mobile page {index}/{page_count}", flush=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "mobile-crops.json").write_text(
        json.dumps({"pageCount": page_count, "pages": crops}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def find_toc_page(doc: fitz.Document) -> int:
    for index in range(min(20, doc.page_count)):
        text = doc[index].get_text("text")
        if "目\n录" in text:
            return index
    raise RuntimeError("PDF 中没有找到目录页")


def write_page_links(doc: fitz.Document, toc: list[dict]) -> None:
    toc_index = find_toc_page(doc)
    page = doc[toc_index]
    page_width = page.rect.width
    page_height = page.rect.height
    lines = []
    for block in page.get_text("dict").get("blocks", []):
        if block.get("type") != 0:
            continue
        for line in block.get("lines", []):
            line_text = "".join(span.get("text", "") for span in line.get("spans", []))
            if line_text.strip():
                lines.append({"text": line_text, "rect": line["bbox"]})

    def normalize_link_text(value: str) -> str:
        return re.sub(r"[\s\u00a0\u3000]+", "", value or "")

    links = []
    for item in flatten_toc(toc):
        title = item.get("title", "").strip()
        if not title:
            continue
        matches = page.search_for(title)
        title_rect = matches[0] if matches else None
        line_rect = title_rect
        for line in lines:
            rect = line["rect"]
            line_matches = normalize_link_text(title) in normalize_link_text(line["text"])
            if title_rect:
                line_matches = line_matches and rect[1] - 1 <= title_rect.y0 and rect[3] + 1 >= title_rect.y1
            else:
                line_matches = line_matches and normalize_link_text(item.get("label", "")) in normalize_link_text(line["text"])
            if line_matches:
                line_rect = fitz.Rect(rect)
                break
        if line_rect is None:
            continue
        if title_rect is None:
            title_rect = line_rect
        links.append(
            {
                "page": toc_index + 1,
                "x": round(line_rect.x0 / page_width, 5),
                "y": round(line_rect.y0 / page_height, 5),
                "w": round((title_rect.x1 + 3 - line_rect.x0) / page_width, 5),
                "h": round((line_rect.y1 - line_rect.y0) / page_height, 5),
                "target": item["page"],
            }
        )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "page-links.json").write_text(
        json.dumps({"pageCount": doc.page_count, "links": links}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"page links: {len(links)}")


def extract_search_index(doc: fitz.Document, toc: list[dict]) -> None:
    pages = []
    part_pages = {item["page"] for item in toc if item.get("kind") == "part"}
    skip_pages = set(range(1, 7)) | part_pages
    for index in range(doc.page_count):
        page = doc[index]
        width = page.rect.width
        height = page.rect.height
        text = page.get_text("text")
        lines = []
        payload = page.get_text("dict")
        for block in payload.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                spans = line.get("spans", [])
                line_text = "".join(span.get("text", "") for span in spans)
                if not line_text.strip():
                    continue
                bbox = line.get("bbox")
                if not bbox:
                    continue
                x0, y0, x1, y1 = bbox
                lines.append(
                    {
                        "t": line_text,
                        "x": round(x0 / width, 5),
                        "y": round(y0 / height, 5),
                        "w": round((x1 - x0) / width, 5),
                        "h": round((y1 - y0) / height, 5),
                        "s": round(spans[0].get("size", 0), 2) if spans else 0,
                    }
                )
        pages.append({"p": index + 1, "text": text, "lines": lines, "skip": (index + 1) in skip_pages})

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out = DATA_DIR / "search-index.json"
    out.write_text(
        json.dumps(
            {"book": BOOK_ID, "pageCount": doc.page_count, "pages": pages},
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    print(f"search index: {out.stat().st_size / 1024 / 1024:.1f} MB", flush=True)


def write_toc(page_count: int, toc: list[dict]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "book": BOOK_ID,
        "title": BOOK_TITLE,
        "subtitle": BOOK_SUBTITLE,
        "author": BOOK_AUTHOR,
        "publisher": BOOK_PUBLISHER,
        "pageCount": page_count,
        "toc": toc,
    }
    (DATA_DIR / "toc.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    doc = fitz.open(PDF_PATH)
    toc = build_toc(doc)
    page_count = render_pages()
    render_mobile_pages(page_count)
    extract_search_index(doc, toc)
    write_toc(page_count, toc)
    write_page_links(doc, toc)
    print(f"done: {page_count} pages")


if __name__ == "__main__":
    main()
