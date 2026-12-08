#!/usr/bin/env python3
"""sheets.html — TAB악보 전체 목록 (2026-12-08)

서치 콘솔에 '발견됨 - 현재 색인이 생성되지 않음' 악보 상세가 28곳(12-04 보고서) 남아 있었다.
악보 상세로 가는 링크가 메인에서도 자바스크립트로만 그려져서, 구글이 사이트맵 말고는
링크로 따라갈 길이 없었다. 그래서 공개 악보 전부를 그냥 HTML 링크로 담은 목록 페이지를 만든다
(메인 하단 '악보 전체 목록', 사이트맵에 들어감).

목록은 tab-detail.html 의 SEO_MAP(공개 악보 이름표)에서 읽는다 — gen_sitemap.py 가 채우는 것이라
악보를 공개하거나 곡명·가수를 바꾸면 순서대로 돌린다:
    python3 tools/gen_sitemap.py && python3 tools/gen_sheetlist.py
머리 메뉴·하단은 gen_lessons.py 와 같이 session-gallery.html 에서 가져온다.
"""
import json
import os
import re
import sys
import unicodedata
from html import escape as e

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://ahnssamguitar.com'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_lessons import shell, head  # noqa: E402

STYLES = [('electric', '일렉기타', 'fa-bolt'), ('fingerstyle', '핑거스타일', 'fa-hand'),
          ('acoustic', '통기타', 'fa-guitar'), ('solo', '기타솔로', 'fa-music'),
          ('bass', '베이스', 'fa-wave-square'), ('chord', '코드악보', 'fa-list')]
LV = {1: '입문', 2: '초급', 3: '중급', 4: '중상급', 5: '상급'}

CSS = """
/* ===== TAB악보 전체 목록 (tools/gen_sheetlist.py 가 만든다) ===== */
body { background: #f6faf7; }
.sl-wrap { max-width: 1180px; margin: 0 auto; padding: 28px 20px 60px; }
.sl-hero small { display: block; color: var(--green-mid); font-weight: 800; letter-spacing: .12em; font-size: 12px; }
.sl-hero h1 { font-size: 30px; font-weight: 900; color: var(--text-dark); margin: 4px 0 8px; letter-spacing: -0.02em; }
.sl-hero p { color: var(--text-mid); font-size: 15px; line-height: 1.7; max-width: 760px; word-break: keep-all; }
.sl-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 6px; }
.sl-chips a { padding: 7px 13px; border-radius: 999px; background: #fff; border: 1.5px solid #dbe9e0; font-size: 13px; font-weight: 700; color: var(--text-mid); }
.sl-chips a:hover { background: var(--green-deep); border-color: var(--green-deep); color: #fff; }
.sl-cat { margin: 28px 0 10px; font-size: 19px; font-weight: 900; color: var(--text-dark); display: flex; align-items: center; gap: 8px; scroll-margin-top: 80px; }
.sl-cat i { color: var(--green-mid); }
.sl-cat span { font-size: 13px; font-weight: 700; color: var(--text-light); }
.sl-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 8px; }
.sl-list a { display: block; padding: 11px 14px; background: #fff; border: 1px solid #e3eee7; border-radius: 12px; line-height: 1.45; }
.sl-list a:hover { border-color: var(--green-mid); box-shadow: 0 6px 16px rgba(30,70,45,.08); }
.sl-list b { display: block; font-size: 15px; font-weight: 800; color: var(--text-dark); word-break: keep-all; }
.sl-list em { display: block; font-style: normal; font-size: 13px; color: var(--text-mid); margin-top: 2px; }
.sl-list small { display: block; font-size: 12px; color: var(--text-light); margin-top: 3px; }
@media (max-width: 640px) { .sl-hero h1 { font-size: 24px; } .sl-list { grid-template-columns: 1fr; } }
"""


def seo_map():
    html = open(os.path.join(ROOT, 'tab-detail.html'), encoding='utf-8').read()
    m = json.loads(re.search(r'window\.SEO_MAP=(\{.*?\});</script>', html, re.S).group(1))
    nfc = lambda x: unicodedata.normalize('NFC', x) if isinstance(x, str) else x   # 맥 파일 이름에서 온 제목(NFD)
    return {i: [nfc(x) for x in v] for i, v in m.items()}


def item(i, v):
    title, artist, style, kind, pages, lv, capo, price = v
    meta = [s for s in (f'{pages}쪽' if pages else '', LV.get(lv, ''), f'카포 {capo}프렛' if capo else '',
                        f'{price:,}원' if price else '') if s]
    return (f'<li><a href="/tab-detail.html?id={e(i)}"><b>{e(title)}</b>'
            + (f'<em>{e(artist)}</em>' if artist else '')
            + (f'<small>{" · ".join(meta)}</small>' if meta else '') + '</a></li>')


def main():
    m = seo_map()
    style, header, footer, burger = shell()
    canon = f'{SITE}/sheets.html'
    title = 'TAB악보 전체 목록 | 일렉기타·핑거스타일·통기타·기타솔로·베이스 | 안쌤의 기타나무숲'
    desc = (f'안쌤의 기타나무숲에서 파는 기타 TAB악보 {len(m)}곡 전체 목록. 일렉기타 반주, 핑거스타일 편곡, '
            '통기타 반주, 기타솔로, 베이스까지 종류별로 모았어요. 결제하면 바로 PDF로 받아요.')
    ld = {'@context': 'https://schema.org', '@type': 'ItemList', 'name': '안쌤의 기타 TAB악보 전체 목록',
          'numberOfItems': len(m)}
    extra = (f'    <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n'
             f'    <style>{style}{CSS}</style>\n    <script src="/auth.js?v=2026112701" defer></script>\n</head>\n<body>\n')
    o = [head(title, desc, canon, f'{SITE}/og-image.jpg', extra), header, '<main class="sl-wrap">']
    o.append('<div class="sl-hero"><small>ALL TAB SHEETS</small><h1>TAB악보 전체 목록</h1>'
             f'<p>안쌤이 유튜브 영상으로 연주하고 직접 채보·편곡한 기타 TAB악보 {len(m)}곡을 종류별로 모았어요. '
             '곡을 누르면 악보 소개·난이도·미리보기와 영상이 있는 상세 페이지로 가요. '
             '썸네일과 검색으로 보려면 <a href="/#sheets" style="color:var(--green-deep);font-weight:700">메인의 TAB악보</a>에서 볼 수 있어요.</p></div>')
    used = [s for s in STYLES if any(v[2] == s[0] for v in m.values())]
    o.append('<div class="sl-chips">' + ''.join(
        f'<a href="/sheets.html#s-{k}">{n} {sum(1 for v in m.values() if v[2] == k)}</a>' for k, n, _ in used) + '</div>')
    for k, n, ic in used:
        rows = sorted(((i, v) for i, v in m.items() if v[2] == k), key=lambda x: (x[1][0].lower(), x[1][1]))
        o.append(f'<h2 class="sl-cat" id="s-{k}"><i class="fas {ic}"></i>{n} TAB악보<span>{len(rows)}곡</span></h2>'
                 '<ul class="sl-list">' + ''.join(item(i, v) for i, v in rows) + '</ul>')
    o.append('</main>')
    o.append(footer)
    o.append(f'{burger}\n</body>\n</html>\n')
    with open(os.path.join(ROOT, 'sheets.html'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(o))
    print(f'sheets.html: 악보 {len(m)}곡')


if __name__ == '__main__':
    main()
