"""把「全身动作」十二宫格素材（白底 JPG）整理成 12 张透明 PNG：
 src/assets/full/emote1..12.png（顺序：从左到右、从上到下）

原图是 4 列 × 3 行的白底拼图，个别动作画得超出了格子边界，
所以不按格子硬切，而是：
  1) 从四周泛洪去掉白底（角色内部的白衣服被线条包着，不会被吃掉）；
  2) 连通块里面积最大的 12 块 = 12 个动作主体，小装饰（! 汗滴 zzz 速度线…）归给最近的主体；
  3) 每个动作裁到自己的 bbox，再统一画布宽度、水平居中、底边对齐（内容底 = 地面线）。

用法: python scripts/prepare_full_skin.py [原图路径]
默认在原图路径里找 uploads/ 下的十二宫格 jpg。
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "full"
TILE_W, TILE_H = 362, 362
COLS, ROWS = 4, 3
BIG_AREA = 5000     # 超过这个面积算“动作主体”
MIN_AREA = 12       # 小于这个面积算噪点，直接扔掉


def find_source():
    if len(sys.argv) > 1:
        return Path(sys.argv[1])
    cands = sorted((ROOT.parent / "uploads").glob("*.jpg")) + sorted((ROOT.parent / "uploads").glob("*.jpeg")) \
        + sorted((ROOT.parent / "uploads").glob("*.png"))
    cands = [c for c in cands if c.name not in {f"表情{i}.png" for i in range(1, 10)} and c.name != "emote1.png"]
    if not cands:
        raise FileNotFoundError("找不到十二宫格原图，请把路径作为参数传入")
    return cands[-1]


def remove_white(image_rgb: np.ndarray) -> np.ndarray:
    """从四条边泛洪去掉与边界连通的近白像素，返回 alpha(0/255)。"""
    white = (image_rgb.min(axis=2) >= 240).astype(np.uint8)
    work = white.copy()
    h, w = work.shape
    for x in range(w):
        for y in (0, h - 1):
            if work[y, x] == 1:
                cv2.floodFill(work, None, (x, y), 2)
    for y in range(h):
        for x in (0, w - 1):
            if work[y, x] == 1:
                cv2.floodFill(work, None, (x, y), 2)
    alpha = np.where(work == 2, 0, 255).astype(np.uint8)
    return alpha


def main():
    src = find_source()
    print("source:", src)
    rgb = np.array(Image.open(src).convert("RGB"))
    h, w = rgb.shape[:2]
    alpha = remove_white(rgb)
    mask = (alpha > 0).astype(np.uint8)

    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask, 8)
    big = [k for k in range(1, n) if stats[k, cv2.CC_STAT_AREA] >= BIG_AREA]
    if len(big) != COLS * ROWS:
        print(f"[warn] 期望 {COLS * ROWS} 个动作主体，实际 {len(big)} 个，将按质心排序取前 {COLS * ROWS}")
        big = sorted(big, key=lambda k: -stats[k, cv2.CC_STAT_AREA])[: COLS * ROWS]

    # 按质心排序：先按 y 整体排，每 COLS 个算一行；行内再按 x 排 → 从左到右、从上到下
    by_y = sorted(big, key=lambda k: cents[k][1])
    big = []
    for r in range(ROWS):
        chunk = by_y[r * COLS:(r + 1) * COLS]
        big.extend(sorted(chunk, key=lambda k: cents[k][0]))
    index_of = {k: i for i, k in enumerate(big)}  # 大块 -> 0-based 动作编号

    # 小装饰归属：取质心距离最近的主体
    owner = np.full(n, -1, dtype=np.int32)
    for i, k in enumerate(big):
        owner[k] = i
    small = [k for k in range(1, n) if k not in index_of and stats[k, cv2.CC_STAT_AREA] >= MIN_AREA]
    for k in small:
        cx, cy = cents[k]
        d = [(cents[b][0] - cx) ** 2 + (cents[b][1] - cy) ** 2 for b in big]
        owner[k] = int(np.argmin(d))
    dropped = sum(1 for k in range(1, n) if owner[k] < 0)

    # 每个动作：合并像素 → bbox
    groups = []
    for i in range(COLS * ROWS):
        comps = [k for k in range(1, n) if owner[k] == i]
        gmask = np.isin(labels, comps)
        ys, xs = np.where(gmask)
        bbox = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
        groups.append((comps, gmask, bbox))

    # 统一画布宽度 = 最宽动作的宽度
    canvas_w = max(b[2] - b[0] for _, _, b in groups)
    print(f"动作 {len(groups)} 个，装饰块 {len(small)} 个，丢弃噪点 {dropped} 个，统一画布宽 {canvas_w}")

    OUT.mkdir(parents=True, exist_ok=True)
    for i, (comps, gmask, bbox) in enumerate(groups):
        x0, y0, x1, y1 = bbox
        bw, bh = x1 - x0, y1 - y0
        rgba = np.dstack([rgb, np.where(gmask, 255, 0).astype(np.uint8)])
        patch = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
        canvas = Image.new("RGBA", (canvas_w, bh), (0, 0, 0, 0))
        canvas.paste(patch, ((canvas_w - bw) // 2, 0))
        out_path = OUT / f"emote{i + 1}.png"
        canvas.save(out_path)
        print(f"  emote{i + 1}.png  bbox=({x0},{y0},{x1},{y1})  w={bw} h={bh}  -> canvas {canvas_w}x{bh}")

    # 拼一张对照预览（淡蓝底）
    sheet_w = canvas_w * 4
    sheet_h = max(g[2][3] - g[2][1] for g in groups) * 3
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (232, 240, 255, 255))
    for i in range(len(groups)):
        p = Image.open(OUT / f"emote{i + 1}.png")
        r, c = divmod(i, 4)
        sheet.alpha_composite(p, (c * canvas_w, r * (sheet_h // 3) - 0))
    prev = ROOT / ".trial"
    prev.mkdir(exist_ok=True)
    sheet.convert("RGB").save(prev / "full_sheet.png")
    print("preview:", prev / "full_sheet.png")


if __name__ == "__main__":
    main()
