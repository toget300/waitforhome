"""
產生 Android 的 App 圖示和啟動畫面（取代 Capacitor 預設的藍色 X）。

    python tools/make-android-assets.py

來源：resources/icon.png（1024 像素畫：藍天、草地、黃色米克斯，畫滿整張）。
- mipmap-*/ic_launcher.png、ic_launcher_round.png：舊版 Android 用的完整圖示
- mipmap-*/ic_launcher_foreground.png：Android 8+ 自適應圖示的前景。108dp 畫布，原圖放中間 72dp
  （系統遮罩剛好只露出中間 72dp），四周用天空色和草地色往外延伸，視差移動時不會露出空白。
- values/ic_launcher_background.xml：自適應圖示的底色（天空色）
- drawable*/splash.png：Android 11 以下的啟動畫面，奶油色底 + 中間圓角圖示
"""
import pathlib

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"
ICON = Image.open(ROOT / "resources/icon.png").convert("RGBA")
SKY, GRASS, CREAM = "#cfe9f0", "#8ccf6e", "#FDF6EE"
HORIZON = 416  # 原圖裡草地開始的 y

DENSITY = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

# 1536×1536 的延伸版：原圖放中間，上面補天空、下面補草地
EXT = Image.new("RGBA", (1536, 1536), SKY)
ImageDraw.Draw(EXT).rectangle((0, 256 + HORIZON, 1536, 1536), fill=GRASS)
EXT.paste(ICON, (256, 256))


def rounded(img, radius_ratio=0.22):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, *img.size), radius=round(img.width * radius_ratio), fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


for name, k in DENSITY.items():
    d = RES / f"mipmap-{name}"
    d.mkdir(exist_ok=True)
    s = round(48 * k)
    rounded(ICON.resize((s * 4, s * 4), Image.LANCZOS), 0.18).resize((s, s), Image.LANCZOS).save(d / "ic_launcher.png")
    big = ICON.resize((s * 4, s * 4), Image.LANCZOS)
    mask = Image.new("L", big.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, *big.size), fill=255)
    rnd = Image.new("RGBA", big.size, (0, 0, 0, 0))
    rnd.paste(big, (0, 0), mask)
    rnd.resize((s, s), Image.LANCZOS).save(d / "ic_launcher_round.png")
    fg_size = round(108 * k)
    EXT.resize((fg_size, fg_size), Image.LANCZOS).save(d / "ic_launcher_foreground.png")

(RES / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    f'    <color name="ic_launcher_background">{SKY}</color>\n</resources>\n',
    encoding="utf-8",
)

for f in RES.glob("drawable*/splash.png"):
    w, h = Image.open(f).size
    canvas = Image.new("RGBA", (w, h), CREAM)
    s = round(min(w, h) * 0.36)
    ic = rounded(ICON.resize((s, s), Image.LANCZOS))
    canvas.paste(ic, ((w - s) // 2, (h - s) // 2), ic)
    canvas.convert("RGB").save(f)
print("ok")
