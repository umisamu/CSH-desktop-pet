"""从表情图生成 Windows 图标（build/icon.ico）与托盘图标（build/tray.ico / tray.png）。

用法: python scripts/make_icons.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src" / "assets"
BUILD = ROOT / "build"
BUILD.mkdir(exist_ok=True)


def square_with_margin(im: Image.Image, size: int, margin: float = 0.06) -> Image.Image:
    """把素材裁到不透明区域后，居中放进正方形画布。"""
    im = im.convert("RGBA")
    bbox = im.getbbox() or (0, 0, im.width, im.height)
    im = im.crop(bbox)
    inner = int(size * (1 - margin * 2))
    scale = min(inner / im.width, inner / im.height)
    im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return canvas


def main():
    head = Image.open(ASSETS / "emote1.png")  # 开心张开手那张，辨识度最高
    sizes = [16, 24, 32, 48, 64, 128, 256]
    imgs = [square_with_margin(head, s) for s in sizes]

    # 应用图标：多尺寸 ico
    imgs[-1].save(BUILD / "icon.ico", format="ICO", sizes=[(s, s) for s in sizes])

    # 托盘图标：小尺寸看起来要更清楚
    tray = square_with_margin(head, 32, margin=0.02)
    tray.save(BUILD / "tray.png")
    tray_big = square_with_margin(head, 64, margin=0.02)
    tray_big.save(BUILD / "tray.ico", format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64)])

    square_with_margin(head, 256).save(BUILD / "preview.png")
    print("icons written to", BUILD)


if __name__ == "__main__":
    main()
