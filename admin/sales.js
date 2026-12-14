/* admin/sales.js — 악보관리 첫 화면의 판매 탭 (2026-11-26 사용자)
   "판매가 되기 시작했으니 얼마나 팔렸는지 볼 수 있게 — 풀스코어처럼 주문 관리, 마케팅 분석, 정산 관리(일·주·월·연, 처음엔 월)"
   탭: 주문 관리 · 정산 관리 · 마케팅 분석 · 악보 관리(예전 목록). 악보관리를 열면 주문 관리부터 보인다(주소 #orders · #settle · #mkt · #sheets).
   - 주문·정산은 sheet_orders 를 바로 읽는다(운영 계정은 RLS 로 다 읽음). 회원 이메일은 sheet_admin_buyers(), 조회·장바구니 숫자는
     sheet_admin_traffic() — 둘 다 db/sheet_shop_admin.sql. 함수가 아직 없으면 닉네임만 / '적용 전' 안내.
   - 매출 = 손님이 낸 금액(부가세 포함). 여러 악보 주문(반주 + 솔로·장바구니)은 정가 비율로 나눠 악보마다 매출을 잡는다(음저협 정산과 같은 규칙).
   - 결제 수수료·음저협 사용료·남는 돈은 '추정'. 수수료율은 화면에서 고치면 이 브라우저에 기억한다.
   - 숫자는 화면에만 — 이 저장소(공개)에는 판매 숫자를 넣지 않는다.
   sheets.html 이 운영 계정 확인 뒤 window.adminSales.start(sb, { edit }) 를 부른다. */
(function () {
    'use strict';
    const ADMIN_EMAIL = 'steveq2568@gmail.com';
    const STYLE = { acoustic: ['통기타', '#cf9a68'], electric: ['일렉기타', '#42a854'], fingerstyle: ['핑거스타일', '#eaac14'], solo: ['기타솔로', '#52a6f2'],
        chord: ['코드악보', '#f06a6e'], bass: ['베이스', '#a98cf2'], other: ['악보', '#8a9a90'] };
    const TRACK_FROM = '2026-11-26';   // 조회(상세 페이지 연 수)·장바구니를 세기 시작한 날
    const LIST_FROM = '2026-10-01';    // 정산 관리 막대·표·달 칩은 이 달부터 (2026-12-14 사용자: '26년 10월 전까지는 어차피 기록도 없으니까 리스트에서 빼')
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const won = n => Math.round(Number(n) || 0).toLocaleString() + '원';
    const num = n => (Number(n) || 0).toLocaleString();
    const pct = (a, b) => b ? (Math.round(a / b * 1000) / 10) + '%' : '–';
    const KST = 9 * 3600e3;
    const kday = t => new Date(Date.parse(t) + KST).toISOString().slice(0, 10);
    const today = () => new Date(Date.now() + KST).toISOString().slice(0, 10);
    const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    // 한 주 = 일요일 ~ 토요일 (2026-12-02 사용자: 달력을 '일 월 화 수 …'로 — 예전엔 월~일)
    const weekStart = d => addDays(d, -new Date(d + 'T00:00:00Z').getUTCDay());
    const WD = ['일', '월', '화', '수', '목', '금', '토'];
    const mmdd = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    const store = { get(k, v) { try { const x = localStorage.getItem('admin.' + k); return x == null ? v : JSON.parse(x); } catch (e) { return v; } },
        set(k, v) { try { localStorage.setItem('admin.' + k, JSON.stringify(v)); } catch (e) {} } };

    let sb = null, tab = 'orders', loaded = false, loading = null;
    let SH = {};       // 악보 id → { title, artist, style, kind, price, komca_code, published }
    let O = [];        // 주문 (새것이 위)
    let BUY = {};      // 회원 id → { email, nickname }
    let REL = {};      // 악보 id → '새로 나온 악보' 날짜(data/sheet-released.json, 메인과 같음)
    let buyersFn = true, traffic = null, trafficFn = true, backfilled = false;
    const ST = {
        o: { period: '30d', from: '', to: '', status: 'paid', who: 'all', test: false, q: '', page: 1, open: null, odd: false },
        s: { unit: 'month', test: false, sel: null, fee: store.get('feeRate', 3.74), ym: null, yy: null, view: null },
        c: { ym: today().slice(0, 7), sel: today() },   // 주문 관리 달력: 보는 달 · 고른 날
        m: { period: '30d', from: '', to: '', all: false, sort: 'orders', dir: -1, grp: store.get('mktGrp', 'style'), cat: '' },
    };

    // ---------- 모양 ----------
    function css() {
        if ($('sl-css')) return;
        const st = document.createElement('style');
        st.id = 'sl-css';
        st.textContent = `
.mtabs{display:flex;gap:4px;margin:22px 0 0;border-bottom:2px solid var(--line);overflow-x:auto}
.mtabs button{border:0;background:none;font:inherit;font-size:15px;font-weight:700;color:#8a8a8a;padding:11px 16px 10px;border-bottom:3px solid transparent;margin-bottom:-2px;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:7px}
.mtabs button:hover{color:var(--ink)}.mtabs button.on{color:var(--green);border-bottom-color:var(--green)}
.mtabs button i{font-size:13px}
.sl-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0 6px}
.sl-sum.s3{grid-template-columns:repeat(3,1fr)}
.sl-mos{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;margin:16px 0 0}.sl-mos+.sl-sum{margin-top:7px}
.sl-mos button{border:1px solid var(--line);background:#fff;border-radius:7px;padding:3px 10px;font:inherit;font-size:12.5px;font-weight:700;color:var(--sub);cursor:pointer;font-variant-numeric:tabular-nums}
.sl-mos button:hover{border-color:var(--green);color:var(--green)}.sl-mos button.on{background:var(--green);border-color:var(--green);color:#fff}
.sl-card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:13px 15px}
.sl-card small{display:block;color:var(--sub);font-size:12.5px}.sl-card b{display:block;font-size:21px;font-weight:900;color:var(--ink);margin-top:2px;white-space:nowrap}
.sl-card em{font-style:normal;font-size:12px;color:var(--sub)}
.sl-card.hi{border-color:#bfe3cc;background:#f3faf6}.sl-card.hi b{color:var(--green)}
.sl-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:16px 0 10px}
.sl-bar .lbl{font-size:12.5px;color:var(--sub)}
.sl-bar input[type=date]{height:32px;border:1px solid var(--line);border-radius:8px;padding:0 8px;font:inherit;font-size:13px;background:#fff}
.sl-bar input[type=search]{height:34px;border:1px solid var(--line);border-radius:17px;padding:0 14px;width:230px;background:#fff}
.sl-bar label.ck{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:#555;cursor:pointer}
.sl-bar .sp{flex:1}
.sl-tw{overflow-x:auto;scroll-margin-top:48px;background:#fff;border:1px solid var(--line);border-radius:12px}
table.sl{width:100%;border-collapse:collapse;font-size:13.5px}
.sl th{text-align:left;font-size:12.5px;color:var(--sub);font-weight:500;padding:10px 12px;border-bottom:1px solid var(--line);background:#fafafa;white-space:nowrap}
.sl th.r,.sl td.r{text-align:right}
.sl td{padding:10px 12px;border-bottom:1px solid #f0f0f0;vertical-align:top}
.sl tr:last-child td{border-bottom:0}
.sl tr.clk{cursor:pointer}.sl tr.clk:hover td{background:#fafcfb}
.sl tr.sel td{background:#f1f8f4}
.sl .when{white-space:nowrap}.sl .when small{display:block;color:var(--sub);font-size:11.5px}
.sl .oid{font-family:ui-monospace,Menlo,monospace;font-size:11.5px;color:#777;white-space:nowrap}
.sl .it{display:flex;align-items:center;gap:6px;line-height:1.4;margin:1px 0}
.sl .it i{width:8px;height:8px;border-radius:50%;background:var(--c);flex:none}
.sl .it .rd{color:#b0b0b0;font-size:11px;white-space:nowrap}.sl .it a{font-weight:700}.sl .it a:hover{text-decoration:underline}.sl .it small{color:var(--sub);font-size:11.5px;white-space:nowrap}
.sl .who b{display:block}.sl .who small{display:block;color:var(--sub);font-size:12px;word-break:break-all}
.sl .amt{font-weight:800;white-space:nowrap}
.sl .pm{white-space:nowrap}.sl .pm small{display:block;color:var(--sub);font-size:12px}
.tg{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:9px;background:#eef1ef;color:#666;white-space:nowrap;margin:1px 2px 1px 0}
.tg.paid{background:#e6f5ec;color:#1f8a52}.tg.pending{background:#f1f1f1;color:#888}.tg.failed,.tg.canceled{background:#fdecea;color:#c0392b}
.tg.new{background:#e5484d;color:#fff}.tg.test{background:#fff3d6;color:#8a6200}.tg.guest{background:#eef2f8;color:#3b5b8c}.tg.adm{background:#f3ecff;color:#6b47b8}
.sl .more td{background:#fbfcfb;font-size:12.5px;color:#555}
.sl .more a{color:var(--green);font-weight:700}
.sl-empty{padding:40px;text-align:center;color:var(--sub)}
.sl-note{font-size:12px;color:var(--sub);margin:10px 2px;line-height:1.6}
.sl-note.warn{color:#8a5a00;background:#fff4e0;border-radius:10px;padding:9px 12px}
.sl-chart{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px 14px 8px;margin-bottom:12px}
.sl-chart h4{font-size:13.5px;font-weight:700;margin:0 0 8px;display:flex;gap:10px;align-items:center}
.sl-chart h4 small{color:var(--sub);font-weight:500;font-size:12px}
.sl-chart svg{display:block;width:100%;height:auto;overflow:visible}
.sl-chart .lg{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#666;font-weight:500}.sl-chart .lg i{width:10px;height:10px;border-radius:3px;background:var(--c)}
.sl-two{display:grid;grid-template-columns:1.4fr 1fr;gap:12px;margin-top:12px}.sl-two>*{min-width:0}.sl td:first-child{white-space:nowrap}
.sl-box{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.sl-box h4{font-size:14px;font-weight:800;margin:0 0 10px}.sl-box h4 small{color:var(--sub);font-weight:500;font-size:12px;margin-left:6px}
.sl-rk{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #f3f3f3;font-size:13px}
.sl-rk:last-child{border-bottom:0}.sl-rk .n{width:20px;color:var(--sub);font-weight:700;text-align:right}
.sl-rk .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sl-rk .t small{color:var(--sub);margin-left:5px}
.sl-rk .v{font-weight:700;white-space:nowrap}.sl-rk .v small{color:var(--sub);font-weight:500;margin-left:4px}
.sl-kv{display:flex;justify-content:space-between;font-size:13px;padding:4px 0;color:#555}.sl-kv b{color:var(--ink)}
.sl-fee{width:60px;height:28px;border:1px solid var(--line);border-radius:6px;text-align:right;padding:0 6px;font:inherit;font-size:13px}
.sl th button.so{border:0;background:none;font:inherit;color:inherit;cursor:pointer;padding:0;white-space:nowrap}
.sl th button.so.on{color:var(--green);font-weight:800}
.sl .bar{height:6px;border-radius:3px;background:#e6f2ea;margin-top:4px;overflow:hidden}.sl .bar span{display:block;height:100%;background:var(--green-2)}
.bang{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;background:#e5484d;color:#fff;font-size:11px;font-weight:900;line-height:1;flex:0 0 auto}
.oddbtn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--line);border-radius:16px;background:#fff;font:inherit;font-size:13px;color:#666;cursor:pointer;white-space:nowrap}
.oddbtn:hover{color:var(--ink)}.oddbtn.on{background:#f4f4f4}.oddbtn i{font-size:11px}
.sl-cat{margin:12px 0}.sl-cat h4{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;font-size:14px;font-weight:800;margin:0 0 8px}.sl-cat h4 small{color:var(--sub);font-weight:500;font-size:12px}
.sl .cdot{display:inline-flex;align-items:center;gap:7px;font-weight:700;white-space:nowrap}.sl .cdot i{width:9px;height:9px;border-radius:50%;background:var(--c);flex:none}
.sl .share{display:flex;align-items:center;gap:6px;justify-content:flex-end}.sl .share .bar{width:70px;margin:0}.sl .share small{color:var(--sub);font-size:11.5px;min-width:34px;text-align:right}
.catf{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px 0 12px;border-radius:14px;background:#eaf5ee;color:var(--green);font-size:12.5px;font-weight:700;border:0;cursor:pointer}.catf i{font-size:11px}
.sl-bar .seg{max-width:100%;overflow-x:auto;scrollbar-width:none}.sl-bar .seg::-webkit-scrollbar{display:none}
.sl-calrow{display:grid;grid-template-columns:286px minmax(0,1fr);gap:10px 12px;margin:12px 0 4px;align-items:start}
.sl-calrow.od{margin-top:18px;grid-template-rows:auto 1fr;grid-template-areas:"cal sum" "cal det";align-items:stretch}
.sl-calrow.od>.cal{grid-area:cal}.sl-calrow.od>.sl-sum{grid-area:sum;margin:0}.sl-calrow.od>.cal-d{grid-area:det}
.sl-calrow.od .sl-card{padding:11px 14px}.sl-calrow.od .sl-card b{font-size:19px}
.sl-calrow.sc{margin:0 0 12px;align-items:stretch}.sl-calrow>.sl-chart{margin:0;display:flex;flex-direction:column}.sl-calrow>.sl-chart svg{margin:auto 0}
.cal{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 10px 9px;min-width:0}
.cal-h{display:flex;align-items:center;gap:8px;margin-bottom:5px}
.cal-h b{flex:1;text-align:center;font-size:14px;font-weight:800}
.cal-h button{width:26px;height:26px;border:1px solid var(--line);border-radius:8px;background:#fff;color:#555;cursor:pointer;font-size:12px}
.cal-h button:hover:not(:disabled){border-color:var(--green);color:var(--green)}.cal-h button:disabled{opacity:.3;cursor:default}
.cal-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px}
.cal-g .wd{font-size:11px;color:var(--sub);text-align:center;padding-bottom:2px}.cal-g .wd.sat{color:#3b6fb6}.cal-g .wd.sun{color:#d94141}
.cal-y{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.cd,.cm{border:0;border-radius:8px;background:none;font:inherit;color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;line-height:1.2;min-width:0}
.cd{height:33px}.cm{height:50px}
button.cd,button.cm{cursor:pointer}button.cd:hover,button.cm:hover{background:#e7f2eb}
.cd b,.cm b{font-size:12.5px;font-weight:600}
.cd small,.cm small{font-size:9.5px;font-weight:800;color:var(--green);white-space:nowrap;letter-spacing:-.3px}
.cd.sat b{color:#3b6fb6}.cd.sun b{color:#d94141}
.cd.has,.cm.has{background:#f0f7f2}
.cd.out{opacity:.4}
.cd.fut,.cm.fut{cursor:default}.cd.fut b,.cm.fut b{color:#cfcfcf}
.cd.tod,.cm.tod{box-shadow:inset 0 0 0 1.5px var(--green)}
.cd.rng,.cm.rng{background:#bddfc9}.cd.rng.out{opacity:.65}.cd.fut.rng,.cm.fut.rng{background:#ebf5ee}.cd.fut.rng b,.cm.fut.rng b{color:#b5c9bc}
.cd.sel,.cm.sel{background:var(--green)}.cd.sel b,.cd.sel small{color:#fff}
.cal-f{display:flex;align-items:baseline;gap:8px;margin-top:7px;padding-top:7px;border-top:1px solid #f0f0f0;font-size:12px;color:var(--sub)}
.cal-f b{margin-left:auto;color:var(--ink);font-size:14px;font-weight:900;white-space:nowrap}.cal-f span{white-space:nowrap}
.cal-tip{font-size:11px;color:#a0a0a0;margin-top:3px}
.cal-d{padding:12px 16px}.cal-d h4{display:flex;align-items:center;gap:8px;margin-bottom:4px}.cal-d .tg{margin:0}
.cal-d .cal-go{margin-left:auto;padding:5px 11px;font-size:12.5px;font-weight:700}
.cal-d .cal-big{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 12px;margin:0 0 6px}.cal-d .cal-big b{font-size:24px;font-weight:900;color:var(--green);line-height:1.3}.cal-d .cal-big span{font-size:12.5px;color:var(--sub)}
.cal-d .sl-rk{padding:5px 0}.cal-more{font-size:12px;color:var(--sub);padding-top:5px}
@media (max-width:760px){.sl-calrow,.sl-calrow.sc{grid-template-columns:minmax(0,1fr)}.sl-calrow.od{grid-template-rows:auto;grid-template-areas:"sum" "cal" "det"}table.sl{min-width:660px}.mtabs button{padding:10px 11px 9px;font-size:14px}.sl-sum{grid-template-columns:1fr 1fr}.sl-sum.s3{grid-template-columns:1fr 1fr}.sl-sum.s3>.hi{grid-column:1/-1;order:-1}.sl-two{grid-template-columns:1fr}.sl-bar input[type=search]{width:100%}.sl-card b{font-size:18px}}`;
        document.head.appendChild(st);
    }

    // ---------- 데이터 ----------
    function load(force) {
        if (loading && !force) return loading;
        loading = (async () => {
            const [sr, or] = await Promise.all([
                sb.from('sheets').select('id, title, artist, style, genre, kind, price, song_key, komca_code, published, updated_at'),
                sb.from('sheet_orders').select('*').order('created_at', { ascending: false }).limit(5000),
                fetch('../data/sheet-released.json?v=2026111802').then(r => r.ok ? r.json() : {}).then(j => { REL = (j && j.d) || {}; }).catch(() => {}),
            ]);
            if (or.error) throw or.error;
            SH = {}; (sr.data || []).forEach(s => { SH[s.id] = s; });
            O = (or.data || []).map(o => Object.assign(o, {
                ids: Array.isArray(o.sheet_ids) && o.sheet_ids.length ? o.sheet_ids : [o.sheet_id],
                at: o.approved_at || o.created_at,
            }));
            O.forEach(o => { o.day = kday(o.created_at); o.pday = kday(o.at); });
            await Promise.all([loadBuyers(), pullSeen()]);
            loaded = true;
            bang();
            backfill();
        })();
        return loading;
    }
    async function loadBuyers() {
        const ids = [...new Set(O.filter(o => o.user_id).map(o => o.user_id))];
        if (!ids.length) return;
        if (buyersFn) {
            const { data, error } = await sb.rpc('sheet_admin_buyers', { p_ids: ids });
            if (!error) { BUY = {}; (data || []).forEach(b => { BUY[b.id] = b; }); return; }
            buyersFn = false;
        }
        const { data } = await sb.from('profiles').select('id, nickname').in('id', ids);   // 함수 적용 전: 닉네임만
        BUY = {}; (data || []).forEach(b => { BUY[b.id] = { nickname: b.nickname }; });
    }
    // 예전 주문의 결제 방법(카카오페이·신한카드 …) 채우기 — toss-confirm 이 토스에서 다시 읽는다. 한 번만
    async function backfill() {
        if (backfilled) return;
        backfilled = true;
        const need = O.some(o => o.status === 'paid' && !o.is_test && o.payment_key && 'pay_detail' in o && !o.pay_detail);
        if (!need) return;
        try {
            const { data } = await sb.functions.invoke('toss-confirm', { body: { backfill: true } });
            if (data && data.filled > 0) { await load(true); render(); }
        } catch (e) {}
    }
    async function loadTraffic(from, to) {
        if (!trafficFn) return null;
        const { data, error } = await sb.rpc('sheet_admin_traffic', { p_from: from, p_to: to });
        if (error) { trafficFn = false; return null; }
        return data || [];
    }

    // 주문 하나를 악보마다 나눈 매출 (정가 비율, 나머지는 첫 악보) — 음저협 정산(sheet_sales_report)과 같은 규칙
    function split(o) {
        const ps = o.ids.map(id => (SH[id] && SH[id].price) || 0), tot = ps.reduce((a, b) => a + b, 0);
        const sh = o.ids.map((id, i) => ({ id, rev: tot ? Math.floor(o.amount * ps[i] / tot) : (i ? 0 : o.amount) }));
        const rest = o.amount - sh.reduce((a, x) => a + x.rev, 0);
        if (sh[0]) sh[0].rev += rest;
        return sh;
    }
    const isAdminBuyer = o => o.user_id && BUY[o.user_id] && String(BUY[o.user_id].email || '').toLowerCase() === ADMIN_EMAIL;
    // 결제 대기·실패는 접어 두고, 새로 생기면 빨간 느낌표 (2026-11-26 사용자: '결제 실패, 대기 둘 다 접어놔. 이중에 뭐가 올라가면
    //   빨간 느낌표 띄우고 내가 확인하면 느낌표 없어지는 식으로'). 확인 = 접힌 칸을 열어 본 것.
    //   운영 계정이 만든 주문·테스트 결제는 세지 않는다.
    //   2026-11-30 사용자('환불해 줬는데 그 취소 알림을 폰에서도 이 컴에서도 저 컴에서도 봤다 — 너무 좀 그런데?'):
    //   ① 우리가 환불한 주문(취소 + fail_code 'REFUNDED')은 알림을 안 띄운다(목록 '실패·취소'엔 '환불'로 그대로 보임).
    //   ② 본 때를 계정에 저장(로그인 계정 정보 user_metadata.admin_odd_seen) — 한 기기에서 열어 보면 다른 기기에서도 없어진다.
    //      이 브라우저(admin.oddSeen)에도 같이 기억하고, 둘 중 늦은 쪽을 쓴다.
    const isOdd = o => (o.status === 'pending' || o.status === 'failed' || o.status === 'canceled') && !o.is_test
        && !isAdminBuyer(o) && String(o.guest_email || '').toLowerCase() !== ADMIN_EMAIL;
    const isRefund = o => o.status === 'canceled' && o.fail_code === 'REFUNDED';
    const isAlert = o => isOdd(o) && !isRefund(o);
    let oddSeen = +store.get('oddSeen', 0) || 0, oddPrev = oddSeen;   // oddPrev: 열어 본 그때 'NEW' 꼬리표를 붙일 기준
    let oddCloud = 0;    // 계정에 저장된 본 때
    const newOdd = () => O.filter(o => isAlert(o) && Date.parse(o.created_at) > oddSeen);
    async function pullSeen() {   // 계정에 저장된 본 때 읽기 (다른 기기에서 본 것)
        try {
            const { data } = await sb.auth.getUser();
            const v = +((data && data.user && data.user.user_metadata) || {}).admin_odd_seen || 0;
            oddCloud = v;
            if (v > oddSeen) { oddSeen = v; if (!ST.o.odd) oddPrev = v; store.set('oddSeen', v); return true; }
        } catch (e) {}
        return false;
    }
    function pushSeen() {   // 본 때를 계정에 (바뀌었을 때만)
        if (oddSeen <= oddCloud) return;
        const v = oddSeen; oddCloud = v;
        sb.auth.updateUser({ data: { admin_odd_seen: v } }).then(r => { if (r && r.error) oddCloud = 0; }, () => { oddCloud = 0; });
    }
    function bang() {   // 주문 관리 탭의 빨간 느낌표
        const b = document.querySelector('#mtabs [data-t="orders"]'); if (!b) return;
        const n = loaded ? newOdd().length : 0, cur = b.querySelector('.bang');
        if (n && !cur) b.insertAdjacentHTML('beforeend', `<span class="bang" title="새 결제 대기·실패 ${n}건">!</span>`);
        else if (!n && cur) cur.remove();
        else if (cur) cur.title = `새 결제 대기·실패 ${n}건`;
    }
    function seeOdd() {   // 접힌 칸을 열었다 = 확인함. 기기 시계가 아니라 지금 있는 대기·실패 주문의 서버 시각(가장 늦은 것)까지 본 것으로
        oddPrev = oddSeen;
        oddSeen = O.reduce((m, o) => isAlert(o) ? Math.max(m, Date.parse(o.created_at)) : m, oddSeen);
        store.set('oddSeen', oddSeen); bang(); pushSeen();
    }
    const paidOf = test => O.filter(o => o.status === 'paid' && (test || !o.is_test));
    const sheetName = id => (SH[id] && SH[id].title) || '(지운 악보)';
    const styleOf = id => STYLE[(SH[id] && SH[id].style)] || STYLE.other;
    const itemHtml = id => { const s = styleOf(id); return `<div class="it" style="--c:${s[1]}"><i></i><a href="/tab-detail.html?id=${encodeURIComponent(id)}" target="_blank" rel="noopener">${esc(sheetName(id))}</a><small>${esc(s[0])}</small></div>`; };

    // 기간: 오늘 · 7일 · 30일 · 이번 달 · 지난달 · 올해 · 전체 · 직접
    const PERIODS = [['today', '오늘'], ['7d', '7일'], ['30d', '30일'], ['month', '이번 달'], ['lastmonth', '지난달'], ['year', '올해'], ['all', '전체']];
    function rangeOf(p) {
        const t = today(), m1 = t.slice(0, 8) + '01';
        switch (p.period) {
            case 'today': return [t, t];
            case '7d': return [addDays(t, -6), t];
            case '30d': return [addDays(t, -29), t];
            case 'month': return [m1, t];
            case 'lastmonth': { const lm = addDays(m1, -1); return [lm.slice(0, 8) + '01', lm]; }
            case 'year': return [t.slice(0, 4) + '-01-01', t];
            case 'custom': return [p.from || '2026-01-01', p.to || t];
            default: return ['2000-01-01', t];
        }
    }
    const periodSeg = (key, cur) => `<div class="seg" data-pseg="${key}">${PERIODS.map(([k, n]) => `<button data-p="${k}"${cur.period === k ? ' class="on"' : ''}>${n}</button>`).join('')}<button data-p="custom"${cur.period === 'custom' ? ' class="on"' : ''}>직접</button></div>`
        + (cur.period === 'custom' ? ` <input type="date" data-pfrom="${key}" value="${esc(cur.from || rangeOf(cur)[0])}"> ~ <input type="date" data-pto="${key}" value="${esc(cur.to || today())}">` : '');

    // ---------- 맨 위 요약 (모든 판매 탭) ----------
    const sumIn = (P, a, b) => { const L = P.filter(o => o.pday >= a && o.pday <= b); return [L.reduce((s, o) => s + o.amount, 0), L.length]; };
    const sumCard = (label, [v, n], hi) => `<div class="sl-card${hi ? ' hi' : ''}"><small>${label}</small><b>${won(v)}</b><em>결제 ${n}건</em></div>`;
    function summary() {   // 주문 관리: 오늘 · 이번 주 · 이번 달 · 지난달
        const P = paidOf(false), t = today(), m1 = t.slice(0, 8) + '01', w1 = weekStart(t);
        const lm = addDays(m1, -1), lm1 = lm.slice(0, 8) + '01';
        return `<div class="sl-sum">${sumCard('오늘', sumIn(P, t, t))}${sumCard('이번 주 <em>(일~)</em>', sumIn(P, w1, t))}${sumCard(`이번 달 <em>(${+t.slice(5, 7)}월)</em>`, sumIn(P, m1, t), true)}${sumCard(`지난달 <em>(${+lm.slice(5, 7)}월)</em>`, sumIn(P, lm1, lm))}</div>`;
    }
    // 정산 관리 (2026-12-14 사용자: '지난달 수익 박스는 필요 없어 — 그 박스 위에 26.12, 26.11 처럼 누를 수 있는 작은 칸'):
    //   오늘 · 이번 주 · 고른 달, 위에 달 칩(첫 결제 달 ~ 이번 달, 새 달이 왼쪽). 칩을 누르면 그 달 카드 + 아래도 월 단위로 그 달
    function settleSum() {
        const p = ST.s, P = paidOf(false), t = today(), cur = t.slice(0, 7), w1 = weekStart(t);
        if (p.unit === 'month' && /^\d{4}-\d{2}$/.test(p.sel || '')) p.mo = p.sel;   // 월 단위에서 막대·달력으로 고른 달도 따라감
        const mo = p.mo || cur, first = firstYm(P) > LIST_FROM.slice(0, 7) ? firstYm(P) : LIST_FROM.slice(0, 7);
        const mos = []; for (let m = cur; m >= first && mos.length < 12; m = addMonths(m, -1)) mos.push(m);
        const chips = `<div class="sl-mos" role="group" aria-label="달 고르기">${mos.map(m => `<button type="button" data-smo="${m}"${m === mo ? ' class="on"' : ''} title="${m.slice(0, 4)}년 ${+m.slice(5)}월 매출 보기">${m.slice(2, 4)}.${m.slice(5, 7)}</button>`).join('')}</div>`;
        const label = mo === cur ? `이번 달 <em>(${+mo.slice(5)}월)</em>` : `${mo.slice(0, 4) !== cur.slice(0, 4) ? mo.slice(0, 4) + '년 ' : ''}${+mo.slice(5)}월`;
        return chips + `<div class="sl-sum s3">${sumCard('오늘', sumIn(P, t, t))}${sumCard('이번 주 <em>(일~)</em>', sumIn(P, w1, t))}${sumCard(label, sumIn(P, mo + '-01', lastDay(mo)), true)}</div>`;
    }

    // ---------- 미니 달력 (2026-12-01 사용자) ----------
    // "미니 캘린더 — 오늘 말고 다른 날짜도 누르면 그날 얼마 벌었는지. 지나간 날짜는 누를 수 있고 아직 안 온 날짜는 못 누르게"
    // + "정산 관리에도 — 단위(일·주·월·연)를 누르면 달력에 그날·그 주·그 달이 하이라이트".
    //   주 단위(일~토)가 달력 한 줄이 되게 일요일부터 그리고(2026-12-02 — 그 전엔 월요일부터), 앞뒤 달 날짜도 흐리게 채운다. 연 단위는 열두 달 칸.
    //   주문 관리 = 날을 골라 옆에 그날 매출 · 정산 관리 = 고른 기간(막대·표와 같이)을 칠함.
    const WDM = ['일', '월', '화', '수', '목', '금', '토'];
    const shortWon = n => n >= 10000 ? (Math.round(n / 1000) / 10) + '만' : num(n);
    const lastDay = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
    const addMonths = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const firstYm = P => { const t = today(), f = P.reduce((m, o) => o.pday < m ? o.pday : m, t); return f.slice(0, 7); };
    function dayMap(P) {
        const m = {};
        P.forEach(o => { const x = m[o.pday] || (m[o.pday] = { rev: 0, n: 0, L: [] }); x.rev += o.amount; x.n++; x.L.push(o); });
        return m;
    }
    const calHead = (key, label, prevOk, nextOk, what) => `<div class="cal-h">
        <button type="button" data-cnav="${key}" data-step="-1"${prevOk ? '' : ' disabled'} aria-label="앞 ${what}"><i class="fas fa-chevron-left"></i></button>
        <b>${label}</b>
        <button type="button" data-cnav="${key}" data-step="1"${nextOk ? '' : ' disabled'} aria-label="다음 ${what}"><i class="fas fa-chevron-right"></i></button></div>`;
    function monthGrid(ym, D, mark) {
        const t = today(), d1 = ym + '-01', lead = new Date(d1 + 'T00:00:00Z').getUTCDay(), n = +lastDay(ym).slice(8);
        const start = addDays(d1, -lead), cells = Math.ceil((lead + n) / 7) * 7;
        let h = WDM.map((w, i) => `<span class="wd${i === 6 ? ' sat' : i === 0 ? ' sun' : ''}">${w}</span>`).join('');
        for (let i = 0; i < cells; i++) {
            const k = addDays(start, i), x = D[k], fut = k > t, wd = i % 7;
            const c = 'cd' + (k.slice(0, 7) !== ym ? ' out' : '') + (k === t ? ' tod' : '') + (wd === 6 ? ' sat' : wd === 0 ? ' sun' : '')
                + (fut ? ' fut' : x ? ' has' : '') + mark(k);   // 아직 안 온 날도 고른 기간이면 옅게 칠함(누를 수는 없음)
            const inner = `<b>${+k.slice(8)}</b>${x ? `<small>${shortWon(x.rev)}</small>` : ''}`;
            h += fut ? `<span class="${c}" aria-disabled="true" title="아직 안 온 날">${inner}</span>`
                : `<button type="button" class="${c}" data-cd="${k}" title="${esc(blabel(k, 'day'))} · ${x ? `${won(x.rev)} · 결제 ${x.n}건` : '판매 없음'}">${inner}</button>`;
        }
        return `<div class="cal-g">${h}</div>`;
    }
    function yearGrid(yy, M, mark) {
        const tm = today().slice(0, 7);
        let h = '';
        for (let m = 1; m <= 12; m++) {
            const k = `${yy}-${String(m).padStart(2, '0')}`, x = M[k], fut = k > tm;
            const c = 'cm' + (k === tm ? ' tod' : '') + (fut ? ' fut' : x ? ' has' : '') + mark(k);
            const inner = `<b>${m}월</b>${x ? `<small>${shortWon(x.rev)}</small>` : ''}`;
            h += fut ? `<span class="${c}" aria-disabled="true" title="아직 안 온 달">${inner}</span>`
                : `<button type="button" class="${c}" data-cmo="${k}" title="${yy}년 ${m}월 · ${x ? `${won(x.rev)} · 결제 ${x.n}건` : '판매 없음'}">${inner}</button>`;
        }
        return `<div class="cal-y">${h}</div>`;
    }
    // 주문 관리: 달력 + 고른 날 자세히
    function ordersCal() {
        const c = ST.c, t = today(), P = paidOf(false), D = dayMap(P), min = firstYm(P), max = t.slice(0, 7);
        if (c.sel > t) c.sel = t;
        c.ym = clamp(c.ym, min, max);
        const ym = c.ym, mo = Object.keys(D).filter(k => k.slice(0, 7) === ym).reduce((a, k) => [a[0] + D[k].rev, a[1] + D[k].n], [0, 0]);
        const cal = `<div class="cal">${calHead('o', `${ym.slice(0, 4)}년 ${+ym.slice(5)}월`, ym > min, ym < max, '달')}
            ${monthGrid(ym, D, k => k === c.sel ? ' sel' : '')}
            <div class="cal-f"><span>${+ym.slice(5)}월 합계</span><b>${won(mo[0])}</b><span>결제 ${mo[1]}건</span></div></div>`;
        const x = D[c.sel], L = x ? x.L : [], per = {};
        L.forEach(o => split(o).forEach(s => { (per[s.id] = per[s.id] || { n: 0, rev: 0 }); per[s.id].n++; per[s.id].rev += s.rev; }));
        const top = Object.entries(per).sort((a, b) => b[1].rev - a[1].rev || b[1].n - a[1].n);
        const mem = L.filter(o => o.user_id).length, items = L.reduce((s, o) => s + o.ids.length, 0);
        const det = `<div class="sl-box cal-d"><h4>${c.sel.slice(0, 4) !== t.slice(0, 4) ? c.sel.slice(0, 4) + '년 ' : ''}${esc(blabel(c.sel, 'day'))}${c.sel === t ? '<span class="tg paid">오늘</span>' : ''}${x ? `<button type="button" class="btn cal-go" data-cgo="${c.sel}">이날 주문 보기 <i class="fas fa-arrow-down"></i></button>` : ''}</h4>
            <div class="cal-big"><b>${won(x ? x.rev : 0)}</b><span>${x ? `결제 ${x.n}건 · 악보 ${items}개 · 회원 ${mem} / 비회원 ${x.n - mem}` : '이날은 판매가 없어요'}</span></div>
            ${top.slice(0, 5).map(([id, v], i) => `<div class="sl-rk"><span class="n">${i + 1}</span><span class="t">${esc(sheetName(id))}<small>${esc(styleOf(id)[0])}</small></span><span class="v">${won(v.rev)}<small>${v.n}개</small></span></div>`).join('')}
            ${top.length > 5 ? `<p class="cal-more">외 ${top.length - 5}곡</p>` : ''}</div>`;
        return `<div class="sl-calrow od">${cal}${summary()}${det}</div>`;   // 요약 카드는 달력 오른쪽 위 (2026-12-01 사용자: 빈 공간이 너무 생김)
    }
    // 정산 관리: 고른 칸(단위별 bkey) → 날짜 [처음, 끝]
    function selRange(u, k) {
        if (u === 'day') return [k, k];
        if (u === 'week') return [k, addDays(k, 6)];
        if (u === 'month') return [k + '-01', lastDay(k)];
        return [k + '-01-01', k + '-12-31'];
    }
    const CAL_TIP = { day: '날짜를 누르면 그날로 — 막대·표도 같이', week: '날짜를 누르면 그 주(일~토)로 — 막대·표도 같이', month: '날짜를 누르면 그 달로 — 막대·표도 같이', year: '달을 누르면 월 단위로 그 달을 봐요' };
    function settleCal(P, S) {
        const p = ST.s, u = p.unit, t = today(), min = firstYm(P), foot = `<div class="cal-f"><span>${esc(blabel(S.k, u))}</span><b>${won(S.rev)}</b><span>결제 ${S.n}건</span></div>
            <p class="cal-tip">${CAL_TIP[u]}</p>`;
        if (u === 'year') {
            const M = {};
            P.forEach(o => { const k = o.pday.slice(0, 7), x = M[k] || (M[k] = { rev: 0, n: 0 }); x.rev += o.amount; x.n++; });
            const yy = clamp(p.yy || p.sel, min.slice(0, 4), t.slice(0, 4));
            p.view = yy;
            return `<div class="cal">${calHead('s', yy + '년', yy > min.slice(0, 4), yy < t.slice(0, 4), '해')}${yearGrid(yy, M, k => k.slice(0, 4) === p.sel ? ' rng' : '')}${foot}</div>`;
        }
        const [a, b] = selRange(u, p.sel);
        const ym = clamp(p.ym || (u === 'month' ? p.sel : (b < t ? b : t).slice(0, 7)), min, t.slice(0, 7));
        p.view = ym;
        const mark = u === 'day' ? (k => k === p.sel ? ' sel' : '') : (k => k >= a && k <= b ? ' rng' : '');
        return `<div class="cal">${calHead('s', `${ym.slice(0, 4)}년 ${+ym.slice(5)}월`, ym > min, ym < t.slice(0, 7), '달')}${monthGrid(ym, dayMap(P), mark)}${foot}</div>`;
    }

    // ---------- 주문 관리 ----------
    const STATUS = { paid: '결제 완료', pending: '결제 대기', failed: '결제 실패', canceled: '취소' };
    function ordersHtml() {
        const p = ST.o, [from, to] = rangeOf(p), q = p.q.trim().toLowerCase();
        let L = O.filter(o => o.day >= from && o.day <= to && (p.test || !o.is_test));
        const cnt = { paid: 0, pending: 0, failed: 0 };
        L.forEach(o => { if (o.status === 'paid') cnt.paid++; else if (o.status === 'pending') cnt.pending++; else cnt.failed++; });
        if (!p.odd || p.status === 'paid') L = L.filter(o => o.status === 'paid');
        else if (p.status === 'pending') L = L.filter(o => o.status === 'pending');
        else L = L.filter(o => o.status === 'failed' || o.status === 'canceled');
        const isNew = o => p.odd && isAlert(o) && Date.parse(o.created_at) > oddPrev;
        if (p.who === 'member') L = L.filter(o => o.user_id); else if (p.who === 'guest') L = L.filter(o => !o.user_id);
        if (q) L = L.filter(o => {
            const b = BUY[o.user_id] || {};
            return [o.order_id, o.guest_email, b.email, b.nickname, o.order_name, ...o.ids.map(sheetName)].some(v => String(v || '').toLowerCase().includes(q));
        });
        const paid = L.filter(o => o.status === 'paid'), rev = paid.reduce((s, o) => s + o.amount, 0), items = paid.reduce((s, o) => s + o.ids.length, 0);
        // 한 쪽에 10건 (2026-12-01 사용자: '드래그로 쭉 내리게 하지 말고 페이지 단위로 한 페이지당 10개') — 예전 30건
        const PER = 10, pages = Math.max(1, Math.ceil(L.length / PER));
        if (p.page > pages) p.page = pages;
        const rows = L.slice((p.page - 1) * PER, p.page * PER).map(o => {
            const b = BUY[o.user_id] || {}, adm = isAdminBuyer(o);
            const who = o.user_id
                ? `<b>${esc(b.nickname || '(닉네임 없음)')}</b>${b.email ? `<small>${esc(b.email)}</small>` : ''}${adm ? '<span class="tg adm">운영 계정</span>' : ''}`
                : `<span class="tg guest">비회원</span><small>${esc(o.guest_email || '')}</small>`;
            const tm = new Date(Date.parse(o.created_at) + KST).toISOString();
            const open = ST.o.open === o.order_id;
            return `<tr class="clk${open ? ' sel' : ''}" data-oid="${esc(o.order_id)}">
                <td class="when">${tm.slice(0, 10).replace(/-/g, '.')}<small>${tm.slice(11, 16)} · ${WD[new Date(tm.slice(0, 10) + 'T00:00:00Z').getUTCDay()]}</small></td>
                <td>${o.ids.map(itemHtml).join('')}</td>
                <td class="who">${who}</td>
                <td class="pm">${esc(o.method || '–')}${o.pay_detail && o.pay_detail !== o.method ? `<small>${esc(o.pay_detail)}</small>` : ''}</td>
                <td class="r amt">${won(o.amount)}</td>
                <td>${isNew(o) ? '<span class="tg new">NEW</span>' : ''}<span class="tg ${esc(o.status)}">${isRefund(o) ? '환불' : (STATUS[o.status] || esc(o.status))}</span>${o.is_test ? '<span class="tg test">테스트</span>' : ''}</td></tr>`
                + (open ? `<tr class="more"><td colspan="6">주문번호 <span class="oid">${esc(o.order_id)}</span> · ${esc(o.order_name)}
                    ${o.approved_at ? ` · 결제 승인 ${esc(new Date(Date.parse(o.approved_at) + KST).toISOString().slice(0, 16).replace('T', ' '))}` : ''}
                    ${o.receipt_url ? ` · <a href="${esc(o.receipt_url)}" target="_blank" rel="noopener">카드 영수증 <i class="fas fa-arrow-up-right-from-square"></i></a>` : ''}
                    ${o.fail_message ? `<br>실패 사유: ${esc(o.fail_message)}${o.fail_code ? ` (${esc(o.fail_code)})` : ''}` : ''}
                    ${o.ids.length > 1 ? `<br>악보별 매출(정가 비율): ${split(o).map(x => esc(sheetName(x.id)) + ' ' + won(x.rev)).join(' · ')}` : ''}</td></tr>` : '');
        }).join('');
        // 쪽 단추는 악보 관리 목록과 같은 모양: 10쪽씩 묶어 보이고 ‹ › 로 앞뒤 묶음
        let pager = '';
        if (pages > 1) {
            const g0 = Math.floor((p.page - 1) / 10) * 10 + 1, g1 = Math.min(pages, g0 + 9);
            let nums = '';
            for (let n = g0; n <= g1; n++) nums += `<button type="button" data-opage="${n}"${n === p.page ? ' class="on" aria-current="page"' : ''}>${n}</button>`;
            pager = `<nav class="pager" aria-label="주문 목록 쪽"><button type="button" data-opage="${g0 - 1}"${g0 <= 1 ? ' disabled' : ''} aria-label="앞 쪽 묶음"><i class="fas fa-chevron-left"></i></button>${nums}`
                + `<button type="button" data-opage="${g1 + 1}"${g1 >= pages ? ' disabled' : ''} aria-label="다음 쪽 묶음"><i class="fas fa-chevron-right"></i></button>`
                + `<span class="info">${L.length}건 중 ${(p.page - 1) * PER + 1}~${Math.min(L.length, p.page * PER)}</span></nav>`;
        }
        return `${ordersCal()}
            <div class="sl-bar"><span class="lbl">기간</span>${periodSeg('o', p)}</div>
            <div class="sl-bar">
                <div class="seg" data-oseg="status">${[['paid', `결제 완료 ${cnt.paid}`], ...(p.odd ? [['pending', `결제 대기 ${cnt.pending}`], ['failed', `실패·취소 ${cnt.failed}`]] : [])].map(([k, n]) => `<button data-v="${k}"${(p.odd ? p.status : 'paid') === k ? ' class="on"' : ''}>${n}</button>`).join('')}</div>
                <button type="button" class="oddbtn${p.odd ? ' on' : ''}" data-odd>${p.odd ? '접기 <i class="fas fa-chevron-up"></i>' : `결제 대기·실패 ${cnt.pending + cnt.failed}${newOdd().length ? '<span class="bang">!</span>' : ''} <i class="fas fa-chevron-down"></i>`}</button>
                <div class="seg" data-oseg="who">${[['all', '전체'], ['member', '회원'], ['guest', '비회원']].map(([k, n]) => `<button data-v="${k}"${p.who === k ? ' class="on"' : ''}>${n}</button>`).join('')}</div>
                <label class="ck"><input type="checkbox" data-otest${p.test ? ' checked' : ''}> 테스트 결제 포함</label>
                <span class="sp"></span>
                <input type="search" data-oq placeholder="주문번호·이메일·닉네임·곡명" value="${esc(p.q)}">
            </div>
            <div class="sl-bar"><span class="lbl">이 기간 ${!p.odd || p.status === 'paid' ? '' : '(결제 완료만) '}매출 <b style="color:var(--green)">${won(rev)}</b> · 결제 ${paid.length}건 · 악보 ${items}개${paid.length ? ` · 주문당 평균 ${won(rev / paid.length)}` : ''}</span></div>
            <div class="sl-tw"><table class="sl"><thead><tr><th>주문일시</th><th>주문 악보</th><th>구매자</th><th>결제 방법</th><th class="r">금액</th><th>상태</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="6" class="sl-empty">이 조건의 주문이 없어요</td></tr>`}</tbody></table></div>${pager}
            <p class="sl-note">줄을 누르면 주문번호·카드 영수증·실패 사유가 보여요. 결제 대기 = 결제창을 열었다가 끝내지 않은 주문(돈은 안 나감). 결제 대기·실패는 접어 두고, 새로 생기면 빨간 느낌표가 떠요 — 열어 보면 없어져요.${buyersFn ? '' : ' <b>회원 이메일은 서버 함수(db/sheet_shop_admin.sql) 적용 뒤에 보여요.</b>'}</p>`;
    }

    // ---------- 정산 관리 ----------
    const UNITS = [['day', '일'], ['week', '주'], ['month', '월'], ['year', '연']];
    const bkey = (d, u) => u === 'day' ? d : u === 'week' ? weekStart(d) : u === 'month' ? d.slice(0, 7) : d.slice(0, 4);
    function blabel(k, u, short) {
        if (u === 'day') return short ? mmdd(k) : `${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일 (${WD[new Date(k + 'T00:00:00Z').getUTCDay()]})`;
        if (u === 'week') return short ? mmdd(k) : `${mmdd(k)} ~ ${mmdd(addDays(k, 6))}`;
        if (u === 'month') return short ? `${+k.slice(5, 7)}월` : `${k.slice(0, 4)}년 ${+k.slice(5, 7)}월`;
        return k + '년';
    }
    function buckets(u, P) {
        const t = today(), first = P.length ? P.reduce((m, o) => o.pday < m ? o.pday : m, t) : t, out = [];
        if (u === 'day') for (let i = 30; i >= 0; i--) out.push(addDays(t, -i));
        else if (u === 'week') for (let i = 12; i >= 0; i--) out.push(weekStart(addDays(t, -7 * i)));
        else if (u === 'month') {
            let y = +first.slice(0, 4), m = +first.slice(5, 7);
            const ty = +t.slice(0, 4), tm = +t.slice(5, 7);
            if ((ty - y) * 12 + tm - m > 23) { y = ty - 2; m = tm + 1; if (m > 12) { m -= 12; y++; } }
            for (; y < ty || (y === ty && m <= tm); m++) { if (m > 12) { m = 1; y++; if (y > ty) break; } out.push(`${y}-${String(m).padStart(2, '0')}`); }
            if (out.length < 6) { const pad = []; let yy = +out[0].slice(0, 4), mm = +out[0].slice(5, 7); while (pad.length + out.length < 6) { mm--; if (mm < 1) { mm = 12; yy--; } pad.unshift(`${yy}-${String(mm).padStart(2, '0')}`); } out.unshift(...pad); }
        } else for (let y = Math.min(+first.slice(0, 4), +t.slice(0, 4)); y <= +t.slice(0, 4); y++) out.push(String(y));
        return out;
    }
    // 음저협 사용료(추정): 곡·달마다 max(77원 × 다운로드, 매출 × 11%) × 92.76% — 음저협에 맡기지 않은 자작곡은 뺀다
    const managed = id => { const s = SH[id]; return !s || s.kind !== 'original' || !!(s.komca_code && String(s.komca_code).trim()); };
    function komcaOf(P) {
        const g = {};
        P.forEach(o => split(o).forEach(x => { if (!managed(x.id)) return; const k = o.pday.slice(0, 7) + '|' + x.id; (g[k] = g[k] || { dl: 0, rev: 0 }); g[k].dl++; g[k].rev += x.rev; }));
        return Object.values(g).reduce((s, v) => s + Math.max(77 * v.dl, v.rev * 0.11) * 0.9276, 0);
    }
    function settleHtml() {
        const p = ST.s, P = paidOf(p.test), u = p.unit, ks = buckets(u, P).filter(k => selRange(u, k)[1] >= LIST_FROM), rate = (+p.fee || 0) / 100;
        const by = {}; ks.forEach(k => { by[k] = []; });
        P.forEach(o => { const k = bkey(o.pday, u); if (by[k]) by[k].push(o); });
        if (!p.sel || p.sel > ks[ks.length - 1]) p.sel = ks[ks.length - 1];   // 달력으로 막대 범위보다 예전 칸을 골랐으면 그대로 둔다
        const row = k => {
            const L = by[k] || P.filter(o => bkey(o.pday, u) === k), rev = L.reduce((s, o) => s + o.amount, 0), fee = Math.round(rev * rate), km = (u === 'month' || u === 'year') ? Math.round(komcaOf(L)) : null;
            return { k, L, n: L.length, items: L.reduce((s, o) => s + o.ids.length, 0), rev, fee, dep: rev - fee, km, net: km == null ? null : rev - fee - km };
        };
        const R = ks.map(row), max = Math.max(1, ...R.map(r => r.rev));
        // 막대 그래프 (왼쪽 = 예전, 오른쪽 = 지금)
        // 높이는 옆 미니 달력에 맞춤 (2026-12-01)
        // 주 단위는 막대 아래 날짜를 두 줄로 '11/23' / '~11/29' (2026-11-26 사용자: 표처럼 시작~끝이 보이게) — 그만큼 아래 칸을 넓힌다
        const wk = u === 'week', W = 760, H = wk ? 264 : 250, pad = wk ? 36 : 22, bw = (W - 8) / R.length, show = R.length <= 13 ? 1 : R.length <= 31 ? 3 : 4;
        const bars = R.map((r, i) => {
            const h = Math.round((H - pad - 18) * r.rev / max), x = 4 + i * bw, sel = r.k === p.sel, w = Math.min(bw * 0.68, 64);
            return `<g data-sk="${esc(r.k)}" style="cursor:pointer"><title>${esc(blabel(r.k, u))} · ${won(r.rev)} · 결제 ${r.n}건</title>
                <rect x="${x}" y="0" width="${bw}" height="${H}" fill="transparent"/>
                <rect x="${x + (bw - w) / 2}" y="${H - pad - h}" width="${w}" height="${Math.max(h, r.rev ? 2 : 0)}" rx="3" fill="${sel ? '#2a6b4a' : '#8fcaa5'}"/>
                ${r.rev && (R.length <= 13 || sel) ? `<text x="${x + bw / 2}" y="${H - pad - h - 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#2a6b4a">${r.rev >= 10000 ? (Math.round(r.rev / 1000) / 10) + '만' : num(r.rev)}</text>` : ''}
                ${i % show === 0 || sel ? `<text x="${x + bw / 2}" y="${wk ? H - 19 : H - 5}" text-anchor="middle" font-size="11" fill="${sel ? '#2a6b4a' : '#999'}"${sel ? ' font-weight="700"' : ''}>${wk
                    ? `<tspan x="${x + bw / 2}">${esc(mmdd(r.k))}</tspan><tspan x="${x + bw / 2}" dy="14">~${esc(mmdd(addDays(r.k, 6)))}</tspan>`
                    : esc(blabel(r.k, u, true))}</text>` : ''}</g>`;
        }).join('');
        const chart = `<div class="sl-chart"><h4>${{ day: `최근 ${R.length}일`, week: `최근 ${R.length}주`, month: '달마다', year: '해마다' }[u]} 매출 <small>막대를 누르면 그 기간 자세히</small></h4>
            <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="기간별 매출 막대 그래프"><line x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}" stroke="#e6e6e6"/>${bars}</svg></div>`;
        const tbody = R.slice().reverse().map(r => `<tr class="clk${r.k === p.sel ? ' sel' : ''}" data-sk="${esc(r.k)}"><td>${esc(blabel(r.k, u))}</td><td class="r">${r.n}</td>
            <td class="r amt">${won(r.rev)}</td><td class="r">${r.rev ? '−' + won(r.fee) : '–'}</td><td class="r">${won(r.dep)}</td>
            ${u === 'month' || u === 'year' ? `<td class="r">${r.km ? '−' + won(r.km) : '–'}</td><td class="r amt">${won(r.net)}</td>` : ''}</tr>`).join('');
        const T = R.reduce((a, r) => ({ n: a.n + r.n, items: a.items + r.items, rev: a.rev + r.rev, fee: a.fee + r.fee, dep: a.dep + r.dep, km: a.km + (r.km || 0) }), { n: 0, items: 0, rev: 0, fee: 0, dep: 0, km: 0 });
        // 표 칸: 기간 · 결제 · 매출 · 수수료 · 입금 예상 (2026-11-26 사용자: '결제·악보 둘 다 있을 필요 없다, 결제 하나만' — 악보 수 칸을 뺌)
        const table = `<div class="sl-tw"><table class="sl"><thead><tr><th>기간</th><th class="r">결제</th><th class="r">매출</th><th class="r">결제 수수료(추정)</th><th class="r">입금 예상</th>
            ${u === 'month' || u === 'year' ? '<th class="r">음저협 사용료(추정)</th><th class="r">남는 돈(추정)</th>' : ''}</tr></thead><tbody>${tbody}
            <tr><td><b>합계</b></td><td class="r"><b>${T.n}</b></td><td class="r amt">${won(T.rev)}</td><td class="r">${T.rev ? '−' + won(T.fee) : '–'}</td><td class="r"><b>${won(T.dep)}</b></td>
            ${u === 'month' || u === 'year' ? `<td class="r">${T.km ? '−' + won(T.km) : '–'}</td><td class="r amt">${won(T.dep - T.km)}</td>` : ''}</tr></tbody></table></div>`;
        // 고른 기간 자세히: 많이 팔린 악보 · 결제 방법 · 회원/비회원
        const S = R.find(r => r.k === p.sel) || row(p.sel), per = {};
        S.L.forEach(o => split(o).forEach(x => { (per[x.id] = per[x.id] || { n: 0, rev: 0 }); per[x.id].n++; per[x.id].rev += x.rev; }));
        const top = Object.entries(per).sort((a, b) => b[1].rev - a[1].rev || b[1].n - a[1].n).slice(0, 15);
        const pm = {}; S.L.forEach(o => { const k = o.pay_detail || o.method || '알 수 없음'; pm[k] = (pm[k] || 0) + 1; });
        const mem = S.L.filter(o => o.user_id).length;
        const detail = `<div class="sl-two"><div class="sl-box"><h4>${esc(blabel(S.k, u))} 많이 팔린 악보<small>매출 순</small></h4>
            ${top.map(([id, v], i) => `<div class="sl-rk"><span class="n">${i + 1}</span><span class="t">${esc(sheetName(id))}<small>${esc(styleOf(id)[0])}</small></span><span class="v">${won(v.rev)}<small>${v.n}개</small></span></div>`).join('') || '<p class="sl-empty">이 기간에 팔린 악보가 없어요</p>'}</div>
            <div class="sl-box"><h4>${esc(blabel(S.k, u))} 결제</h4>
            <div class="sl-kv"><span>매출</span><b>${won(S.rev)}</b></div><div class="sl-kv"><span>결제</span><b>${S.n}건</b></div>
            <div class="sl-kv"><span>회원 / 비회원</span><b>${mem} / ${S.n - mem}</b></div>
            ${Object.entries(pm).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="sl-kv"><span>${esc(k)}</span><b>${n}건</b></div>`).join('')}
            <p class="sl-note">결제 수수료율 <input class="sl-fee" type="number" step="0.01" min="0" max="20" data-fee value="${esc(p.fee)}">% (추정 — 토스 상점관리자 정산 내역과 맞춰 고쳐 주세요. 이 브라우저에 기억해요)</p></div></div>`;
        return `${settleSum()}
            <div class="sl-bar"><span class="lbl">단위</span><div class="seg" data-sseg>${UNITS.map(([k, n]) => `<button data-u="${k}"${u === k ? ' class="on"' : ''}>${n}</button>`).join('')}</div>
                <label class="ck"><input type="checkbox" data-stest${p.test ? ' checked' : ''}> 테스트 결제 포함</label></div>
            <div class="sl-calrow sc">${settleCal(P, S)}${chart}</div>${table}${detail}
            <p class="sl-note">매출 = 손님이 낸 금액(부가세 포함, 결제 승인 날 기준 · 한국 시간). 여러 악보를 한 번에 산 주문은 정가 비율로 악보마다 나눠요.
            토스 정산은 거래일 + 4영업일에 들어와요. 음저협 사용료는 곡·달마다 max(77원 × 다운로드, 매출 × 11%) × 92.76%로 어림한 값이고(자작곡 중 음저협에 안 맡긴 곡은 뺌),
            계약서의 매출은 부가세·결제수수료·환불을 뺀 금액이라 실제보다 조금 크게 잡혀요. 정확한 신고 자료는 위 '음저협 정산'(악보 관리 탭)으로 받아요.</p>`;
    }

    // ---------- 마케팅 분석 ----------
    // 최근 올린 순 (2026-11-26 사용자: '성과 있는 순 말고 하나 추가 — 최근, 맨 위가 최근에 올린 순') — 메인 '새로 나온 악보'(index.html relKey)와 같은 순서:
    //   data/sheet-released.json 에 있는 악보는 그 날짜(+ 사이트에 올린 시각), 없는 악보(그 뒤에 올린 것)는 사이트에 올린 때(updated_at)
    const upKey = up => up ? String(up).replace(/\D/g, '').slice(2, 14) : '';
    const relKey = id => { const s = SH[id] || {}; return REL[id] ? String(REL[id]).replace(/\D/g, '').slice(2) + upKey(s.updated_at).slice(6) : upKey(s.updated_at); };
    const relDay = id => { const k = relKey(id); return k ? `${+k.slice(2, 4)}.${+k.slice(4, 6)}` + (k.slice(0, 2) !== today().slice(2, 4) ? ` ’${k.slice(0, 2)}` : '') : ''; };
    async function mktHtml() {
        const p = ST.m, [from0, to] = rangeOf(p), from = from0 < TRACK_FROM ? TRACK_FROM : from0;
        const key = from + '|' + to;
        if (!traffic || traffic.key !== key) traffic = { key, rows: await loadTraffic(from, to) };
        const T = traffic.rows, per = {};
        const get = id => (per[id] = per[id] || { views: 0, carts: 0, orders: 0, rev: 0 });
        (T || []).forEach(r => { const x = get(r.sheet_id); x.views += r.views; x.carts += r.carts; });
        const P = paidOf(false).filter(o => o.pday >= from && o.pday <= to);   // 전환율이 맞게 결제도 같은 기간(세기 시작한 날부터)
        P.forEach(o => split(o).forEach(x => { const y = get(x.id); y.orders++; y.rev += x.rev; }));
        const recent = p.sort === 'recent';
        if (p.all || recent) Object.values(SH).filter(s => s.published).forEach(s => get(s.id));   // 최근 올린 순은 조회가 0인 새 악보도 보이게
        const tot = Object.values(per).reduce((a, x) => ({ views: a.views + x.views, carts: a.carts + x.carts, orders: a.orders + x.orders, rev: a.rev + x.rev }), { views: 0, carts: 0, orders: 0, rev: 0 });
        const conv = x => x.views ? x.orders / x.views : -1;
        // 카테고리별 (2026-11-29 사용자: '마케팅 분석에 카테고리별도') — 종류별(통기타·일렉…) / 장르별(가요·록·OST…). 줄을 누르면 아래 악보 표가 그 카테고리만
        const byStyle = p.grp !== 'genre';
        const catOf = id => { const sh = SH[id]; return byStyle ? ((sh && STYLE[sh.style]) ? sh.style : 'other') : ((sh && sh.genre) || '장르 없음'); };
        const catName = k => byStyle ? STYLE[k][0] : k;
        const catColor = k => byStyle ? STYLE[k][1] : '#8fcaa5';
        const C = {};
        const cget = k => (C[k] = C[k] || { k, live: 0, views: 0, carts: 0, orders: 0, rev: 0 });
        Object.values(SH).filter(sh => sh.published).forEach(sh => { cget(catOf(sh.id)).live++; });
        Object.entries(per).forEach(([id, x]) => { const c = cget(catOf(id)); c.views += x.views; c.carts += x.carts; c.orders += x.orders; c.rev += x.rev; });
        const CR = Object.values(C).sort((a, b) => b.rev - a.rev || b.orders - a.orders || b.views - a.views || b.live - a.live);
        if (p.cat && !C[p.cat]) p.cat = '';
        const shareOf = c => tot.rev ? c.rev / tot.rev : tot.views ? c.views / tot.views : 0;
        const catRows = CR.map(c => `<tr class="clk${p.cat === c.k ? ' sel' : ''}" data-mcat="${esc(c.k)}"><td><span class="cdot" style="--c:${catColor(c.k)}"><i></i>${esc(catName(c.k))}</span></td>
            <td class="r">${num(c.live)}</td><td class="r">${num(c.views)}</td><td class="r">${num(c.carts)}</td><td class="r"><b>${num(c.orders)}</b></td>
            <td class="r">${c.views ? pct(c.orders, c.views) : '–'}</td><td class="r">${c.rev ? won(c.rev) : '–'}</td>
            <td class="r"><div class="share"><div class="bar"><span style="width:${Math.round(100 * shareOf(c))}%"></span></div><small>${Math.round(100 * shareOf(c))}%</small></div></td></tr>`).join('');
        const catBox = `<div class="sl-cat"><h4>카테고리별 <div class="seg" data-mgrp>${[['style', '종류별'], ['genre', '장르별']].map(([k, n]) => `<button data-g="${k}"${(byStyle ? 'style' : 'genre') === k ? ' class="on"' : ''}>${n}</button>`).join('')}</div>
            <small>줄을 누르면 아래 악보 표가 그 ${byStyle ? '종류' : '장르'}만 보여요</small></h4>
            <div class="sl-tw"><table class="sl"><thead><tr><th>${byStyle ? '종류' : '장르'}</th><th class="r">판매 중 악보</th><th class="r">조회</th><th class="r">장바구니</th><th class="r">결제</th><th class="r">전환율</th><th class="r">매출</th><th class="r">${tot.rev ? '매출' : '조회'} 비중</th></tr></thead>
            <tbody>${catRows || '<tr><td colspan="8" class="sl-empty">숫자가 없어요</td></tr>'}</tbody></table></div></div>`;
        const rows = Object.entries(per).filter(([id]) => !p.cat || catOf(id) === p.cat).sort((a, b) => {
            if (recent) return relKey(b[0]).localeCompare(relKey(a[0])) || b[1].views - a[1].views;
            const va = p.sort === 'conv' ? conv(a[1]) : p.sort === 'title' ? sheetName(a[0]) : a[1][p.sort], vb = p.sort === 'conv' ? conv(b[1]) : p.sort === 'title' ? sheetName(b[0]) : b[1][p.sort];
            return (typeof va === 'string' ? va.localeCompare(vb, 'ko') : va - vb) * p.dir || b[1].views - a[1].views;
        });
        // 악보 이름 아래 초록 막대 = 지금 정렬한 칸의 크기 (2026-12-14 사용자: 결제순이면 결제, 조회순이면 조회대로) — 악보명·최근 올린 순은 결제
        const barK = ['views', 'carts', 'orders', 'conv', 'rev'].includes(p.sort) ? p.sort : 'orders';
        const barV = x => barK === 'conv' ? Math.max(0, conv(x)) : x[barK];
        const mx = Math.max(...rows.map(r => barV(r[1])), 0) || 1;
        const th = (k, n) => `<th class="${k === 'title' ? '' : 'r'}"><button class="so${p.sort === k ? ' on' : ''}" data-msort="${k}">${n}${p.sort === k ? (p.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`;   // 최근 올린 순일 때 누르면 그 칸의 성과순으로
        const body = rows.slice(0, 300).map(([id, x]) => `<tr><td>${recent ? itemHtml(id).replace('</div>', `<span class="rd">${esc(relDay(id))}</span></div>`) : itemHtml(id)}<div class="bar"><span style="width:${Math.round(100 * barV(x) / mx)}%"></span></div></td>
            <td class="r">${num(x.views)}</td><td class="r">${num(x.carts)}</td><td class="r"><b>${num(x.orders)}</b></td><td class="r">${x.views ? pct(x.orders, x.views) : '–'}</td><td class="r">${x.rev ? won(x.rev) : '–'}</td></tr>`).join('');
        // 날마다 조회 · 장바구니 · 결제
        const days = []; for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) days.push(d);
        const dv = {}; days.forEach(d => { dv[d] = { v: 0, c: 0, o: 0 }; });
        (T || []).forEach(r => { if (dv[r.day]) { dv[r.day].v += r.views; dv[r.day].c += r.carts; } });
        P.forEach(o => { if (dv[o.pday]) dv[o.pday].o += o.ids.length; });
        const dmax = Math.max(1, ...days.map(d => dv[d].v)), W = 760, H = 140, pad = 20, bw = (W - 8) / Math.max(days.length, 1), every = days.length <= 14 ? 1 : days.length <= 31 ? 3 : 7;
        const g = days.map((d, i) => { const x = 4 + i * bw, v = dv[d], hv = Math.round((H - pad - 16) * v.v / dmax), hc = Math.round((H - pad - 16) * v.c / dmax), ho = Math.round((H - pad - 16) * v.o / dmax);
            return `<g><title>${esc(blabel(d, 'day'))} · 조회 ${v.v} · 장바구니 ${v.c} · 결제 악보 ${v.o}</title>
                <rect x="${x + bw * 0.12}" y="${H - pad - hv}" width="${bw * 0.34}" height="${Math.max(hv, v.v ? 2 : 0)}" rx="2" fill="#8fcaa5"/>
                <rect x="${x + bw * 0.48}" y="${H - pad - hc}" width="${bw * 0.2}" height="${Math.max(hc, v.c ? 2 : 0)}" rx="2" fill="#eaac14"/>
                <rect x="${x + bw * 0.7}" y="${H - pad - ho}" width="${bw * 0.2}" height="${Math.max(ho, v.o ? 2 : 0)}" rx="2" fill="#2a6b4a"/>
                ${i % every === 0 ? `<text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="11" fill="#999">${mmdd(d)}</text>` : ''}</g>`; }).join('');
        const chart = days.length > 1 ? `<div class="sl-chart"><h4>날마다 <span class="lg" style="--c:#8fcaa5"><i></i>조회</span><span class="lg" style="--c:#eaac14"><i></i>장바구니</span><span class="lg" style="--c:#2a6b4a"><i></i>결제한 악보</span></h4>
            <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="날마다 조회·장바구니·결제 막대 그래프"><line x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}" stroke="#e6e6e6"/>${g}</svg></div>` : '';
        const card = (l, v, hi, sub) => `<div class="sl-card${hi ? ' hi' : ''}"><small>${l}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
        return `<div class="sl-sum">${card('조회', num(tot.views), false, '악보 페이지를 연 브라우저')}${card('장바구니 담기', num(tot.carts), false, tot.views ? '조회의 ' + pct(tot.carts, tot.views) : '')}
                ${card('결제한 악보', num(tot.orders), true, tot.views ? '조회의 ' + pct(tot.orders, tot.views) : '')}${card('매출', won(tot.rev))}</div>
            <div class="sl-bar"><span class="lbl">기간</span>${periodSeg('m', p)}</div>
            <div class="sl-bar"><span class="lbl">정렬</span><div class="seg" data-mseg>${[['perf', '성과순'], ['recent', '최근 올린 순']].map(([k, n]) => `<button data-mv="${k}"${(recent ? 'recent' : 'perf') === k ? ' class="on"' : ''}>${n}</button>`).join('')}</div>
                ${recent ? '' : `<label class="ck"><input type="checkbox" data-mall${p.all ? ' checked' : ''}> 판매 중인 악보 모두 보기</label>`}</div>
            ${T == null ? `<p class="sl-note warn"><i class="fas fa-circle-info"></i> 조회·장바구니 숫자는 서버 함수(<code>db/sheet_shop_admin.sql</code>)를 적용한 뒤부터 쌓여요. 지금은 결제 숫자만 보여요.</p>` : ''}
            ${chart}
            ${catBox}
            ${p.cat ? `<div class="sl-bar"><button class="catf" data-mcat="${esc(p.cat)}">${esc(catName(p.cat))}만 보는 중 <i class="fas fa-xmark"></i></button></div>` : ''}
            <div class="sl-tw"><table class="sl"><thead><tr>${th('title', '악보')}${th('views', '조회')}${th('carts', '장바구니')}${th('orders', '결제')}${th('conv', '전환율')}${th('rev', '매출')}</tr></thead>
            <tbody>${body || `<tr><td colspan="6" class="sl-empty">이 기간에 숫자가 없어요</td></tr>`}</tbody></table></div>
            <p class="sl-note">조회 = 악보 페이지를 연 브라우저 수(같은 브라우저의 같은 악보는 하루 한 번, 검색 로봇·운영 계정은 안 셈) · 장바구니 = 장바구니에 담은 수 ·
            결제 = 결제 완료된 악보 수(테스트 결제 빼고) · 전환율 = 결제 ÷ 조회. 최근 올린 순 = 메인 '새로 나온 악보'와 같은 순서(판매 중인 악보 모두). 조회·장바구니는 ${TRACK_FROM.slice(5).replace('-', '월 ')}일부터 세서, 이 탭은 그날부터의 숫자만 보여요(그 전 판매는 정산 관리에서).</p>`;
    }

    // ---------- 그리기 · 탭 ----------
    async function render() {
        const pane = $('salesPane');
        if (!pane || tab === 'sheets') return;
        if (!loaded) {
            pane.innerHTML = '<p class="sl-empty"><i class="fas fa-spinner fa-spin"></i> 판매 기록을 불러오는 중…</p>';
            try { await load(); } catch (e) { pane.innerHTML = `<p class="sl-empty">판매 기록을 불러오지 못했어요.<br><small>${esc(e.message || e)}</small></p>`; return; }
        }
        const t = tab;
        const html = t === 'orders' ? ordersHtml() : t === 'settle' ? settleHtml() : await mktHtml();
        if (t !== tab) return;
        const y = window.scrollY;
        pane.innerHTML = html + `<p class="sl-note" style="text-align:right"><button class="btn" data-reload><i class="fas fa-rotate"></i> 새로고침</button></p>`;
        window.scrollTo(0, y);
    }
    function setTab(t, push) {
        tab = t;
        document.querySelectorAll('#mtabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t));
        $('sheetsPane').hidden = t !== 'sheets';
        $('salesPane').hidden = t === 'sheets';
        if (push !== false) history.replaceState(null, '', location.pathname + location.search + '#' + t);
        render();
    }
    function mount() {
        const app = $('app');
        if ($('mtabs')) return;
        const nav = document.createElement('nav');
        nav.className = 'mtabs'; nav.id = 'mtabs';
        nav.innerHTML = [['orders', 'fa-receipt', '주문 관리'], ['settle', 'fa-sack-dollar', '정산 관리'], ['mkt', 'fa-chart-column', '마케팅 분석'], ['sheets', 'fa-music', '악보 관리']]
            .map(([k, ic, n]) => `<button data-t="${k}"><i class="fas ${ic}"></i>${n}</button>`).join('');
        const pane = document.createElement('div'); pane.id = 'salesPane';
        app.prepend(nav, pane);
        nav.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); });
        pane.addEventListener('click', onClick);
        pane.addEventListener('change', onChange);
        let tq = 0;
        pane.addEventListener('input', e => {
            if (e.target.matches('[data-oq]')) { clearTimeout(tq); const v = e.target.value; tq = setTimeout(() => { ST.o.q = v; ST.o.page = 1; render().then(() => { const i = document.querySelector('[data-oq]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }); }, 250); }
        });
    }
    function onClick(e) {
        const P = e.target.closest('[data-pseg] [data-p]');
        if (P) { const k = P.closest('[data-pseg]').dataset.pseg, s = ST[k]; s.period = P.dataset.p; if (k === 'o') s.page = 1; render(); return; }
        const os = e.target.closest('[data-oseg] [data-v]');
        if (os) { ST.o[os.closest('[data-oseg]').dataset.oseg] = os.dataset.v; ST.o.page = 1; render(); return; }
        if (e.target.closest('[data-odd]')) {   // 결제 대기·실패 펼치기 = 확인. 새로 생긴 게 실패뿐이면 실패 목록부터
            const o = ST.o; o.odd = !o.odd; o.page = 1; o.open = null;
            if (o.odd) { const nw = newOdd(); o.status = nw.length && nw.every(x => x.status !== 'pending') ? 'failed' : 'pending'; seeOdd(); }
            else { o.status = 'paid'; oddPrev = oddSeen; }
            render(); return;
        }
        const pg = e.target.closest('[data-opage]');
        if (pg) {   // 쪽을 넘기면 목록 맨 위가 보이게
            if (pg.disabled || pg.classList.contains('on')) return;
            ST.o.page = +pg.dataset.opage; ST.o.open = null;
            render().then(() => { const w = document.querySelector('#salesPane .sl-tw'); if (w && w.getBoundingClientRect().top < 70) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
            return;
        }
        const su = e.target.closest('[data-sseg] [data-u]'); if (su) { Object.assign(ST.s, { unit: su.dataset.u, sel: null, ym: null, yy: null }); render(); return; }
        const smo = e.target.closest('[data-smo]'); if (smo) { Object.assign(ST.s, { unit: 'month', sel: smo.dataset.smo, mo: smo.dataset.smo, ym: null, yy: null }); render(); return; }
        const sk = e.target.closest('[data-sk]'); if (sk) { Object.assign(ST.s, { sel: sk.dataset.sk, ym: null, yy: null }); render(); return; }
        // 미니 달력 — 앞뒤 달·해, 날짜(지나간 날만 단추), 연 단위의 달, '이날 주문 목록 보기'
        const cn = e.target.closest('[data-cnav]');
        if (cn) {
            const st = +cn.dataset.step;
            if (cn.dataset.cnav === 'o') ST.c.ym = addMonths(ST.c.ym, st);
            else if (ST.s.unit === 'year') ST.s.yy = String(+ST.s.view + st);
            else ST.s.ym = addMonths(ST.s.view, st);
            render(); return;
        }
        const cd = e.target.closest('[data-cd]');
        if (cd) {
            const k = cd.dataset.cd;
            if (k > today()) return;
            if (tab === 'orders') { ST.c.sel = k; ST.c.ym = k.slice(0, 7); }
            else {   // 그날이 든 칸(단위)을 고른다. 칠한 기간이 지금 보는 달에 걸리면 달은 그대로
                const s = ST.s, v = s.view; s.sel = bkey(k, s.unit);
                const [a, b] = selRange(s.unit, s.sel);
                s.ym = b < v + '-01' || a > lastDay(v) ? null : v;
            }
            render(); return;
        }
        const cmo = e.target.closest('[data-cmo]'); if (cmo) { Object.assign(ST.s, { unit: 'month', sel: cmo.dataset.cmo, ym: null, yy: null }); render(); return; }
        const cg = e.target.closest('[data-cgo]');
        if (cg) {
            Object.assign(ST.o, { period: 'custom', from: cg.dataset.cgo, to: cg.dataset.cgo, page: 1, odd: false, status: 'paid', open: null });
            render().then(() => { const w = document.querySelector('#salesPane .sl-tw'); if (w) w.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
            return;
        }
        const mv = e.target.closest('[data-mseg] [data-mv]'); if (mv) { if (mv.dataset.mv === 'recent') ST.m.sort = 'recent'; else if (ST.m.sort === 'recent') { ST.m.sort = 'orders'; ST.m.dir = -1; } render(); return; }
        const mg = e.target.closest('[data-mgrp] [data-g]'); if (mg) { if (ST.m.grp !== mg.dataset.g) { ST.m.grp = mg.dataset.g; ST.m.cat = ''; store.set('mktGrp', ST.m.grp); } render(); return; }
        const mc = e.target.closest('[data-mcat]'); if (mc) { ST.m.cat = ST.m.cat === mc.dataset.mcat ? '' : mc.dataset.mcat; render(); return; }
        const ms = e.target.closest('[data-msort]'); if (ms) { const k = ms.dataset.msort; if (ST.m.sort === k) ST.m.dir *= -1; else { ST.m.sort = k; ST.m.dir = k === 'title' ? 1 : -1; } render(); return; }
        if (e.target.closest('[data-reload]')) { loaded = false; loading = null; traffic = null; backfilled = false; render(); return; }
        const tr = e.target.closest('tr[data-oid]');
        if (tr && !e.target.closest('a')) { ST.o.open = ST.o.open === tr.dataset.oid ? null : tr.dataset.oid; render(); }
    }
    function onChange(e) {
        const t = e.target;
        if (t.matches('[data-otest]')) { ST.o.test = t.checked; ST.o.page = 1; }
        else if (t.matches('[data-stest]')) ST.s.test = t.checked;
        else if (t.matches('[data-mall]')) ST.m.all = t.checked;
        else if (t.matches('[data-fee]')) { ST.s.fee = Math.max(0, Math.min(20, +t.value || 0)); store.set('feeRate', ST.s.fee); }
        else if (t.matches('[data-pfrom]')) ST[t.dataset.pfrom].from = t.value;
        else if (t.matches('[data-pto]')) ST[t.dataset.pto].to = t.value;
        else return;
        render();
    }

    // 다른 기기에서 본 뒤 이 창으로 돌아오면 느낌표를 다시 맞춘다
    document.addEventListener('visibilitychange', async () => {
        if (document.visibilityState !== 'visible' || !sb || !loaded) return;
        if (await pullSeen()) { bang(); if (tab === 'orders' && !ST.o.odd) render(); }
    });
    function start(client, opt) {
        sb = client;
        css();
        mount();
        const h = location.hash.slice(1);
        setTab(opt && opt.edit ? 'sheets' : (['orders', 'settle', 'mkt', 'sheets'].includes(h) ? h : 'orders'), false);
    }
    window.adminSales = { start, setTab, _st: ST };
})();
