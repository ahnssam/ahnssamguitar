#!/usr/bin/env python3
"""악보 공유 카드 만들기 (2026-11-29)

네이버 블로그·카카오톡 링크 카드는 페이지 HTML 에 처음부터 적힌 og 태그만 읽는다.
악보 상세(tab-detail.html?id=…)는 곡 제목을 자바스크립트로 넣어서 카드가 모두
'TAB악보 - 안쌤의 기타나무숲'으로 똑같이 떴다(2026-11-29 사용자 블로그 정리 중).
→ 공개 악보마다 작은 공유 페이지 t/<id 앞 8자리>.html (곡 제목·설명·카드 그림 og,
  누르면 바로 악보 상세로 넘어감, 검색엔 noindex)와 카드 그림 images/og/t/<id8>.jpg 를 만든다.
  주소는 https://ahnssamguitar.com/t/<id8> (GitHub Pages 가 .html 을 붙여 줌).

카드 그림 = 1200×630 '표지': 악보 미리보기를 아주 흐리게 깔고(숫자를 못 읽게) 그 위에
종류 칩 · 곡 제목 · 가수 · 사이트 이름. 처음(같은 날)엔 악보 위쪽을 그대로 잘라 넣었더니
네이버 큰 카드에서 TAB 이 거의 다 읽혀서(사용자: '악보를 거의 다 공개하는 꼴') 바꿨다.

og:url 은 넣지 않는다 — 네이버가 카드를 기억할 때 og:url 로 묶어서, 주소 뒤에 ?v=2 를 붙여 새로 받게 해도 예전 카드가 나올 수 있어서
(2026-11-29 해리포터 카드가 예전 그림으로 남음).

악보를 새로 공개하거나 곡명·가수·종류·미리보기를 바꾸면 다시 돌린다 (Pillow 필요):
    python3 -m venv /tmp/gkv && /tmp/gkv/bin/pip install pillow    # 한 번
    /tmp/gkv/bin/python tools/gen_tabshare.py
카드는 그림에 들어가는 값이 바뀐 악보만 새로 만든다(images/og/t/index.json 에 기억).
비공개가 된 악보의 공유 페이지·카드는 지운다.
"""
import hashlib
import io
import json
import os
import sys
import urllib.parse
import urllib.request

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://ahnssamguitar.com'
SB_URL = 'https://qpcbrqgqylxkgdwoflku.supabase.co'
SB_KEY = 'sb_publishable_5rr-OZ7Sqjk1nXn59R7XnQ_HInATuSV'   # 사이트 페이지에 그대로 있는 공개 키(읽기 전용)
PAGE_DIR = os.path.join(ROOT, 't')
IMG_DIR = os.path.join(ROOT, 'images', 'og', 't')
W, H = 1200, 630
DESIGN = 'cover2'     # 카드 모양을 바꾸면 올린다 → 모두 새로 그림
STYLE_LABEL = {'acoustic': '통기타', 'electric': '일렉기타', 'fingerstyle': '핑거스타일', 'solo': '기타솔로', 'chord': '코드악보', 'bass': '베이스'}
STYLE_COLOR = {'acoustic': (166, 112, 66), 'electric': (52, 148, 72), 'fingerstyle': (196, 140, 10), 'solo': (52, 132, 206),
               'chord': (222, 86, 90), 'bass': (132, 104, 214)}   # 사이트 종류 색 계열(흰 글자가 보이게 조금 진하게)

# 글꼴: 윈도우 맑은 고딕, 맥 Apple SD Gothic Neo(.ttc 안 Bold 6 · Regular 0)
FONT_B, FONT_R, IDX_B, IDX_R = 'C:/Windows/Fonts/malgunbd.ttf', 'C:/Windows/Fonts/malgun.ttf', 0, 0
if not os.path.exists(FONT_B):
    FONT_B = FONT_R = '/System/Library/Fonts/AppleSDGothicNeo.ttc'; IDX_B, IDX_R = 6, 0
fB = lambda n: ImageFont.truetype(FONT_B, n, index=IDX_B)
fR = lambda n: ImageFont.truetype(FONT_R, n, index=IDX_R)


def esc(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;'))


def sheets():
    req = urllib.request.Request(
        SB_URL + '/rest/v1/sheets?select=id,title,artist,style,kind,pages,difficulty,price,preview_path&published=eq.true',
        headers={'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def kind_label(s):
    if s.get('style') == 'chord':
        return '코드악보'
    if s.get('style') == 'bass':
        return '베이스 TAB악보'
    return (STYLE_LABEL.get(s.get('style')) or '기타') + ' TAB악보'


def who_of(s):
    return '안쌤 자작곡' if s.get('kind') == 'original' else (s.get('artist') or '')


def wrap(d, text, font, maxw):
    """글자 폭에 맞춰 줄 나누기 — 띄어쓰기에서 먼저, 안 되면 글자 단위"""
    lines, cur = [], ''
    for word in text.split(' '):
        t = (cur + ' ' + word).strip()
        if d.textlength(t, font=font) <= maxw:
            cur = t; continue
        if cur:
            lines.append(cur)
        cur = ''
        for ch in word:
            if d.textlength(cur + ch, font=font) <= maxw: cur += ch
            else: lines.append(cur); cur = ch
    if cur:
        lines.append(cur)
    return lines


MARK = None


def mark():
    global MARK
    if MARK is None:
        m = Image.open(os.path.join(ROOT, 'images', 'cover-mark.webp')).convert('RGBA')
        h = 64; MARK = m.resize((round(m.width * h / m.height), h), Image.LANCZOS)
    return MARK


def card(s, out):
    url = SB_URL + '/storage/v1/object/public/sheet-previews/' + urllib.parse.quote(s['preview_path'])
    with urllib.request.urlopen(url, timeout=30) as r:
        pv = Image.open(io.BytesIO(r.read())).convert('RGB')
    # 바탕: 미리보기를 꽉 채워 깔고 아주 흐리게 + 밝게 → 악보 느낌만, 숫자·음표는 못 읽음
    sc = max(W / pv.width, H / pv.height)
    bg = pv.resize((round(pv.width * sc), round(pv.height * sc)), Image.LANCZOS)
    bg = bg.crop(((bg.width - W) // 2, 0, (bg.width - W) // 2 + W, H)).filter(ImageFilter.GaussianBlur(9))
    bg = Image.blend(bg, Image.new('RGB', (W, H), (244, 249, 246)), 0.72)
    d = ImageDraw.Draw(bg)
    col = STYLE_COLOR.get(s.get('style'), (42, 107, 74))
    # 종류 칩
    chip = kind_label(s)
    cf = fB(34); cw = d.textlength(chip, font=cf)
    cx, cy = (W - cw) / 2 - 26, 96
    d.rounded_rectangle((cx, cy, cx + cw + 52, cy + 62), radius=31, fill=col)
    d.text((cx + 26, cy + 9), chip, font=cf, fill='white')
    # 곡 제목: 두 줄 안에 들어가는 가장 큰 글자
    title = s['title']
    for size in range(84, 46, -4):
        tf = fB(size); lines = wrap(d, title, tf, 1040)
        if len(lines) <= 2: break
    lines = lines[:2]
    y = 196 if len(lines) == 2 else 236
    for L in lines:
        d.text(((W - d.textlength(L, font=tf)) / 2, y), L, font=tf, fill=(24, 52, 38))
        y += tf.size + 14
    who = who_of(s)
    if who:
        af = fR(38)
        a = wrap(d, who, af, 1000)[0]
        d.text(((W - d.textlength(a, font=af)) / 2, y + 12), a, font=af, fill=(62, 92, 76))
    # 아래: 나무 마크 + 사이트 이름
    m = mark(); sf = fB(30); st = '안쌤의 기타나무숲'
    tw = m.width + 14 + d.textlength(st, font=sf)
    x0 = (W - tw) / 2
    bg.paste(m, (round(x0), H - 108), m)
    d.text((x0 + m.width + 14, H - 96), st, font=sf, fill=(42, 107, 74))
    bg.save(out, 'JPEG', quality=86, optimize=True, progressive=True)


def page(s, k8, img_v):
    kind = kind_label(s)
    who = who_of(s)
    title = f"{s['title']} {kind}"
    info = [who,
            f"{s['pages']}쪽" if s.get('pages') else '',
            f"난이도 {s['difficulty']}/5" if s.get('difficulty') else '',
            f"{int(s['price']):,}원" if s.get('price') else '',
            '결제 즉시 PDF 내려받기']
    desc = ' · '.join(x for x in info if x)
    detail = f"../tab-detail.html?id={s['id']}"
    return f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}{' - ' + esc(who) if who else ''} | 안쌤의 기타나무숲</title>
<meta name="robots" content="noindex">
<meta name="description" content="{esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="안쌤의 기타나무숲">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{SITE}/images/og/t/{k8}.jpg?v={img_v}">
<meta property="og:image:width" content="{W}"><meta property="og:image:height" content="{H}">
<meta property="og:image:type" content="image/jpeg">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url={detail}">
<script>location.replace({json.dumps(detail)} + location.hash);</script>
</head><body><p><a href="{detail}">{esc(title)} 악보 보러 가기</a></p></body></html>
'''


def main():
    rows = sheets()
    keys = {}
    for s in rows:
        k = s['id'][:8]
        if k in keys:
            sys.exit(f'앞 8자리가 겹침: {k} ({keys[k]} / {s["id"]}) — 자릿수를 늘려야 함')
        keys[k] = s['id']
    os.makedirs(PAGE_DIR, exist_ok=True)
    os.makedirs(IMG_DIR, exist_ok=True)
    idx_path = os.path.join(IMG_DIR, 'index.json')
    try:
        idx = json.load(open(idx_path, encoding='utf-8'))
    except FileNotFoundError:
        idx = {}
    made = 0
    for s in rows:
        k8 = s['id'][:8]
        # 그림에 들어가는 값이 바뀌었을 때만 새로 그림 (?v= 도 이 값에서)
        sig = hashlib.sha1(json.dumps([DESIGN, s.get('preview_path'), s['title'], who_of(s), s.get('style')],
                                      ensure_ascii=False).encode()).hexdigest()[:10]
        jpg = os.path.join(IMG_DIR, k8 + '.jpg')
        if s.get('preview_path') and (idx.get(k8) != sig or not os.path.exists(jpg)):
            card(s, jpg)
            idx[k8] = sig
            made += 1
        with open(os.path.join(PAGE_DIR, k8 + '.html'), 'w', encoding='utf-8') as f:
            f.write(page(s, k8, idx.get(k8, '1')))
    # 비공개가 된 악보 정리
    gone = 0
    for fn in os.listdir(PAGE_DIR):
        if fn.endswith('.html') and fn[:-5] not in keys:
            os.remove(os.path.join(PAGE_DIR, fn)); gone += 1
    for fn in os.listdir(IMG_DIR):
        if fn.endswith('.jpg') and fn[:-4] not in keys:
            os.remove(os.path.join(IMG_DIR, fn)); idx.pop(fn[:-4], None)
    with open(idx_path, 'w', encoding='utf-8') as f:
        json.dump(dict(sorted(idx.items())), f, ensure_ascii=False, indent=0)
    print(f'공유 페이지 {len(rows)}개 (t/), 카드 그림 새로 {made}장, 지움 {gone}개')


if __name__ == '__main__':
    main()
