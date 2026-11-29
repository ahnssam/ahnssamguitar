#!/usr/bin/env python3
"""악보 공유 카드 만들기 (2026-11-29)

네이버 블로그·카카오톡 링크 카드는 페이지 HTML 에 처음부터 적힌 og 태그만 읽는다.
악보 상세(tab-detail.html?id=…)는 곡 제목을 자바스크립트로 넣어서 카드가 모두
'TAB악보 - 안쌤의 기타나무숲'으로 똑같이 떴다(2026-11-29 사용자 블로그 정리 중).
→ 공개 악보마다 작은 공유 페이지 t/<id 앞 8자리>.html (곡 제목·설명·미리보기 썸네일 og,
  누르면 바로 악보 상세로 넘어감, 검색엔 noindex)와 썸네일 images/og/t/<id8>.jpg 를 만든다.
  주소는 https://ahnssamguitar.com/t/<id8> (GitHub Pages 가 .html 을 붙여 줌).

악보를 새로 공개하거나 곡명·가수·값·미리보기를 바꾸면 다시 돌린다 (Pillow 필요):
    python3 -m venv /tmp/gkv && /tmp/gkv/bin/pip install pillow    # 한 번
    /tmp/gkv/bin/python tools/gen_tabshare.py
썸네일은 미리보기 파일 이름이 바뀐 악보만 새로 만든다(images/og/t/index.json 에 기억).
비공개가 된 악보의 공유 페이지·썸네일은 지운다.
"""
import io
import json
import os
import sys
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://ahnssamguitar.com'
SB_URL = 'https://qpcbrqgqylxkgdwoflku.supabase.co'
SB_KEY = 'sb_publishable_5rr-OZ7Sqjk1nXn59R7XnQ_HInATuSV'   # 사이트 페이지에 그대로 있는 공개 키(읽기 전용)
PAGE_DIR = os.path.join(ROOT, 't')
IMG_DIR = os.path.join(ROOT, 'images', 'og', 't')
SIZE = 600            # 정사각 썸네일 (네이버 카드 왼쪽 칸·카톡 모두 정사각으로 잘 보임)
STYLE_LABEL = {'acoustic': '통기타', 'electric': '일렉기타', 'fingerstyle': '핑거스타일', 'solo': '기타솔로', 'chord': '코드악보', 'bass': '베이스'}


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


def thumb(preview_path, out):
    url = SB_URL + '/storage/v1/object/public/sheet-previews/' + urllib.parse.quote(preview_path)
    with urllib.request.urlopen(url, timeout=30) as r:
        im = Image.open(io.BytesIO(r.read())).convert('RGB')
    w, h = im.size
    # 미리보기 = 1쪽 위쪽. 양옆 여백을 조금 잘라(악보 폭의 92%) 제목·첫 줄이 크게 보이는 정사각
    cw = int(w * 0.92)
    x0 = (w - cw) // 2
    crop = im.crop((x0, 0, x0 + cw, min(h, cw)))
    if crop.size[1] < cw:   # 미리보기가 정사각보다 낮으면 흰 바탕으로 채움
        bg = Image.new('RGB', (cw, cw), 'white'); bg.paste(crop, (0, 0)); crop = bg
    crop = crop.resize((SIZE, SIZE), Image.LANCZOS)
    crop.save(out, 'JPEG', quality=82, optimize=True, progressive=True)


def page(s, k8, img_v):
    kind = kind_label(s)
    who = '안쌤 자작곡' if s.get('kind') == 'original' else (s.get('artist') or '')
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
<meta property="og:image:width" content="{SIZE}"><meta property="og:image:height" content="{SIZE}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:url" content="{SITE}/t/{k8}">
<meta name="twitter:card" content="summary">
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
        pv = s.get('preview_path') or ''
        jpg = os.path.join(IMG_DIR, k8 + '.jpg')
        if pv and (idx.get(k8) != pv or not os.path.exists(jpg)):
            thumb(pv, jpg)
            idx[k8] = pv
            made += 1
        # 그림 주소 ?v= — 미리보기 파일 이름 끝(올린 시각)이라, 미리보기를 바꾸면 카드 그림도 새로 받는다
        v = urllib.parse.quote(os.path.splitext(idx.get(k8, ''))[0].rsplit('-', 1)[-1] or '1')
        with open(os.path.join(PAGE_DIR, k8 + '.html'), 'w', encoding='utf-8') as f:
            f.write(page(s, k8, v))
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
    print(f'공유 페이지 {len(rows)}개 (t/), 썸네일 새로 {made}장, 지움 {gone}개')


if __name__ == '__main__':
    main()
