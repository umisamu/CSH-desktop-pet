"""把 .preview/ 里真实 Electron 渲染的截图，合成成两张效果预览图：
  docs/preview-desktop.png  模拟 Windows 桌面（壁纸+图标+任务栏）：贴底站立 + 悬浮渐隐
  docs/preview-emotes.png   九张表情的九宫格一览

先跑 test/preview.js 生成 .preview/，再运行本脚本。
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PREV = ROOT / ".preview"
DOCS = ROOT / "docs"
DOCS.mkdir(exist_ok=True)

F_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
F_REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    for idx in (2, 0):
        try:
            return ImageFont.truetype(path, size, index=idx)
        except Exception:
            pass
    return ImageFont.load_default()


# ---------------------------------------------------------------- 桌面效果图
def make_desktop(prev=None, out_name="preview-desktop.png", float_file="float-drink.png"):
    prev = prev or PREV
    W, H = 1600, 1000
    BAR_H = 54

    # 壁纸：三段竖向渐变
    t = np.linspace(0, 1, H)
    c0, c1, c2 = (np.array([20, 32, 68])), (np.array([52, 92, 160])), (np.array([140, 180, 220]))
    col = np.where(
        t[:, None] < 0.55,
        c0 + (c1 - c0) * (t / 0.55)[:, None],
        c1 + (c2 - c1) * ((t - 0.55) / 0.45)[:, None],
    )
    bg = np.repeat(col[:, None, :], W, axis=1).astype(np.uint8)
    img = Image.fromarray(bg, "RGB").convert("RGBA")

    # 柔和光斑
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-260, -300, 760, 520], fill=(130, 180, 255, 96))
    gd.ellipse([960, -360, 2060, 460], fill=(190, 150, 255, 76))
    gd.ellipse([420, 520, 1420, 1300], fill=(110, 215, 255, 54))
    glow = glow.filter(ImageFilter.GaussianBlur(170))
    img = Image.alpha_composite(img, glow)

    # 星点
    rng = np.random.default_rng(7)
    stars = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stars)
    for _ in range(90):
        x, y = int(rng.integers(0, W)), int(rng.integers(0, int(H * 0.55)))
        r = int(rng.integers(1, 3))
        a = int(rng.integers(70, 190))
        sd.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, a))
    img = Image.alpha_composite(img, stars)

    # 桌面图标
    d = ImageDraw.Draw(img)
    f_icon = font(F_REG, 14)

    def desktop_icon(x, y, label, color, shape):
        d.rounded_rectangle([x, y, x + 58, y + 58], radius=13, fill=color + (235,))
        cx, cy = x + 29, y + 29
        if shape == "grid":
            for dx in (-11, 3):
                for dy in (-11, 3):
                    d.rounded_rectangle([cx + dx, cy + dy, cx + dx + 8, cy + dy + 8], radius=2, fill=(255, 255, 255, 240))
        elif shape == "doc":
            d.rounded_rectangle([cx - 10, cy - 13, cx + 10, cy + 13], radius=3, fill=(255, 255, 255, 240))
            for k in range(3):
                d.line([cx - 6, cy - 5 + k * 6, cx + 6, cy - 5 + k * 6], fill=color + (255,), width=2)
        elif shape == "wave":
            d.arc([cx - 15, cy - 15, cx + 15, cy + 15], 200, 340, fill=(255, 255, 255, 240), width=4)
            d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=(255, 255, 255, 240))
        else:
            d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], outline=(255, 255, 255, 240), width=4)
        bbox = d.textbbox((0, 0), label, font=f_icon)
        tw = bbox[2] - bbox[0]
        d.text((x + 29 - tw / 2 + 1, y + 64 + 1), label, font=f_icon, fill=(0, 0, 0, 120))
        d.text((x + 29 - tw / 2, y + 64), label, font=f_icon, fill=(255, 255, 255, 235))

    desktop_icon(36, 36, "此电脑", (70, 120, 210), "grid")
    desktop_icon(36, 150, "回收站", (110, 130, 160), "ring")
    desktop_icon(36, 264, "文档", (235, 190, 80), "doc")
    desktop_icon(36, 378, "网易云", (220, 70, 90), "wave")

    # 任务栏
    bar = Image.new("RGBA", (W, BAR_H), (12, 16, 28, 200))
    img.alpha_composite(bar, (0, H - BAR_H))
    d = ImageDraw.Draw(img)
    d.line([0, H - BAR_H, W, H - BAR_H], fill=(255, 255, 255, 46), width=1)

    # 任务栏居中图标
    n_icons = 5
    gap = 48
    total = n_icons * gap
    sx = (W - total) // 2
    ty = H - BAR_H
    colors = [(64, 130, 235), (240, 180, 60), (90, 170, 240), (235, 110, 140), (150, 110, 230)]
    for i, c in enumerate(colors):
        x0 = sx + i * gap + 8
        y0 = ty + 13
        d.rounded_rectangle([x0, y0, x0 + 30, y0 + 30], radius=8, fill=c + (240,))
        if i == 0:  # 开始：四格
            for dx in (-7, 1):
                for dy in (-7, 1):
                    d.rectangle([x0 + 15 + dx, y0 + 15 + dy, x0 + 15 + dx + 6, y0 + 15 + dy + 6], fill=(255, 255, 255, 245))
        elif i == 1:  # 文件夹
            d.rounded_rectangle([x0 + 8, y0 + 11, x0 + 23, y0 + 21], radius=2, fill=(255, 255, 255, 240))
        elif i == 2:  # 浏览器
            d.ellipse([x0 + 8, y0 + 8, x0 + 22, y0 + 22], outline=(255, 255, 255, 240), width=3)
        elif i == 3:  # 音乐
            d.ellipse([x0 + 10, y0 + 17, x0 + 17, y0 + 24], fill=(255, 255, 255, 240))
            d.line([x0 + 16, y0 + 19, x0 + 16, y0 + 8], fill=(255, 255, 255, 240), width=3)
        else:  # 聊天
            d.rounded_rectangle([x0 + 8, y0 + 8, x0 + 22, y0 + 20], radius=5, outline=(255, 255, 255, 240), width=3)

    # 任务栏右侧时钟
    f_time = font(F_REG, 13)
    d.text((W - 150, H - BAR_H + 9), "21:57", font=f_time, fill=(255, 255, 255, 235))
    d.text((W - 150, H - BAR_H + 28), "2026/12/31", font=f_time, fill=(255, 255, 255, 200))
    d.text((W - 220, H - BAR_H + 18), "中", font=f_time, fill=(255, 255, 255, 200))

    # --- 桌宠：悬浮态（缩 0.62，位于屏幕中间） ---
    fl = Image.open(prev / float_file).convert("RGBA")
    fl = fl.resize((int(fl.width * 0.62), int(fl.height * 0.62)), Image.LANCZOS)
    # 轻微投影，让悬浮感更明显
    shadow = Image.new("RGBA", fl.size, (0, 0, 0, 0))
    sa = fl.getchannel("A").point(lambda a: int(a * 0.28))
    shadow.paste((0, 0, 0, 255), (0, 0), sa)
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    img.alpha_composite(shadow, (300, 470 + 10))
    img.alpha_composite(fl, (300, 470))

    # --- 桌宠：贴底站立（窗口底边 = 任务栏上沿） ---
    dock = Image.open(prev / "dock-talk.png").convert("RGBA")
    dx = W - dock.width - 96
    dy = H - BAR_H - dock.height
    img.alpha_composite(dock, (dx, dy))

    # 标注文字（半透明小字，说明两种形态）
    f_note = font(F_REG, 15)
    d = ImageDraw.Draw(img)

    def note(x, y, text):
        bbox = d.textbbox((0, 0), text, font=f_note)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        d.rounded_rectangle([x - 10, y - 6, x + tw + 10, y + th + 8], radius=10, fill=(10, 16, 30, 150))
        d.text((x, y), text, font=f_note, fill=(255, 255, 255, 230))

    note(300, 470 + fl.height + 24, "悬浮：底部自动渐隐")
    note(dx - 4, dy - 36, "贴底：站在任务栏上沿")

    out = DOCS / out_name
    img.convert("RGB").save(out)
    print("saved", out, img.size)


# ---------------------------------------------------------------- 九宫格表情图
EMOTE_META = {
    1: ("开心", "登场 · 平时 · 点击"),
    2: ("思考", "平时轮换"),
    3: ("期待", "双击"),
    4: ("睡觉", "空闲 90 秒自动入睡"),
    5: ("生气", "单击"),
    6: ("害羞", "单击 · 被叫醒"),
    7: ("惊讶", "被拖动 · 单击"),
    8: ("奶茶", "单击 · 平时轮换"),
    9: ("偷看", "平时轮换"),
}

CIRCLED = ["", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫"]


def make_emotes():
    CW, CH = 372, 496
    GAP = 22
    HEAD = 108
    W = GAP + 3 * (CW + GAP)
    H = HEAD + 3 * (CH + GAP)

    img = Image.new("RGB", (W, H), "#EAF2FF")
    d = ImageDraw.Draw(img)

    # 标题
    d.text((GAP + 6, 28), "CSH娘桌宠 · 九张表情", font=font(F_BOLD, 40), fill="#233654")
    d.text((GAP + 8, 84), "截图来自真实 Electron 渲染；气泡台词随机取自 src/lines.js，下方小字为触发场景",
           font=font(F_REG, 16), fill="#5F7799")

    for n in range(1, 10):
        r, c = divmod(n - 1, 3)
        x = GAP + c * (CW + GAP)
        y = HEAD + r * (CH + GAP)

        # 卡片
        d.rounded_rectangle([x + 3, y + 5, x + CW + 3, y + CH + 5], radius=22, fill="#D3E0F5")
        d.rounded_rectangle([x, y, x + CW, y + CH], radius=22, fill="#FFFFFF", outline="#D7E5FB", width=2)

        # 截图
        shot = Image.open(PREV / f"emote{n}.png").convert("RGBA")
        target_w = 268
        shot = shot.resize((target_w, int(shot.height * target_w / shot.width)), Image.LANCZOS)
        img.paste(shot, (x + (CW - shot.width) // 2, y + 14), shot)

        name, usage = EMOTE_META[n]
        f_name = font(F_BOLD, 24)
        f_use = font(F_REG, 16)
        d.text((x + 24, y + CH - 72), f"{CIRCLED[n]} {name}", font=f_name, fill="#243B5E")
        d.text((x + 24, y + CH - 38), usage, font=f_use, fill="#6E86A8")

    out = DOCS / "preview-emotes.png"
    img.save(out)
    print("saved", out, img.size)


# ---------------------------------------------------------------- 全身动作十二宫格（新皮肤）
FULL_META = {
    1: ("站立", "平时待机"),
    2: ("走路", "平时轮换 · 悬停"),
    3: ("奔跑", "随机表演"),
    4: ("开心跳", "开心 · 双击 · 番茄钟完成"),
    5: ("挥手", "害羞 · 摸头 · 被叫醒"),
    6: ("坐姿", "平时轮换"),
    7: ("趴睡", "空闲 90 秒自动入睡"),
    8: ("加油", "双击 · 番茄钟完成"),
    9: ("委屈", "单击（生气时）"),
    10: ("思考", "平时轮换 · 单击"),
    11: ("用电脑", "单击（工作时）"),
    12: ("慌张", "被拖动 · 惊讶"),
}

PREV_FULL = ROOT / ".preview-full"


def make_emotes_full():
    CW, CH = 372, 496
    GAP = 22
    HEAD = 108
    COLS, ROWS = 4, 3
    W = GAP + COLS * (CW + GAP)
    H = HEAD + ROWS * (CH + GAP)

    img = Image.new("RGB", (W, H), "#EAF2FF")
    d = ImageDraw.Draw(img)

    d.text((GAP + 6, 28), "CSH娘桌宠 · 全身动作（新皮肤）", font=font(F_BOLD, 40), fill="#233654")
    d.text((GAP + 8, 84), "十二宫格素材，截图来自真实 Electron 渲染；下方小字为触发场景",
           font=font(F_REG, 16), fill="#5F7799")

    for n in range(1, 13):
        r, c = divmod(n - 1, COLS)
        x = GAP + c * (CW + GAP)
        y = HEAD + r * (CH + GAP)

        d.rounded_rectangle([x + 3, y + 5, x + CW + 3, y + CH + 5], radius=22, fill="#D3E0F5")
        d.rounded_rectangle([x, y, x + CW, y + CH], radius=22, fill="#FFFFFF", outline="#D7E5FB", width=2)

        shot = Image.open(PREV_FULL / f"act{n}.png").convert("RGBA")
        target_w = 268
        shot = shot.resize((target_w, int(shot.height * target_w / shot.width)), Image.LANCZOS)
        img.paste(shot, (x + (CW - shot.width) // 2, y + 14), shot)

        name, usage = FULL_META[n]
        f_name = font(F_BOLD, 24)
        f_use = font(F_REG, 16)
        d.text((x + 24, y + CH - 72), f"{CIRCLED[n]} {name}", font=f_name, fill="#243B5E")
        d.text((x + 24, y + CH - 38), usage, font=f_use, fill="#6E86A8")

    out = DOCS / "preview-emotes-full.png"
    img.save(out)
    print("saved", out, img.size)


if __name__ == "__main__":
    make_desktop()
    make_emotes()
    if PREV_FULL.exists():
        make_desktop(PREV_FULL, "preview-desktop-full.png", "float-work.png")
        make_emotes_full()
