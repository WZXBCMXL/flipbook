from __future__ import annotations

import json
from pathlib import Path

import fitz
import numpy as np
from PIL import Image, ImageFilter


ROOT = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT / "resource" / "用工的边界(企业劳动人事管理案例汇编).pdf"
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
UNCROPPED_MOBILE_PAGES = {141}

TOC = [
    {"kind": "entry", "label": "导论", "title": "企业的用工风险，几乎都不在法律里", "page": 5},
    {
        "kind": "part",
        "label": "第一编",
        "title": "招人",
        "page": 8,
        "children": [
            {"kind": "chapter", "num": "01", "title": "灵活用工：不打卡不签合同，为什么还是劳动关系", "page": 9},
            {"kind": "chapter", "num": "02", "title": "劳动关系认定：法院看的三个要件和五类证据", "page": 14},
            {"kind": "chapter", "num": "03", "title": "入职一个月：《入职须知》能不能顶劳动合同", "page": 18},
            {"kind": "chapter", "num": "04", "title": "招聘禁区：把“不生育”写进录用条件，约定无效", "page": 23},
        ],
    },
    {
        "kind": "part",
        "label": "第二编",
        "title": "管人",
        "page": 28,
        "children": [
            {"kind": "chapter", "num": "05", "title": "工资怎么发：转账备注两个字，赔了十几万", "page": 29},
            {"kind": "chapter", "num": "06", "title": "员工拒领工资：不能成为不付的理由", "page": 33},
            {"kind": "chapter", "num": "07", "title": "加班费：战场不在有没有加班，在谁掌握证据", "page": 37},
            {"kind": "chapter", "num": "08", "title": "年休假：春节多放三天，能不能抵年假", "page": 41},
            {"kind": "chapter", "num": "09", "title": "规章制度：两道门槛，缺一道就不可靠", "page": 45},
        ],
    },
    {
        "kind": "part",
        "label": "第三编",
        "title": "特殊人",
        "page": 50,
        "children": [
            {"kind": "chapter", "num": "10", "title": "三期女职工：辞退时不知道她怀孕，算不算违法", "page": 51},
            {"kind": "chapter", "num": "11", "title": "继续履行还是赔偿金：她为什么不要一万五要二十万", "page": 56},
            {"kind": "chapter", "num": "12", "title": "老员工：工龄二十九年，赔偿金不是 2×29", "page": 60},
            {"kind": "chapter", "num": "13", "title": "待岗：劳动关系存续，工资请求权不一定成立", "page": 65},
            {"kind": "chapter", "num": "14", "title": "工伤认定：下班路上同等责任，照样是工伤", "page": 69},
            {"kind": "chapter", "num": "15", "title": "工伤待遇：双赔的边界与两套鉴定标准", "page": 73},
        ],
    },
    {
        "kind": "part",
        "label": "第四编",
        "title": "走人",
        "page": 78,
        "children": [
            {"kind": "chapter", "num": "16", "title": "解除的三道关：理由、依据、程序", "page": 79},
            {"kind": "chapter", "num": "17", "title": "送达：登报开除为什么不算数", "page": 84},
            {"kind": "chapter", "num": "18", "title": "解除的经济账：N、N+1、2N 怎么算", "page": 88},
            {"kind": "chapter", "num": "19", "title": "派遣与外包：出了事，谁担责", "page": 93},
        ],
    },
    {
        "kind": "part",
        "label": "第五编",
        "title": "应对",
        "page": 98,
        "children": [
            {"kind": "chapter", "num": "20", "title": "一裁终局：拿到裁决先看第一行字", "page": 99},
            {"kind": "chapter", "num": "21", "title": "工伤之后 48 小时：报案、垫付、商业险", "page": 104},
            {"kind": "chapter", "num": "22", "title": "已垫付费用的抵扣：不是赖账，是避免重复支付", "page": 109},
            {"kind": "chapter", "num": "23", "title": "和解：八道程序与一份三方协议", "page": 113},
            {"kind": "chapter", "num": "24", "title": "类案连锁：一个人的案子结了，另外两个人还在", "page": 117},
        ],
    },
    {
        "kind": "part",
        "label": "附录",
        "title": "五份工具",
        "page": 122,
        "children": [
            {"kind": "appendix", "num": "附一", "title": "用工全流程合规自查表", "page": 122},
            {"kind": "appendix", "num": "附二", "title": "关键文书要件清单", "page": 127},
            {"kind": "appendix", "num": "附三", "title": "常用计算公式", "page": 131},
            {"kind": "appendix", "num": "附四", "title": "案件索引", "page": 134},
            {"kind": "appendix", "num": "附五", "title": "主要法律依据索引", "page": 135},
        ],
    },
]


def save_webp(image: Image.Image, path: Path, quality: int = WEBP_QUALITY) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=quality, method=6)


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

    back_cover_src = PAGES_DIR / "page-141.jpg"
    back_cover_out = PAGES_DIR / "page-141.webp"
    if back_cover_src.exists() and (not back_cover_out.exists() or back_cover_out.stat().st_mtime < back_cover_src.stat().st_mtime):
        image = Image.open(back_cover_src).convert("RGB")
        target = (1653, 2339)
        image = image.resize(target, Image.LANCZOS)
        image = image.filter(ImageFilter.UnsharpMask(radius=1.1, percent=110, threshold=2))
        save_webp(image, back_cover_out)
        thumb = THUMBS_DIR / "page-141.webp"
        thumb_image = image.resize((THUMB_WIDTH, round(image.height * THUMB_WIDTH / image.width)), Image.LANCZOS)
        save_webp(thumb_image, thumb, quality=80)
        print("back cover", flush=True)

    return total + 1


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
        elif index in UNCROPPED_MOBILE_PAGES:
            x0, y0, x1, y1 = 0, 0, image.width, image.height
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


def write_page_links() -> None:
    doc = fitz.open(PDF_PATH)
    links = []
    for index in range(doc.page_count):
        page = doc[index]
        width = page.rect.width
        height = page.rect.height
        for link in page.get_links():
            if link.get("kind") != 4 or link.get("page") is None:
                continue
            rect = link["from"]
            links.append(
                {
                    "page": index + 1,
                    "x": round(rect.x0 / width, 5),
                    "y": round(rect.y0 / height, 5),
                    "w": round((rect.x1 - rect.x0) / width, 5),
                    "h": round((rect.y1 - rect.y0) / height, 5),
                    "target": int(link["page"]) + 1,
                }
            )
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "page-links.json").write_text(
        json.dumps({"pageCount": doc.page_count + 1, "links": links}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"page links: {len(links)}")


def extract_search_index(page_count: int) -> None:
    doc = fitz.open(PDF_PATH)
    pages = []
    skip_pages = {1, 2, 3, 4, 8, 28, 50, 78, 98}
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

    pages.append(
        {
            "p": page_count,
            "text": "扫码领取 全书 PDF 加 60 项用工合规自查表 关注公众号「天津肖燕斌律师」回复关键词「用工」上海兰迪（天津）律师事务所 肖燕斌律师",
            "lines": [
                {"t": "扫码领取", "x": 0.38, "y": 0.36, "w": 0.24, "h": 0.05, "s": 28},
                {"t": "全书 PDF 加 60 项用工合规自查表", "x": 0.26, "y": 0.42, "w": 0.48, "h": 0.03, "s": 14},
                {"t": "上海兰迪（天津）律师事务所 肖燕斌律师", "x": 0.26, "y": 0.86, "w": 0.48, "h": 0.02, "s": 11},
            ],
        }
    )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out = DATA_DIR / "search-index.json"
    out.write_text(
        json.dumps({"book": "employment-boundary", "pageCount": page_count, "pages": pages}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"search index: {out.stat().st_size / 1024 / 1024:.1f} MB", flush=True)


def write_toc(page_count: int) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "book": "employment-boundary",
        "title": "用工的边界",
        "subtitle": "企业用工合规实战案例集",
        "author": "肖燕斌",
        "publisher": "上海兰迪（天津）律师事务所",
        "pageCount": page_count,
        "toc": TOC,
    }
    (DATA_DIR / "toc.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    page_count = render_pages()
    render_mobile_pages(page_count)
    extract_search_index(page_count)
    write_toc(page_count)
    write_page_links()
    print(f"done: {page_count} pages")


if __name__ == "__main__":
    main()
