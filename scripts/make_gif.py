"""把 .anim/ 里录下的真实渲染帧合成为演示 GIF：docs/preview-demo.gif

先跑 test/animate.js 生成 .anim/，再运行本脚本。
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ANIM = ROOT / ".anim"
DOCS = ROOT / "docs"
BG = (237, 244, 255)  # 浅蓝白底
SCALE = 0.78
COLORS = 128

F_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"


def main():
    src = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ANIM
    out = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else DOCS / "preview-demo.gif"
    meta = json.loads((src / "frames.json").read_text())
    stamps = meta["stamps"]
    files = sorted(src.glob("f*.png"))
    assert len(files) == len(stamps), (len(files), len(stamps))

    frames = []
    durations = []
    for i, f in enumerate(files):
        im = Image.open(f).convert("RGBA")
        w, h = int(im.width * SCALE), int(im.height * SCALE)
        im = im.resize((w, h), Image.LANCZOS)
        bg = Image.new("RGBA", (w, h), BG + (255,))
        bg.alpha_composite(im)
        frames.append(bg.convert("RGB"))
        nxt = stamps[i + 1] if i + 1 < len(stamps) else stamps[i] + 250
        durations.append(max(40, int(nxt - stamps[i])))

    # 统一调色板（抽 12 帧估色，避免每帧闪烁）
    sel = [frames[int(k * (len(frames) - 1) / 11)] for k in range(12)]
    sample = Image.new("RGB", (frames[0].width, frames[0].height * len(sel)))
    for k, im in enumerate(sel):
        sample.paste(im, (0, k * frames[0].height))
    palette = sample.quantize(colors=COLORS, method=Image.MEDIANCUT)

    p_frames = [im.quantize(palette=palette, dither=Image.FLOYDSTEINBERG) for im in frames]

    p_frames[0].save(
        out,
        save_all=True,
        append_images=p_frames[1:],
        duration=durations,
        loop=0,
        optimize=True,
        disposal=1,
    )
    print("saved", out, "frames", len(p_frames), "size MB", round(out.stat().st_size / 1048576, 2))


if __name__ == "__main__":
    main()
