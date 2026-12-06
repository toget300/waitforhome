"""
產生 Google Play 商店需要的圖片，放在 store/play/。

    python tools/make-play-store-assets.py   （先跑 node tools/screenshots.mjs 產生 raw 畫面）

- icon-512.png：高解析度圖示（512×512）
- feature-1024x500.png：主題圖片（奶油色底 + 圖示 + App 名稱與一句話）
- phone-XX.png：手機截圖 1080×1920（Play 規定長寬比不超過 2:1）。來源是 screenshots/raw/6.3/zh-Hant 的 App 畫面，
  切掉最上面仿 iPhone 的狀態列和最下面的 Home 橫條，避免商店圖出現 iPhone 介面；標題和 App Store 版相同。
"""
import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "store/play"
OUT.mkdir(parents=True, exist_ok=True)
RAW = ROOT / "screenshots/raw/6.3/zh-Hant"
ICON = Image.open(ROOT / "resources/icon.png").convert("RGBA")
CREAM, INK, ORANGE = (253, 246, 238), (60, 44, 36), (226, 124, 74)
BOLD, REG = "C:/Windows/Fonts/msjhbd.ttc", "C:/Windows/Fonts/msjh.ttc"
CROP_TOP, CROP_BOTTOM = 162, 60  # 原始像素：狀態列 54pt×3、Home 橫條

CAPTIONS = [
    ("lost", "狗狗走丟了？", "比對全台收容所今天的清單，找出可能是牠的"),
    ("near", "離你最近的收容所", "地圖上看全台收容所，各有幾隻在等家"),
    ("park", "走進收容所看看牠們", "每隻狗狗都在園區裡，點一下認識牠"),
    ("detail", "牠的資料一次看懂", "品種、毛色、入所日期，一鍵打電話給收容所"),
    ("new", "每天新來的狗狗", "剛進收容所的，最需要被看見"),
]


def rounded_paste(base, img, xy, r):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, *img.size), radius=r, fill=255)
    base.paste(img, xy, m)


def gradient(w, h):
    top, bot = (246, 178, 107), (217, 113, 74)
    g = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / (h - 1)
        g.putpixel((0, y), tuple(round(top[i] + (bot[i] - top[i]) * t) for i in range(3)))
    return g.resize((w, h))


ICON.resize((512, 512), Image.LANCZOS).convert("RGB").save(OUT / "icon-512.png")

feat = Image.new("RGB", (1024, 500), CREAM)
rounded_paste(feat, ICON.resize((360, 360), Image.LANCZOS), (70, 70), 80)
d = ImageDraw.Draw(feat)
d.text((480, 150), "等一個家", font=ImageFont.truetype(BOLD, 96), fill=INK)
d.text((484, 285), "全台收容所的狗狗，", font=ImageFont.truetype(REG, 40), fill=ORANGE)
d.text((484, 340), "一張像素地圖看完。", font=ImageFont.truetype(REG, 40), fill=ORANGE)
feat.save(OUT / "feature-1024x500.png")

W, H = 1080, 1920
TF, SF = ImageFont.truetype(BOLD, 82), ImageFont.truetype(REG, 40)
for f in OUT.glob("phone-*.png"):
    f.unlink()
for i, (raw, title, sub) in enumerate(CAPTIONS, 1):
    shot = Image.open(RAW / f"{raw}.png").convert("RGB")
    top = 236 if raw == 'detail' else CROP_TOP  # 詳細資料是半頁卡片，上面變暗的背景也切掉
    shot = shot.crop((0, top, shot.width, shot.height - CROP_BOTTOM))
    cap_h = 360
    sh = H - cap_h - 70
    sw = round(shot.width * sh / shot.height)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    img = gradient(W, H)
    d = ImageDraw.Draw(img)
    for (cx, cy, r) in [(30, 40, 150), (W - 20, 210, 80), (W - 40, H - 30, 190)]:
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(ov).ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255, 30))
        img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(img)
    d.text((W / 2, 150), title, font=TF, fill="white", anchor="mm")
    d.text((W / 2, 262), sub, font=SF, fill=(255, 246, 236), anchor="mm")
    x = (W - sw) // 2
    rounded_paste(img, Image.new("RGB", (sw + 12, sh + 12), (255, 255, 255)), (x - 6, cap_h - 6), 46)
    rounded_paste(img, shot, (x, cap_h), 40)
    img.save(OUT / f"phone-{i:02d}.png")
print("ok")
