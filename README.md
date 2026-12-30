# 用工的边界 · 在线翻书

《用工的边界——从招人到离职的二十九道合规断点》的静态在线翻书页面，部署在 GitHub Pages。

## 已实现

- 200 DPI 高清页图（WebP），支持 PC 与手机清晰阅读
- 单页 / 双页阅读切换，PC 默认双页，手机默认单页
- 底部进度条拖动翻页、页码输入跳转、首末页
- 100%–300% 缩放、拖动平移、双指捏合、双击缩放；手机端使用固定阅读框放大层，书本外框不移动
- 全书中文关键词搜索：结果列表、上下文摘要、点击跳页并高亮
- 目录、缩略图、自动翻页、翻页音效、分享（链接 / 二维码）、全屏
- 键盘方向键、PageUp / PageDown、Home / End、+ / − / 0
- 自动记住上次阅读页
- Service Worker 缓存已访问页面；首屏只加载当前页和下一页，跳页时先显示低清缩略图

## 本地预览

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

打开 `http://127.0.0.1:8765/`。

## 重新生成页面素材

新版 DOCX 放在 `resource/用工的边界_精装版_插图版_修订版.docx`，用 Word/WPS 导出同名 PDF；`resource/` 已在 `.gitignore` 中排除，不会发布到 GitHub Pages。

```powershell
python scripts/build_assets.py
```

脚本会生成 `pages/*.webp`、`pages-mobile/*.webp`、`thumbs/*.webp`、`thumbs-mobile/*.webp`、`data/search-index.json`、`data/mobile-crops.json`、`data/page-links.json` 和 `data/toc.json`。依赖 `PyMuPDF`、`Pillow`、`numpy`、`python-docx`。

`pages-mobile` 是按每页正文边界裁切的手机专用版本：正文四周保留留白（左右约 3%、上下约 5%），稀疏页最大放大 1.2 倍；`data/page-links.json` 保存新版目录页的内链坐标，用于还原目录条目点击跳转。

## 部署

推送到 `main` 分支后由 GitHub Pages 自动发布：
`https://wzxbcmxl.github.io/flipbook/`

如需替换为另一本书，修改 `scripts/build_assets.py` 顶部的 DOCX/PDF 路径与书名信息，并同步 `assets/app.js` 顶部的书名和页数。
