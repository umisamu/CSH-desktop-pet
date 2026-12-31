"""把上传的表情素材整理进 src/assets/。

素材是 400x400 的透明画布，但每张不透明内容底边高低不一（第 351~386 行）。
半身桌宠需要“内容底边正好落在地面（窗口底边）”上，所以这里只裁掉底部透明边，
水平位置与宽度完全不动，保证各表情切换时左右对齐一致。

用法: python scripts/prepare_assets.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_DIRS = [ROOT.parent / "uploads", ROOT / "src" / "assets"]
OUT = ROOT / "src" / "assets"


def find_source(n: int) -> Path:
    for d in SRC_DIRS:
        for name in (f"表情{n}.png", f"emote{n}.png"):
            p = d / name
            if p.exists() and p.resolve() != (OUT / f"emote{n}.png").resolve():
                return p
    raise FileNotFoundError(f"找不到第 {n} 张表情素材")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for n in range(1, 10):
        src = find_source(n)
        im = Image.open(src).convert("RGBA")
        bbox = im.getchannel("A").getbbox()
        if not bbox:
            raise ValueError(f"{src} 全透明")
        cropped = im.crop((0, 0, im.width, bbox[3]))
        dst = OUT / f"emote{n}.png"
        cropped.save(dst)
        print(f"emote{n}.png  {im.size} -> {cropped.size}  (content bottom {bbox[3]})")


if __name__ == "__main__":
    main()
