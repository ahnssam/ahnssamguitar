# 기타 키우기 공유용 페이지·썸네일 만들기 (2026-11-12 사용자: 카톡으로 공유하면 방금 공유한 기타가 썸네일로 뜨게)
#   카톡·문자·인스타 미리보기는 링크 페이지의 og:image 를 읽는다(자바스크립트는 안 돌린다).
#   그래서 계열 × 단계 21 개(처음엔 계열 8 = 168개, 지금은 2·3세트까지)의 작은 페이지(play/gk/s/<계열>-<단계>.html)와 썸네일(images/play/gk/share/<계열>-<단계>.jpg)을 미리 만든다.
#   페이지는 열자마자 기타 키우기(play/guitar.html)로 넘어간다(주소 뒤 ?vs= 같은 것은 그대로 넘김).
# 다시 만들기: 새 단계 그림이 오거나 이름이 바뀌면  python -X utf8 tools/gk_share.py
#   맥에서도 된다(2026-11-13): Pillow만 있으면 됨 — python3 -m venv /tmp/gkv && /tmp/gkv/bin/pip install pillow && /tmp/gkv/bin/python -X utf8 tools/gk_share.py
#   글꼴은 윈도우 = 맑은 고딕, 맥 = Apple SD Gothic Neo(시스템 글꼴)를 저절로 고른다.
#   이름·그림 접두어는 play/guitar.html 의 FAMS·GEAR 에서 읽는다(2026-11-13 공개 — 그 전에는 guitar-mockup.html).
import re, os, sys, colorsys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = 'play/guitar.html'
SITE = 'https://ahnssamguitar.com'
FONT_B = 'C:/Windows/Fonts/malgunbd.ttf'
FONT_R = 'C:/Windows/Fonts/malgun.ttf'
IDX_B = IDX_R = 0
if not os.path.exists(FONT_B):   # 맥: Apple SD Gothic Neo 묶음 글꼴(.ttc) 안의 Bold(6)·Regular(0)
    FONT_B = FONT_R = '/System/Library/Fonts/AppleSDGothicNeo.ttc'; IDX_B, IDX_R = 6, 0
W, H = 800, 420
SHARE_V = 15   # 썸네일 그림을 바꾸면 올린다 — 카톡이 og:image 를 주소로 기억해서(2026-11-12 몸통 클로즈업으로 바꿈 · 2026-11-13 헤드머신 V2 그림·맥에서 다시 만듦 · 같은 날 텔레 +0~19·슈퍼스트랫 +0~9·+11·+14·+16 · 스트랫 +10~19 · 통기타 +0~9 · 슈퍼스트랫 +10~19 · 스트랫 +0~9 · 2026-11-17 세트 이름(천공 스트랫 등)·통기타·베이스 2세트 · 2026-11-17 텔레·레스폴 2세트 새 그림 · 슈퍼스트랫 2세트)

src = open(os.path.join(ROOT, GAME), encoding='utf8').read()

def names_after(label):
    i = src.index(label); j = src.index('names: [', i) + len('names: [')
    k = src.index(']', j)
    return re.findall(r"'([^']*)'", src[j:k])

def set_name(label, nm):   # 세트 이름(dexName, 2026-11-17) — 계열 줄에 있으면 썸네일 '+N' 옆 작은 글자로
    line = src[src.index(label):src.index('\n', src.index(label))]
    m = re.search(r"dexName: '([^']*)'", line)
    return m.group(1) if m else nm

def art_info(label):   # 그 계열 줄 뒤에서 처음 나오는 art·artMax
    m = re.compile(r"art: '(\w+)', artMax: (\d+)").search(src, src.index(label))
    return m.group(1), int(m.group(2))

FAMS = {}
for key, label, nm in [('strat', "strat: { name: '스트랫'", '스트랫'), ('strat2', "strat2: { name: '스트랫'", '스트랫'), ('strat3', "strat3: { name: '스트랫'", '스트랫'), ('strat4', "strat4: { name: '스트랫'", '스트랫'), ('tele', "tele: { name: '텔레'", '텔레'), ('tele2', "tele2: { name: '텔레'", '텔레'), ('lespaul', "lespaul: { name: '레스폴'", '레스폴'), ('lespaul2', "lespaul2: { name: '레스폴'", '레스폴'),
                       ('acoustic2', "acoustic2: { name: '통기타'", '통기타'), ('bass2', "bass2: { name: '베이스'", '베이스'),
                       ('superstrat', "superstrat: { name: '슈퍼스트랫'", '슈퍼스트랫'), ('superstrat2', "superstrat2: { name: '슈퍼스트랫'", '슈퍼스트랫'), ('acoustic', "acoustic: { name: '통기타'", '통기타'), ('bass', "bass: { name: '베이스'", '베이스'),
                       # 크리스마스 세트(2026-11-26)
                       ('tele3', "tele3: { name: '텔레'", '텔레'), ('tele4', "tele4: { name: '텔레'", '텔레'), ('lespaul3', "lespaul3: { name: '레스폴'", '레스폴'), ('lespaul4', "lespaul4: { name: '레스폴'", '레스폴'), ('superstrat3', "superstrat3: { name: '슈퍼스트랫'", '슈퍼스트랫'), ('superstrat4', "superstrat4: { name: '슈퍼스트랫'", '슈퍼스트랫'), ('acoustic3', "acoustic3: { name: '통기타'", '통기타'), ('acoustic4', "acoustic4: { name: '통기타'", '통기타'), ('bass3', "bass3: { name: '베이스'", '베이스'), ('bass4', "bass4: { name: '베이스'", '베이스')]:
    art, amax = art_info(label)
    FAMS[key] = dict(name=nm, set=set_name(label, nm), names=names_after(label), art=art, artMax=amax, sq=False)
for key, glabel, flabel, nm in [('amp', "amp: { name: '앰프', art: 'amp'", "FAMS.amp = {", '앰프'), ('multi', "fx: { name: '멀티이펙터', art: 'fx'", "FAMS.multi = {", '멀티이펙터')]:
    art, amax = art_info(flabel)
    m = re.search(r"FAMS\.%s\.dexName = '([^']*)'" % key, src)   # 2026-11-19 1세트에도 세트 이름(2세트가 생겨서)
    FAMS[key] = dict(name=nm, set=m.group(1) if m else nm, names=names_after(glabel), art=art, artMax=amax, sq=True)
# 앰프·이펙터 2세트(2026-11-19): 증기기관 앰프 · 오락실 멀티이펙터 · 오락실 페달 — FAMS.<계열> = { ... names: [ ... ] } 한 덩어리
for key, nm in [('amp2', '앰프'), ('multi2', '멀티이펙터'), ('pedal', '페달'), ('amp3', '앰프'), ('multi3', '멀티이펙터'), ('pedal2', '페달'), ('multi4', '멀티이펙터'), ('pedal3', '페달'), ('amp4', '앰프')]:   # 3세트(크리스마스)는 2026-11-26
    label = f'FAMS.{key} = {{'
    art, amax = art_info(label)
    FAMS[key] = dict(name=nm, set=set_name(label, nm), names=names_after(label), art=art, artMax=amax, sq=True)
# 몇 계열만 다시 만들 때: python -X utf8 tools/gk_share.py amp amp2 multi multi2 pedal (게임 썸네일은 건너뜀)
ONLY = [a for a in sys.argv[1:] if a in FAMS]

bg = Image.open(os.path.join(ROOT, 'images/play/gk/bg_workshop.webp')).convert('RGB')
bw = bg.width; bh = round(bw * H / W)
bg = bg.crop((0, 380, bw, 380 + bh)).resize((W, H), Image.LANCZOS)
bg = Image.eval(bg, lambda v: int(v * 0.62))

def hue_of(img):
    small = img.resize((28, 42)); bins = [0.0] * 24
    for r, g, b, a in small.getdata():
        if a < 200: continue
        h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if s < 0.25: continue
        bins[int(h * 24) % 24] += s * (1 if 0.15 < l < 0.9 else 0.3)
    return (bins.index(max(bins)) + 0.5) / 24 if max(bins) > 0 else 0.12

def feather(piece, F=28):   # 2026-11-13: 클로즈업으로 자른 위·양옆 가장자리가 반듯하게 끊겨 보이지 않게 F픽셀 동안 흐려지게
    w, h = piece.size
    top = Image.new('L', (w, h), 255); d = ImageDraw.Draw(top)
    side = Image.new('L', (w, h), 255); d2 = ImageDraw.Draw(side)
    for i in range(F):
        v = round(255 * i / F)
        d.line([(0, i), (w, i)], fill=v)
        d2.line([(i, 0), (i, h)], fill=v); d2.line([(w - 1 - i, 0), (w - 1 - i, h)], fill=v)
    piece.putalpha(ImageChops.multiply(piece.getchannel('A'), ImageChops.darker(top, side)))
    return piece

def wrap(draw, text, font, maxw):
    words, lines, cur = text.split(' '), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=font) <= maxw: cur = t
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines

fB = lambda n: ImageFont.truetype(FONT_B, n, index=IDX_B)
fR = lambda n: ImageFont.truetype(FONT_R, n, index=IDX_R)
os.makedirs(os.path.join(ROOT, 'images/play/gk/share'), exist_ok=True)
os.makedirs(os.path.join(ROOT, 'play/gk/s'), exist_ok=True)

count = 0
for fam, F in FAMS.items():
    if ONLY and fam not in ONLY: continue
    for lv in range(21):
        n = min(lv, F['artMax'])
        art = Image.open(os.path.join(ROOT, f"images/play/gk/{F['art']}_{n:02d}.webp")).convert('RGBA')
        # 그림 틀에서 기타(물건)가 있는 곳만: 기타 448×672 은 몸통+헤드가 y 208~608, 정사각형 448×448 은 바닥이 y 430
        #   2026-11-12 사용자: 카톡 썸네일에서 기타를 더 크게, 몸통 쪽으로 클로즈업 → 기타는 넥 가운데(y 280)부터 아래만 1.1배,
        #   앰프·멀티는 1.05배. 몸통 아래 끝이 썸네일 y 400 에 온다(예전에는 헤드까지 다 보이게 0.74배)
        cx, base = 225, H - 12
        if not F['sq']:
            piece = art.crop((60, 280, 388, 672)); k = 1.1; foot = 608 - 280
        else:
            piece = art.crop((34, 60, 414, 448)); k = 1.05; foot = 430 - 60
        pw, ph = round(piece.width * k), round(piece.height * k)
        piece = feather(piece.resize((pw, ph), Image.LANCZOS))
        top = 400 - round(foot * k)
        im = bg.copy().convert('RGBA')
        if lv >= 10:   # +10부터 그 색으로 빛나게(게임 속 아우라처럼)
            hue = hue_of(art)
            r, g, b = [int(v * 255) for v in colorsys.hls_to_rgb(hue, 0.6, 0.95)]
            glow = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
            rad = 150 if lv < 15 else 175 if lv < 20 else 205
            gd.ellipse((cx - rad * 0.75, H / 2 - rad, cx + rad * 0.75, H / 2 + rad), fill=(r, g, b, 150 if lv < 20 else 200))
            im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(48)))
        sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
        sd.ellipse((cx - 95, base - 16, cx + 95, base + 10), fill=(0, 0, 0, 140))
        im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(8)))
        layer = Image.new('RGBA', (W, H)); layer.paste(piece, (cx - pw // 2, top)); im = Image.alpha_composite(im, layer)
        d = ImageDraw.Draw(im)
        x0 = 430
        badge = f'+{lv}'
        bf = fB(40); tw = d.textlength(badge, font=bf)
        col = (240, 89, 43) if lv < 10 else (214, 158, 30) if lv < 20 else (140, 70, 220)
        d.rounded_rectangle((x0, 70, x0 + tw + 34, 70 + 58), radius=29, fill=col)
        d.text((x0 + 17, 70 + 4), badge, font=bf, fill='white')
        d.text((x0 + tw + 50, 70 + 14), F['set'], font=fB(24), fill=(255, 226, 150))
        name = F['names'][lv]
        nf = fB(34); lines = wrap(d, name, nf, W - x0 - 30)
        if len(lines) > 3: nf = fB(28); lines = wrap(d, name, nf, W - x0 - 30)
        y = 150
        for L in lines[:4]:
            d.text((x0, y), L, font=nf, fill='white', stroke_width=3, stroke_fill=(20, 12, 6)); y += nf.size + 10
        d.text((x0, H - 74), '기타 키우기', font=fB(24), fill=(255, 210, 100))
        d.text((x0, H - 42), '안쌤의 기타나무숲 놀이터', font=fR(18), fill=(230, 220, 200))
        out = f'{fam}-{lv}'
        im.convert('RGB').save(os.path.join(ROOT, f'images/play/gk/share/{out}.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
        title = f'+{lv} {name}'
        html = f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | 기타 키우기</title>
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="안쌤의 기타나무숲">
<meta property="og:title" content="{title}">
<meta property="og:description" content="안쌤 놀이터 '기타 키우기'에서 키운 {F['set']}. 나도 키워 보기 →">
<meta property="og:image" content="{SITE}/images/play/gk/share/{out}.jpg?v={SHARE_V}">
<meta property="og:image:width" content="{W}"><meta property="og:image:height" content="{H}">
<meta property="og:url" content="{SITE}/play/gk/s/{out}.html">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=../../guitar.html">
<script>location.replace('../../' + (/[?&]mock=1/.test(location.search) ? 'guitar-mockup.html' : 'guitar.html') + location.search + location.hash);</script>
</head><body><p><a href="../../guitar.html">기타 키우기로 가기</a></p></body></html>
'''
        open(os.path.join(ROOT, f'play/gk/s/{out}.html'), 'w', encoding='utf8', newline='\n').write(html)
        count += 1
if ONLY:
    print('만든 수', count, '(게임 썸네일은 건너뜀)'); sys.exit(0)

# ---------- 게임 자체 공유 썸네일 (2026-11-13 사용자: 처음 화면 '친구에게 공유'를 카톡에 보내면 +20 레스폴·스트랫이 썸네일로) ----------
#   images/play/gk/share/game.jpg + 공유 페이지 play/gk/s/game.html, 그리고 play/guitar.html 의 og:image 도 이 그림으로 바꾼다.
#   그림을 바꾸면 GAME_V 를 올린다(카톡이 그림 주소로 기억해서).
GAME_V = 1
im = bg.copy().convert('RGBA')
k, off = 0.72, -50            # 헤드·왕관까지 다 보이게 기타 전체를 0.72배, 틀을 50px 위로
arts = []
for fam, cx in (('lespaul', 130), ('strat', 670)):
    F = FAMS[fam]
    art = Image.open(os.path.join(ROOT, f"images/play/gk/{F['art']}_{min(20, F['artMax']):02d}.webp")).convert('RGBA')
    r, g, b = [int(v * 255) for v in colorsys.hls_to_rgb(hue_of(art), 0.6, 0.95)]
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((cx - 130, 40, cx + 130, 400), fill=(r, g, b, 170))
    im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(50)))
    arts.append((art, cx, F['name'], (r, g, b)))
dk = Image.new('RGBA', (W, H), (0, 0, 0, 0))   # 가운데 글자가 읽히게 살짝 어둡게
ImageDraw.Draw(dk).ellipse((W / 2 - 210, 40, W / 2 + 210, 380), fill=(0, 0, 0, 120))
im = Image.alpha_composite(im, dk.filter(ImageFilter.GaussianBlur(40)))
for art, cx, nm, col in arts:
    aw, ah = round(art.width * k), round(art.height * k)
    foot = round(608 * k) + off
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse((cx - 85, foot - 12, cx + 85, foot + 12), fill=(0, 0, 0, 130))
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(8)))
    layer = Image.new('RGBA', (W, H)); layer.paste(art.resize((aw, ah), Image.LANCZOS), (cx - aw // 2, off))
    im = Image.alpha_composite(im, layer)
d = ImageDraw.Draw(im)
def ctext(y, s, font, **kw): d.text((W / 2 - d.textlength(s, font=font) / 2, y), s, font=font, **kw)
ctext(94, '안쌤의 기타나무숲 놀이터', fR(19), fill=(235, 222, 196))
ctext(126, '기타 키우기', fB(56), fill='white', stroke_width=4, stroke_fill=(30, 16, 6))
bf, rf = fB(28), fB(24)
bw_, rw = d.textlength('+20', font=bf), d.textlength('전설의 기타까지!', font=rf)
x = W / 2 - (bw_ + 24 + 12 + rw) / 2; y = 222
d.rounded_rectangle((x, y, x + bw_ + 24, y + 42), radius=21, fill=(140, 70, 220))
d.text((x + 12, y + 2), '+20', font=bf, fill='white')
d.text((x + bw_ + 36, y + 6), '전설의 기타까지!', font=rf, fill=(255, 226, 150), stroke_width=2, stroke_fill=(30, 16, 6))
ctext(288, '강화 · 컬렉션 · 배틀', fR(20), fill=(230, 220, 200))
for art, cx, nm, col in arts:   # 기타 아래 '+20 레스폴'·'+20 스트랫' 이름표
    s = f'+20 {nm}'; f = fB(19); tw = d.textlength(s, font=f); y = H - 40
    d.rounded_rectangle((cx - tw / 2 - 14, y, cx + tw / 2 + 14, y + 30), radius=15, fill=(20, 12, 6), outline=col, width=2)
    d.text((cx - tw / 2, y + 2), s, font=f, fill='white')
im.convert('RGB').save(os.path.join(ROOT, 'images/play/gk/share/game.jpg'), 'JPEG', quality=84, optimize=True, progressive=True)
GIMG = f'{SITE}/images/play/gk/share/game.jpg?v={GAME_V}'
open(os.path.join(ROOT, 'play/gk/s/game.html'), 'w', encoding='utf8', newline='\n').write(f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>기타 키우기 | 안쌤의 기타나무숲</title>
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="안쌤의 기타나무숲">
<meta property="og:title" content="기타 키우기 | 안쌤의 기타나무숲">
<meta property="og:description" content="창고에서 찾은 기타를 강화해서 +20 전설의 기타까지! 내 기타랑 붙어 볼래?">
<meta property="og:image" content="{GIMG}">
<meta property="og:image:width" content="{W}"><meta property="og:image:height" content="{H}">
<meta property="og:url" content="{SITE}/play/gk/s/game.html">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=../../guitar.html">
<script>location.replace('../../guitar.html' + location.search + location.hash);</script>
</head><body><p><a href="../../guitar.html">기타 키우기로 가기</a></p></body></html>
''')
gp = os.path.join(ROOT, GAME)   # 게임 페이지 주소를 그대로 보내도 같은 썸네일이 뜨게
g = open(gp, encoding='utf8', newline='').read()
g2 = re.sub(r'<meta property="og:image" content="[^"]*">(?:<meta property="og:image:width"[^>]*><meta property="og:image:height"[^>]*>)?',
            f'<meta property="og:image" content="{GIMG}"><meta property="og:image:width" content="{W}"><meta property="og:image:height" content="{H}">', g, count=1)
if g2 != g: open(gp, 'w', encoding='utf8', newline='').write(g2)
print('만든 수', count, '+ 게임 썸네일')
