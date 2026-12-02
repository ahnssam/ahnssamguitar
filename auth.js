/* ================================================================
   안쌤의 기타나무숲 — Auth (Supabase)
   - Loads Supabase JS SDK from CDN
   - Injects login button into .auth-slot (or fallback anchors)
   - Injects login/signup modal
   - Manages session state across all pages
   ================================================================ */
(function () {
    'use strict';

    const SUPABASE_URL = 'https://qpcbrqgqylxkgdwoflku.supabase.co';
    const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5rr-OZ7Sqjk1nXn59R7XnQ_HInATuSV';
    // SDK 를 여러 CDN 에서 순차 시도 — 한 CDN(예: jsDelivr)이 특정 네트워크에서
    // 막히거나 멈춰도 다음 CDN 으로 폴백한다. (작업실 등 일부 네트워크에서
    // jsDelivr 접속이 간헐적으로 실패해 랭킹이 "SDK 로드 대기"에서 멈추던 문제)
    const SDK_CDNS = [
        'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.74.0/dist/umd/supabase.min.js',
        'https://unpkg.com/@supabase/supabase-js@2.74.0/dist/umd/supabase.min.js',
        'https://esm.sh/@supabase/supabase-js@2.74.0/dist/umd/supabase.min.js'
    ];

    // ------------------------------------------------------------
    // Styles — injected once
    // ------------------------------------------------------------
    const CSS = `
.auth-btn {
    display: inline-flex; align-items: center; gap: 0.45rem;
    padding: 0.45rem 1rem;
    font-family: inherit; font-size: 0.88rem; font-weight: 600;
    color: var(--green-deep, #2a6b4a);
    background: #fff;
    border: 1.5px solid var(--green-mid, #52a872);
    border-radius: 999px;
    cursor: pointer;
    transition: all 0.18s ease;
    white-space: nowrap;
}
.auth-btn:hover {
    background: var(--green-dark, #3a8a5c);
    color: #fff;
    border-color: var(--green-dark, #3a8a5c);
}
.auth-btn .auth-btn-icon { font-size: 0.82rem; }

.auth-user {
    display: inline-flex; align-items: center; justify-content: center; gap: 0.55rem;
    padding: 0.35rem 0.9rem;
    font-family: inherit; font-size: 0.88rem; font-weight: 600;
    color: var(--green-deep, #2a6b4a);
    background: rgba(255,255,255,0.96);
    border: 1.5px solid var(--green-mid, #52a872);
    border-radius: 999px;
    cursor: pointer;
    position: relative;
    white-space: nowrap;
    max-width: 180px;
}
.auth-user .auth-user-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
}
.auth-user:hover { background: #fff; }
.auth-user .auth-user-avatar {
    width: 26px; height: 26px; border-radius: 50%;
    background: linear-gradient(135deg, var(--green-mid, #52a872), var(--green-deep, #2a6b4a));
    color: #fff;
    display: inline-flex; align-items: center; justify-content: center;
    font-weight: 700; font-size: 0.78rem;
    flex-shrink: 0;
    overflow: hidden;
    background-size: cover;
    background-position: center;
}
.auth-user .auth-user-avatar.has-image { background-image: var(--avatar-url, none); color: transparent; }
.auth-user-menu {
    position: absolute; top: calc(100% + 6px); right: 0;
    min-width: 180px;
    background: #fff;
    border: 1px solid rgba(0,0,0,0.08);
    border-radius: 10px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    padding: 0.4rem;
    display: none;
    z-index: 1002;
}
.auth-user-menu.open { display: block; }
.auth-user-menu button {
    width: 100%;
    padding: 0.55rem 0.75rem;
    text-align: left;
    font-family: inherit; font-size: 0.86rem; font-weight: 500;
    color: #2a3a35;
    background: transparent;
    border: none; border-radius: 6px;
    cursor: pointer;
}
.auth-user-menu button:hover { background: var(--green-faint, #e2f5ea); color: var(--green-deep, #2a6b4a); }
.auth-user-menu hr { border: none; border-top: 1px solid rgba(0,0,0,0.06); margin: 0.3rem 0; }

/* nav.scrolled variant — dark text on white nav */
nav.scrolled .auth-btn {
    background: var(--green-deep, #2a6b4a);
    color: #fff;
    border-color: var(--green-deep, #2a6b4a);
}
nav.scrolled .auth-btn:hover {
    background: var(--green-dark, #3a8a5c);
    border-color: var(--green-dark, #3a8a5c);
}

/* topbar (tools.html) — light bg */
.topbar .auth-slot .auth-btn {
    background: #fff;
    color: var(--green-deep, #2a6b4a);
    border-color: var(--green-mid, #52a872);
}
.topbar .auth-slot .auth-btn:hover {
    background: var(--green-dark, #3a8a5c);
    color: #fff;
    border-color: var(--green-dark, #3a8a5c);
}
.topbar .auth-slot .auth-user {
    background: #fff;
    color: var(--green-deep, #2a6b4a);
    border-color: var(--green-mid, #52a872);
}
.topbar .auth-slot .auth-user:hover { background: var(--green-faint, #e2f5ea); }

/* ---------- Modal ---------- */
.auth-overlay {
    position: fixed; inset: 0;
    background: rgba(18, 34, 26, 0.55);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: none;
    /* 위에 붙여 둔다 — 회원가입 탭이 더 길어서, 가운데 정렬이면 탭을 바꿀 때 구글 단추·탭이 들썩였다 (2026-11-14) */
    align-items: flex-start; justify-content: center;
    z-index: 10000;
    padding: max(1rem, 7vh) 1rem 1rem;
    overflow-y: auto;
}
.auth-overlay.open { display: flex; }
.auth-modal {
    width: 100%; max-width: 420px;
    background: #fff;
    border-radius: 16px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.32);
    overflow: hidden;
    font-family: inherit;
    color: #1e2a24;
}
.auth-modal-header {
    position: relative;
    padding: 0.8rem 0.8rem 0;
    min-height: 36px;
    text-align: center;
}
.auth-modal-close {
    position: absolute; top: 0.8rem; right: 0.8rem;
    width: 32px; height: 32px;
    border: none; background: transparent;
    color: rgba(0,0,0,0.4);
    font-size: 1.1rem;
    cursor: pointer;
    border-radius: 6px;
}
.auth-modal-close:hover { background: rgba(0,0,0,0.06); color: rgba(0,0,0,0.7); }
.auth-modal-title {
    font-size: 1.25rem; font-weight: 800;
    color: var(--green-deep, #2a6b4a);
    letter-spacing: 0.02em;
    margin-bottom: 0.3rem;
}
.auth-modal-sub {
    font-size: 0.88rem; font-weight: 500;
    color: rgba(0,0,0,0.55);
    line-height: 1.4;
}

/* 2026-11-14 사용자: 휴대폰에서 이메일 칸이 먼저 보이고 키보드가 바로 떠서 →
   맨 위 구글 → '또는' → 이메일 로그인 | 회원가입 탭 → 입력칸 순서로 */
.auth-tabs {
    display: flex;
    margin: 0 0 1rem;
    background: var(--green-faint, #e2f5ea);
    border-radius: 10px;
    padding: 4px;
}
.auth-tab {
    flex: 1;
    padding: 0.55rem 0.8rem;
    font-family: inherit; font-size: 0.88rem; font-weight: 600;
    color: var(--green-deep, #2a6b4a);
    background: transparent;
    border: none; border-radius: 7px;
    cursor: pointer;
    transition: all 0.15s ease;
}
.auth-tab.active {
    background: #fff;
    color: var(--green-deep, #2a6b4a);
    box-shadow: 0 2px 6px rgba(42,107,74,0.14);
}

.auth-body { padding: 0.5rem 1.6rem 1.6rem; }

.auth-oauth {
    display: grid; grid-template-columns: 1fr; gap: 0.6rem;
}
.auth-oauth-btn {
    display: flex; align-items: center; justify-content: center; gap: 0.5rem;
    width: 100%;
    padding: 0.85rem 0.8rem;
    font-family: inherit; font-size: 0.88rem; font-weight: 600;
    background: #fff;
    color: #2a3a35;
    border: 1px solid rgba(0,0,0,0.14);
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.15s ease;
}
.auth-oauth-btn:hover { background: rgba(0,0,0,0.03); border-color: rgba(0,0,0,0.22); }
.auth-oauth-btn.google { color: #1a1a1a; }
.auth-oauth-btn.kakao { background: #FEE500; color: #3a2c00; border-color: #FEE500; }
.auth-oauth-btn.kakao:hover { background: #f4d900; border-color: #f4d900; }
.auth-oauth-icon { width: 18px; height: 18px; flex-shrink: 0; }

.auth-divider {
    display: flex; align-items: center; gap: 0.6rem;
    margin: 1rem 0;
    font-size: 0.78rem; font-weight: 500;
    color: rgba(0,0,0,0.4);
}
.auth-divider::before, .auth-divider::after {
    content: ""; flex: 1; height: 1px;
    background: rgba(0,0,0,0.1);
}

.auth-form { display: flex; flex-direction: column; gap: 0.7rem; }
.auth-field { display: flex; flex-direction: column; gap: 0.3rem; }
.auth-field-nickname { margin-bottom: 1.6rem; }
.auth-pw-rules { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.15rem; }
.auth-pw-rules span { font-size: 0.72rem; padding: 0.12rem 0.5rem; border-radius: 999px; color: rgba(0,0,0,0.5); background: rgba(0,0,0,0.05); }
.auth-pw-rules span::before { content: '○ '; }
.auth-pw-rules span.ok { color: #2a6b4a; background: #e2f5ea; font-weight: 600; }
.auth-pw-rules span.ok::before { content: '✓ '; }
/* 비밀번호 재설정 메일 링크로 돌아왔을 때 — '새 비밀번호 정하기' (2026-11-11) */
.auth-recovery-head { display: none; padding: 0.5rem 2.4rem 0; }
.auth-overlay.auth-recovery .auth-recovery-head { display: block; }
.auth-overlay.auth-recovery .auth-tabs { display: none; }
.auth-overlay.auth-recovery .auth-body { min-height: 0; }
.auth-field-confirm { display: none; }
.auth-overlay.auth-recovery .auth-field-confirm { display: flex; }
.auth-input[readonly] { color: rgba(0,0,0,0.55); background: rgba(0,0,0,0.04); }
.auth-label { font-size: 0.8rem; font-weight: 600; color: rgba(0,0,0,0.7); }
.auth-input {
    padding: 0.75rem 0.9rem;
    font-family: inherit; font-size: 0.95rem;
    color: #1e2a24;
    background: #f8faf7;
    border: 1.5px solid rgba(0,0,0,0.1);
    border-radius: 9px;
    outline: none;
    transition: all 0.15s ease;
    -webkit-appearance: none;
}
.auth-input:focus {
    background: #fff;
    border-color: var(--green-mid, #52a872);
    box-shadow: 0 0 0 3px rgba(82,168,114,0.14);
}
.auth-submit {
    padding: 0.85rem 1rem;
    font-family: inherit; font-size: 0.95rem; font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--green-mid, #52a872), var(--green-deep, #2a6b4a));
    border: none;
    border-radius: 10px;
    cursor: pointer;
    margin-top: 0.4rem;
    transition: all 0.15s ease;
    letter-spacing: 0.02em;
}
.auth-submit:hover:not(:disabled) { filter: brightness(1.08); }
.auth-submit:disabled { opacity: 0.55; cursor: not-allowed; }

.auth-msg {
    margin-top: 0.7rem;
    padding: 0.6rem 0.8rem;
    font-size: 0.82rem; font-weight: 500;
    border-radius: 8px;
    display: none;
}
.auth-msg.show { display: block; }
.auth-msg.error { background: #fdecec; color: #a3322c; }
.auth-msg.success { background: #e6f5ec; color: #1e6b42; }

.auth-footer-link {
    display: block;
    margin-top: 0.8rem;
    text-align: center;
    font-size: 0.82rem;
    color: var(--green-deep, #2a6b4a);
    background: none; border: none;
    cursor: pointer;
    font-family: inherit;
    text-decoration: underline;
}
.auth-footer-link:hover { color: var(--green-dark, #3a8a5c); }
/* 비회원 주문 조회 줄 (2026-11-27 사용자: 비회원으로 산 손님이 다시 받는 곳을 못 찾음 — 로그인 창 맨 아래에) */
.auth-guest-link {
    display: flex; align-items: center; justify-content: center; gap: 0.35rem; flex-wrap: wrap;
    margin-top: 1rem; padding-top: 0.9rem;
    border-top: 1px solid rgba(42, 107, 74, 0.14);
    font-size: 0.84rem; color: #5d6b62; text-decoration: none; text-align: center;
}
.auth-guest-link b { color: var(--green-deep, #2a6b4a); font-weight: 700; }
.auth-guest-link i { font-size: 0.7rem; color: var(--green-deep, #2a6b4a); }
.auth-guest-link:hover b { text-decoration: underline; }

@media (max-width: 480px) {
    .auth-modal { max-width: 100%; }
    .auth-oauth { grid-template-columns: 1fr; }
}

/* ===== DARK MODE ===== */
:root[data-theme="dark"] .auth-modal {
    background: #1d2a26;
    color: #e8f0ec;
    box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6);
}
:root[data-theme="dark"] .auth-modal-title { color: #d8e8df; }
:root[data-theme="dark"] .auth-modal-sub { color: rgba(232, 240, 236, 0.55); }
:root[data-theme="dark"] .auth-modal-close { color: rgba(232, 240, 236, 0.5); }
:root[data-theme="dark"] .auth-modal-close:hover {
    background: rgba(255, 255, 255, 0.06);
    color: rgba(232, 240, 236, 0.9);
}
:root[data-theme="dark"] .auth-tabs { background: rgba(255, 255, 255, 0.05); }
:root[data-theme="dark"] .auth-tab { color: rgba(232, 240, 236, 0.7); }
:root[data-theme="dark"] .auth-tab.active {
    background: rgba(82, 168, 114, 0.2);
    color: #d8e8df;
    box-shadow: none;
}
:root[data-theme="dark"] .auth-oauth-btn {
    background: rgba(255, 255, 255, 0.05);
    color: #d8e8df;
    border-color: rgba(180, 230, 200, 0.18);
}
:root[data-theme="dark"] .auth-oauth-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(180, 230, 200, 0.32);
}
:root[data-theme="dark"] .auth-oauth-btn.google { color: #e8f0ec; }
:root[data-theme="dark"] .auth-oauth-btn.kakao {
    background: #FEE500;
    color: #3a2c00;
}
:root[data-theme="dark"] .auth-divider { color: rgba(232, 240, 236, 0.4); }
:root[data-theme="dark"] .auth-divider::before,
:root[data-theme="dark"] .auth-divider::after {
    background: rgba(180, 230, 200, 0.14);
}
:root[data-theme="dark"] .auth-label { color: rgba(232, 240, 236, 0.78); }
:root[data-theme="dark"] .auth-guest-link { color: rgba(232, 240, 236, 0.6); border-top-color: rgba(180, 230, 200, 0.14); }
:root[data-theme="dark"] .auth-guest-link b, :root[data-theme="dark"] .auth-guest-link i { color: #9be0b6; }
:root[data-theme="dark"] .auth-pw-rules span { color: rgba(232, 240, 236, 0.55); background: rgba(255, 255, 255, 0.06); }
:root[data-theme="dark"] .auth-pw-rules span.ok { color: #9be0b6; background: rgba(82, 168, 114, 0.18); }
:root[data-theme="dark"] .auth-input[readonly] { color: rgba(232, 240, 236, 0.55); background: rgba(255, 255, 255, 0.02); }
:root[data-theme="dark"] .auth-input {
    background: rgba(255, 255, 255, 0.04);
    color: #e8f0ec;
    border-color: rgba(180, 230, 200, 0.18);
}
:root[data-theme="dark"] .auth-input:focus {
    background: rgba(255, 255, 255, 0.08);
    border-color: var(--green-mid);
}
:root[data-theme="dark"] .auth-msg.error { background: rgba(180, 60, 60, 0.18); color: #f4a8a4; }
:root[data-theme="dark"] .auth-msg.success { background: rgba(82, 168, 114, 0.18); color: #b5e6c8; }
:root[data-theme="dark"] .auth-user-menu {
    background: #1d2a26;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
}
:root[data-theme="dark"] .auth-user-menu button { color: #d8e8df; }
:root[data-theme="dark"] .auth-user-menu button:hover {
    background: rgba(82, 168, 114, 0.18);
    color: #fff;
}
:root[data-theme="dark"] .auth-user-menu hr {
    border-top-color: rgba(180, 230, 200, 0.14);
}
`;

    // ------------------------------------------------------------
    // Modal HTML
    // ------------------------------------------------------------
    const MODAL_HTML = `
<div class="auth-overlay" id="authOverlay" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
    <div class="auth-modal" role="document">
        <div class="auth-modal-header">
            <button class="auth-modal-close" aria-label="닫기" data-auth-action="close">&times;</button>
            <div class="auth-recovery-head">
                <div class="auth-modal-title" id="authModalTitle">새 비밀번호 정하기</div>
                <div class="auth-modal-sub">앞으로 로그인할 때 쓸 비밀번호를 새로 정해 주세요.</div>
            </div>
        </div>
        <div class="auth-body">
            <div class="auth-oauth">
                <button class="auth-oauth-btn google" data-auth-action="oauth-google" type="button">
                    <svg class="auth-oauth-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    <span>Google로 계속하기</span>
                </button>
            </div>
            <div class="auth-divider">또는</div>
            <div class="auth-tabs" role="tablist">
                <button class="auth-tab active" data-auth-tab="login" role="tab">이메일 로그인</button>
                <button class="auth-tab" data-auth-tab="signup" role="tab">회원가입</button>
            </div>
            <form class="auth-form" id="authForm">
                <div class="auth-field">
                    <label class="auth-label" for="authEmail">이메일</label>
                    <input class="auth-input" id="authEmail" type="email" autocomplete="email" required placeholder="you@example.com">
                </div>
                <div class="auth-field">
                    <label class="auth-label" for="authPassword" id="authPasswordLabel">비밀번호</label>
                    <input class="auth-input" id="authPassword" type="password" autocomplete="current-password" required minlength="6" placeholder="비밀번호">
                    <div class="auth-pw-rules" id="authPwRules" style="display:none;" aria-live="polite">
                        <span data-rule="len">9자 이상</span><span data-rule="upper">대문자</span><span data-rule="lower">소문자</span><span data-rule="digit">숫자</span><span data-rule="special">특수문자</span>
                    </div>
                </div>
                <div class="auth-field auth-field-confirm">
                    <label class="auth-label" for="authPassword2">새 비밀번호 확인</label>
                    <input class="auth-input" id="authPassword2" type="password" autocomplete="new-password" placeholder="같은 비밀번호를 한 번 더">
                </div>
                <div class="auth-field auth-field-nickname" style="display:none;">
                    <label class="auth-label" for="authNickname">닉네임</label>
                    <input class="auth-input" id="authNickname" type="text" autocomplete="nickname" maxlength="20" placeholder="사이트에 표시될 이름">
                </div>
                <button class="auth-submit" id="authSubmit" type="submit">로그인</button>
                <div class="auth-msg" id="authMsg"></div>
                <button class="auth-footer-link" type="button" data-auth-action="reset-password">비밀번호를 잊으셨나요?</button>
            </form>
            <a class="auth-guest-link" id="authGuestLink" href="/purchases.html#guest">비회원으로 사셨나요? <b>비회원 주문 조회</b> <i class="fas fa-chevron-right"></i></a>
        </div>
    </div>
</div>
`;

    // ------------------------------------------------------------
    // State
    // ------------------------------------------------------------
    let sb = null;
    let currentSession = null;
    let currentProfile = null;
    let currentMode = 'login';

    // ------------------------------------------------------------
    // Debug overlay — toggle by adding ?authdebug=1 to the URL.
    // Shows auth lifecycle on screen (for mobile where devtools are
    // hard to access). Lives until page navigation.
    // ------------------------------------------------------------
    const AUTH_DEBUG = (function() {
        try {
            return /[?&]authdebug=1/.test(window.location.search) ||
                   window.localStorage.getItem('authdebug') === '1';
        } catch (e) { return false; }
    })();
    const AUTH_JS_VERSION = 'v4-implicit-timeout';
    let _debugEl = null;
    function debugLog(msg) {
        try { console.log('[auth]', msg); } catch (e) {}
        if (!AUTH_DEBUG) return;
        if (!_debugEl) {
            _debugEl = document.createElement('div');
            _debugEl.id = 'authDebug';
            _debugEl.style.cssText = 'position:fixed;bottom:0;left:0;right:0;max-height:45vh;overflow:auto;background:rgba(0,0,0,0.88);color:#9ef08c;font:11px/1.4 monospace;padding:8px 10px;z-index:99999;white-space:pre-wrap;word-break:break-all;';
            const closeBtn = document.createElement('button');
            closeBtn.textContent = '×';
            closeBtn.style.cssText = 'position:absolute;top:2px;right:6px;background:none;border:none;color:#fff;font-size:18px;cursor:pointer;';
            closeBtn.onclick = function() { _debugEl.remove(); try { localStorage.removeItem('authdebug'); } catch(e){} };
            _debugEl.appendChild(closeBtn);
            if (document.body) document.body.appendChild(_debugEl);
            else document.addEventListener('DOMContentLoaded', () => document.body.appendChild(_debugEl));
        }
        const line = document.createElement('div');
        const t = new Date().toISOString().slice(11, 19);
        line.textContent = '[' + t + '] ' + msg;
        _debugEl.appendChild(line);
        _debugEl.scrollTop = _debugEl.scrollHeight;
    }
    // Persist debug mode once activated so it survives OAuth redirect
    if (AUTH_DEBUG) { try { localStorage.setItem('authdebug', '1'); } catch(e) {} }

    // Immediate marker: confirms this auth.js version is the one running.
    // If the overlay doesn't appear, the file is cached or not deployed.
    function showDebugOverlayNow() {
        if (!AUTH_DEBUG) return;
        function attach() {
            if (document.getElementById('authDebug')) return;
            debugLog('auth.js loaded — ' + AUTH_JS_VERSION);
            debugLog('UA: ' + navigator.userAgent.slice(0, 90));
            debugLog('URL: ' + window.location.href.slice(0, 200));
        }
        if (document.body) attach();
        else document.addEventListener('DOMContentLoaded', attach);
    }
    showDebugOverlayNow();

    // ------------------------------------------------------------
    // Bootstrap helpers
    // ------------------------------------------------------------
    // 한 CDN 에서 SDK 로드 시도 — 타임아웃 포함(멈춘 연결이 영영 대기하지
    // 않도록). 성공/실패/타임아웃 중 하나로 반드시 결판난다.
    function loadOneSDK(src, timeoutMs) {
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            let done = false;
            const finish = (ok, err) => {
                if (done) return; done = true;
                clearTimeout(timer);
                s.onload = s.onerror = null;
                if (ok) resolve(); else { try { s.remove(); } catch (e) {} reject(err); }
            };
            const timer = setTimeout(function () {
                finish(false, new Error('timeout: ' + src));
            }, timeoutMs || 7000);
            s.onload = function () {
                if (window.supabase && window.supabase.createClient) finish(true);
                else finish(false, new Error('loaded but no createClient: ' + src));
            };
            s.onerror = function () { finish(false, new Error('load error: ' + src)); };
            document.head.appendChild(s);
        });
    }
    async function loadSDK() {
        if (window.supabase && window.supabase.createClient) return;
        let lastErr = null;
        for (let i = 0; i < SDK_CDNS.length; i++) {
            try {
                await loadOneSDK(SDK_CDNS[i], 7000);
                if (window.supabase && window.supabase.createClient) {
                    debugLog('SDK loaded via ' + SDK_CDNS[i]);
                    return;
                }
            } catch (e) {
                lastErr = e;
                debugLog('SDK CDN failed (' + (i + 1) + '/' + SDK_CDNS.length + '): ' + (e && e.message));
            }
        }
        throw lastErr || new Error('all Supabase SDK CDNs failed');
    }

    function injectStyles() {
        if (document.getElementById('auth-styles')) return;
        const style = document.createElement('style');
        style.id = 'auth-styles';
        style.textContent = CSS;
        document.head.appendChild(style);
    }

    function injectModal() {
        if (document.getElementById('authOverlay')) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = MODAL_HTML.trim();
        document.body.appendChild(wrap.firstElementChild);
        wireModal();
    }

    function findAuthSlots() {
        // Ensure the canonical navbar slot exists (main site pages)
        const navbar = document.querySelector('nav#navbar');
        if (navbar && !navbar.querySelector('.auth-slot')) {
            const social = navbar.querySelector('.nav-social');
            if (social) {
                const s = document.createElement('div');
                s.className = 'auth-slot';
                s.style.display = 'inline-flex';
                s.style.alignItems = 'center';
                social.parentNode.insertBefore(s, social);
            }
        }
        // Ensure the tools.html topbar slot exists
        const topbar = document.querySelector('.topbar');
        if (topbar && !topbar.querySelector('.auth-slot')) {
            const mv = topbar.querySelector('.master-vol');
            if (mv) {
                const s = document.createElement('div');
                s.className = 'auth-slot';
                s.style.display = 'inline-flex';
                s.style.alignItems = 'center';
                s.style.marginRight = '0.8rem';
                mv.parentNode.insertBefore(s, mv);
            }
        }
        // Return ALL .auth-slot elements (includes any manually-placed ones like .mobile-auth-slot)
        return Array.from(document.querySelectorAll('.auth-slot'));
    }

    // ------------------------------------------------------------
    // UI render
    // ------------------------------------------------------------
    function renderSlot() {
        const slots = findAuthSlots();
        if (slots.length === 0) return;
        slots.forEach((slot) => {
            slot.innerHTML = '';
            if (currentSession) {
                const userMeta = (currentSession.user && currentSession.user.user_metadata) || {};
                const nick = (currentProfile && currentProfile.nickname) ||
                             userMeta.nickname ||
                             (currentSession.user.email || '').split('@')[0];
                const initial = (nick || '?').trim().charAt(0).toUpperCase();
                const avatarUrl = (currentProfile && currentProfile.avatar_url) ||
                                  userMeta.avatar_url ||
                                  userMeta.picture || '';
                const avatarAttrs = avatarUrl
                    ? `class="auth-user-avatar has-image" style="--avatar-url: url('${avatarUrl.replace(/'/g, "\\'")}')" aria-label="${escapeHtml(initial)}"`
                    : `class="auth-user-avatar"`;
                const avatarContent = avatarUrl ? '' : escapeHtml(initial);
                // 운영자(본인) 계정에서만 노출되는 메뉴 — 악보관리(마이페이지 자리), 프리셋 빌더, 안쌤갤러리(2026-11-16, 커맨드센터 대시보드와 같은 글)
                const OWNER_EMAILS = ['steveq2568@gmail.com'];
                const isOwner = OWNER_EMAILS.indexOf(
                    String((currentSession.user && currentSession.user.email) || '').toLowerCase()
                ) !== -1;
                // 설치한 앱(Google Play)에서는 '구매한 악보'(악보 판매 사이트로 이어짐)를 메뉴에서 뺀다
                const isApp = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
                const container = document.createElement('div');
                container.style.position = 'relative';
                container.style.display = 'inline-flex';
                container.innerHTML = `
                    <button class="auth-user" type="button" aria-haspopup="menu">
                        <span ${avatarAttrs}>${avatarContent}</span>
                        <span class="auth-user-name">${escapeHtml(nick)}</span>
                    </button>
                    <div class="auth-user-menu" role="menu">
                        ${isApp ? '' : '<button type="button" data-auth-action="purchases">구매한 악보</button>'}
                        ${isOwner
                            ? '<button type="button" data-auth-action="sheets">악보관리</button><button type="button" data-auth-action="builder">프리셋 빌더</button><button type="button" data-auth-action="gallery">안쌤갤러리</button>'
                            : '<button type="button" data-auth-action="mypage">마이페이지</button>'}
                        <button type="button" data-auth-action="change-nickname">닉네임 변경</button>
                        <hr>
                        <button type="button" data-auth-action="signout">로그아웃</button>
                    </div>
                `;
                const userBtn = container.querySelector('.auth-user');
                const menu = container.querySelector('.auth-user-menu');
                userBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    menu.classList.toggle('open');
                });
                document.addEventListener('click', () => menu.classList.remove('open'));
                menu.addEventListener('click', (e) => {
                    const action = e.target.closest('[data-auth-action]');
                    if (!action) return;
                    const a = action.getAttribute('data-auth-action');
                    menu.classList.remove('open');
                    if (a === 'signout') signOut();
                    else if (a === 'change-nickname') promptNicknameChange();
                    else if (a === 'mypage') goToMypage();
                    else if (a === 'sheets') window.location.href = '/admin/sheets.html';
                    else if (a === 'purchases') window.location.href = '/purchases.html';
                    else if (a === 'builder') window.location.href = '/presets-builder.html';
                    else if (a === 'gallery') window.location.href = '/admin/gallery.html';
                });
                slot.appendChild(container);
            } else {
                const btn = document.createElement('button');
                btn.className = 'auth-btn';
                btn.type = 'button';
                btn.innerHTML = '<i class="fas fa-user auth-btn-icon"></i><span>로그인</span>';
                btn.addEventListener('click', () => {
                    openModal('login');
                    // If this click came from within the mobile hamburger menu, also close it
                    if (slot.classList.contains('mobile-auth-slot')) {
                        try {
                            const mm = document.getElementById('mobileMenu');
                            if (mm) mm.classList.remove('open');
                        } catch (e) {}
                    }
                });
                slot.appendChild(btn);
            }
        });
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    // ------------------------------------------------------------
    // Modal
    // ------------------------------------------------------------
    // 터치 화면이 있는 기기인지 — 입력칸에 커서를 넣으면 화면 키보드가 바로 튀어 올라온다.
    // 예전엔 '(hover: none) and (pointer: coarse)' 하나로만 봤는데, 일부 폰(삼성 인터넷·S펜 기기 등)은
    // 마우스가 있는 것처럼 대답해서 휴대폰에서도 키보드가 떴다(2026-11-14 사용자). 여러 신호 중 하나라도
    // 터치면 터치 기기로 본다.
    function _hasTouch() {
        try {
            if (navigator.maxTouchPoints > 0) return true;
            if (window.matchMedia('(any-pointer: coarse)').matches) return true;
            if (window.matchMedia('(hover: none)').matches) return true;
        } catch (e) {}
        return ('ontouchstart' in window);
    }

    // ---- 뒤로 가기 = 창 닫기 (2026-11-14 사용자: 휴대폰에서 로그인 창이 떠 있을 때 뒤로 가기를 누르면
    // 창이 아니라 페이지가 뒤로 갔다) ----
    // 창을 열 때 주소는 그대로 두고 방문 기록을 한 칸 넣는다. 뒤로 가기를 누르면 그 칸이 빠지면서 창만 닫힌다.
    // X·바깥·Esc·로그인 성공으로 닫을 때는 넣은 칸을 우리가 빼 준다(안 빼면 다음 뒤로 가기가 헛돈다).
    // 주소가 그대로라, 이 칸 때문에 생긴 popstate 는 다른 페이지 라우터(악보요청·월드컵·연습도구)가
    // 모르게 먼저 받아서 막는다(capture).
    let _histOn = false;    // 창을 열며 넣은 기록 칸이 지금 맨 위에 있음
    let _histSkip = 0;      // 우리가 부른 history.back() 이 만들 popstate — 삼킨다
    let _histDone = null;   // 그 popstate 를 기다리는 쪽
    function _histPush() {
        if (_histOn) return;
        try {
            window.history.pushState({ ahnAuthModal: 1 }, '');
            _histOn = true;
        } catch (e) {}
    }
    // 넣었던 기록 칸을 뺀다. 다 빠지면(또는 0.5초 안에 소식이 없으면) 끝나는 Promise.
    function _histPop() {
        if (!_histOn) return Promise.resolve();
        _histOn = false;
        const st = window.history.state;
        if (!st || !st.ahnAuthModal) return Promise.resolve();   // 그사이 다른 기록이 위에 올라감 — 건드리지 않음
        return new Promise((resolve) => {
            let done = false;
            const finish = () => { if (done) return; done = true; _histDone = null; resolve(); };
            _histSkip++;
            _histDone = finish;
            setTimeout(() => { if (!done) { _histSkip = 0; finish(); } }, 500);
            try { window.history.back(); } catch (e) { _histSkip = 0; finish(); }
        });
    }
    // 이 popstate 가 로그인 창 몫이면 처리하고 true. window 의 popstate 는 capture 로 걸어도 먼저 걸린
    // 리스너가 먼저 받는다(Chrome 확인) — 그래서 auth.js 를 늦게 부르는 놀이터는 play.js 가 맨 먼저
    // 리스너를 걸어 두고 window.__ahnAuthPop 으로 넘겨준다(월드컵 결과 화면에서 새 판이 시작되지 않게).
    function _onPop(e) {
        if (_histSkip > 0) {
            _histSkip--;
            if (_histDone) _histDone();
            return true;
        }
        if (_histOn) {
            // 창이 떠 있을 때 누른 뒤로 가기 — 페이지는 그대로, 창만 닫는다
            _histOn = false;
            closeModal(true);
            return true;
        }
        return false;
    }
    window.__ahnAuthPop = _onPop;
    window.addEventListener('popstate', (e) => {
        if (_onPop(e)) e.stopImmediatePropagation();
    }, true);

    function openModal(mode) {
        currentMode = mode || 'login';
        updateModalMode();
        clearMsg();
        document.getElementById('authOverlay').classList.add('open');
        _histPush();
        // 로그인·회원가입 창은 어느 기기에서도 입력칸에 커서를 미리 넣지 않는다(2026-11-14 사용자:
        // 휴대폰에서 키보드가 저절로 뜸). 맨 위가 구글 단추라, 이메일로 할 사람만 칸을 눌러 쓴다.
        // '새 비밀번호 정하기'는 칠 것밖에 없는 창이라 컴퓨터(터치 없음)에서만 바로 커서를 넣는다.
        if (currentMode !== 'recovery' || _hasTouch()) return;
        setTimeout(() => {
            const first = document.getElementById('authPassword');
            if (first) first.focus();
        }, 60);
    }

    // fromBack = 뒤로 가기로 닫힘(기록 칸은 이미 빠짐). 그 밖에는 넣었던 칸을 빼고, 다 빠지면 끝나는 Promise.
    function closeModal(fromBack) {
        const ov = document.getElementById('authOverlay');
        if (ov) ov.classList.remove('open');
        // '새 비밀번호 정하기'는 한 번 닫으면 끝 — 다음에 열 때는 보통 로그인 창
        if (currentMode === 'recovery') {
            currentMode = 'login';
            updateModalMode();
            clearMsg();
        }
        return fromBack === true ? Promise.resolve() : _histPop();
    }

    // 비밀번호 재설정 메일 링크로 돌아온 사람에게 '새 비밀번호 정하기' 창을 띄운다 (2026-11-11).
    // 링크를 누르면 Supabase 가 그 계정으로 잠깐 로그인시켜 주므로, 여기서 updateUser 로 바꾼다.
    function openRecovery() {
        const ov = document.getElementById('authOverlay');
        if (!ov) return;
        if (currentMode === 'recovery' && ov.classList.contains('open')) return;
        const user = currentSession && currentSession.user;
        document.getElementById('authEmail').value = (user && user.email) || '';
        document.getElementById('authPassword').value = '';
        document.getElementById('authPassword2').value = '';
        openModal('recovery');
    }

    function updateModalMode() {
        const isSignup = currentMode === 'signup';
        const isRecovery = currentMode === 'recovery';
        const newPw = isSignup || isRecovery;   // 새 비밀번호를 만드는 창 → 강한 규칙
        const overlay = document.getElementById('authOverlay');
        if (overlay) overlay.classList.toggle('auth-recovery', isRecovery);
        document.querySelectorAll('.auth-tab').forEach((t) => {
            t.classList.toggle('active', t.getAttribute('data-auth-tab') === currentMode);
        });
        document.querySelector('.auth-field-nickname').style.display = isSignup ? '' : 'none';
        document.getElementById('authSubmit').textContent = isRecovery ? '새 비밀번호 저장' : (isSignup ? '회원가입' : '로그인');
        // 재설정 창에서는 이메일을 보여 주기만 한다(어느 계정인지 + 비밀번호 관리자용).
        const email = document.getElementById('authEmail');
        email.readOnly = isRecovery;
        email.required = !isRecovery;
        document.getElementById('authPasswordLabel').textContent = isRecovery ? '새 비밀번호' : '비밀번호';
        const pw = document.getElementById('authPassword');
        pw.setAttribute('autocomplete', newPw ? 'new-password' : 'current-password');
        // 새로 가입할 때·재설정할 때만 강한 비밀번호 규칙(2026-11-11). 로그인은 예전 가입자 비밀번호 그대로 받는다.
        pw.setAttribute('minlength', newPw ? String(PW_MIN) : '6');
        pw.setAttribute('placeholder', newPw ? '영문 대·소문자, 숫자, 특수문자 포함 9자 이상' : '비밀번호');
        document.getElementById('authPwRules').style.display = newPw ? '' : 'none';
        document.getElementById('authPassword2').required = isRecovery;
        updatePwRules();
        // 구글 단추와 '또는'은 맨 위라 로그인·회원가입 모두 보인다(탭을 바꿔도 창이 들썩이지 않게,
        // 구글로 처음 들어오면 그게 곧 가입). 새 비밀번호 정하기 창에서만 숨긴다.
        const oauth = document.querySelector('.auth-oauth');
        const divider = document.querySelector('.auth-divider');
        if (oauth) oauth.style.display = isRecovery ? 'none' : '';
        if (divider) divider.style.display = isRecovery ? 'none' : '';
        const forgotLink = document.querySelector('[data-auth-action="reset-password"]');
        if (forgotLink) forgotLink.style.display = newPw ? 'none' : '';
        // 비회원 주문 조회 줄: 새 비밀번호 정하기 창과 앱(Play 결제 정책 — 앱에서는 악보 판매로 이어지는 길을 막음)에서는 숨긴다
        const guest = document.getElementById('authGuestLink');
        const isApp = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        if (guest) guest.style.display = isRecovery || isApp ? 'none' : '';
    }

    function wireModal() {
        document.getElementById('authPassword').addEventListener('input', updatePwRules);
        const overlay = document.getElementById('authOverlay');
        // 입력칸에서 글자를 드래그하다 바깥에서 마우스를 놓아도 닫히지 않게 — 누른 곳과 뗀 곳이 모두 바깥일 때만 닫는다
        let downOutside = false;
        overlay.addEventListener('pointerdown', (e) => { downOutside = e.target === overlay; });
        overlay.addEventListener('click', (e) => {
            // 새 비밀번호를 치다가 바깥을 잘못 눌러 날아가지 않게, 재설정 창은 X·Esc 로만 닫는다
            if (e.target === overlay && downOutside && currentMode !== 'recovery') closeModal();
            downOutside = false;
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && overlay.classList.contains('open')) closeModal();
        });
        overlay.querySelectorAll('.auth-tab').forEach((t) => {
            t.addEventListener('click', () => {
                currentMode = t.getAttribute('data-auth-tab');
                updateModalMode();
                clearMsg();
            });
        });
        overlay.querySelectorAll('[data-auth-action]').forEach((el) => {
            el.addEventListener('click', () => {
                const action = el.getAttribute('data-auth-action');
                if (action === 'close') closeModal();
                else if (action === 'oauth-google') oauth('google');
                else if (action === 'reset-password') resetPassword();
            });
        });
        document.getElementById('authForm').addEventListener('submit', onSubmitForm);
        // 비회원 주문 조회: 다른 페이지면 구매 내역으로 가고, 이미 구매 내역 페이지면 창만 닫고 조회 칸으로 내려간다
        const guestLink = document.getElementById('authGuestLink');
        if (guestLink) guestLink.addEventListener('click', (e) => {
            if (!/\/purchases\.html$/.test(window.location.pathname)) return;
            e.preventDefault();
            closeModal().then(() => {
                const g = document.getElementById('guest');
                if (g) { g.hidden = false; g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
                const f = document.getElementById('lookOrder');
                if (f && !_hasTouch()) f.focus({ preventScroll: true });
            });
        });
    }

    function setMsg(text, kind) {
        const el = document.getElementById('authMsg');
        if (!el) return;
        el.textContent = text;
        el.className = 'auth-msg show ' + (kind || 'error');
    }
    function clearMsg() {
        const el = document.getElementById('authMsg');
        if (el) { el.textContent = ''; el.className = 'auth-msg'; }
    }

    // ------------------------------------------------------------
    // Auth actions
    // ------------------------------------------------------------
    async function onSubmitForm(e) {
        e.preventDefault();
        clearMsg();
        const email = document.getElementById('authEmail').value.trim();
        const password = document.getElementById('authPassword').value;
        const submitBtn = document.getElementById('authSubmit');
        submitBtn.disabled = true;
        try {
            if (currentMode === 'recovery') {
                const miss = pwMissing(password);
                if (miss.length) {
                    setMsg('비밀번호에 빠진 것: ' + miss.join(', ') + '. 영문 대문자·소문자, 숫자, 특수문자를 모두 넣어 9자 이상으로 만들어 주세요.', 'error');
                    document.getElementById('authPassword').focus();
                    return;
                }
                const pw2 = document.getElementById('authPassword2');
                if (pw2.value !== password) {
                    setMsg('두 칸의 비밀번호가 서로 달라요. 같은 비밀번호를 한 번 더 넣어 주세요.', 'error');
                    pw2.focus();
                    return;
                }
                const { error } = await sb.auth.updateUser({ password });
                if (error) { setMsg(humanError(error), 'error'); return; }
                document.getElementById('authPassword').value = '';
                pw2.value = '';
                updatePwRules();
                setMsg('새 비밀번호로 바꿨어요. 다음부터 이 비밀번호로 로그인하면 돼요.', 'success');
                setTimeout(() => { if (currentMode === 'recovery') closeModal(); }, 2500);
                return;
            }
            if (currentMode === 'signup') {
                const miss = pwMissing(password);
                if (miss.length) {
                    setMsg('비밀번호에 빠진 것: ' + miss.join(', ') + '. 영문 대문자·소문자, 숫자, 특수문자를 모두 넣어 9자 이상으로 만들어 주세요.', 'error');
                    document.getElementById('authPassword').focus();
                    return;
                }
                const nickname = document.getElementById('authNickname').value.trim();
                if (nickname.length < 2) {
                    setMsg('닉네임은 2자 이상 입력해주세요.', 'error');
                    return;
                }
                const { data, error } = await sb.auth.signUp({
                    email, password,
                    options: {
                        data: { nickname },
                        emailRedirectTo: pageUrl(false)
                    }
                });
                if (error) { setMsg(humanError(error), 'error'); return; }
                if (data.session) {
                    setMsg('가입 완료! 환영합니다.', 'success');
                    setTimeout(closeModal, 900);
                } else {
                    setMsg('입력하신 이메일로 인증 메일을 보냈어요. 메일함을 확인해주세요.', 'success');
                }
            } else {
                const { error } = await sb.auth.signInWithPassword({ email, password });
                if (error) { setMsg(humanError(error), 'error'); return; }
                setMsg('로그인 성공!', 'success');
                setTimeout(closeModal, 500);
            }
        } catch (err) {
            setMsg(humanError(err), 'error');
        } finally {
            submitBtn.disabled = false;
        }
    }

    // 로그인·메일 링크로 돌아올 주소. 페이지가 진짜 주소를 알려 주면(window.ahnssamPageUrl) 그걸 쓴다 —
    //   악보 상세는 주소창을 짧은 공유 주소 /t/<id8> 로 바꿔 두지만(2026-12-02), 돌아올 땐 tab-detail.html?id=… 로 와야
    //   로그인 토큰이 그대로 남는다(/t/ 페이지는 넘겨줄 때 ?code 를 떨어뜨림).
    function pageUrl(withSearch) {
        try { const u = window.ahnssamPageUrl && window.ahnssamPageUrl(); if (u) return u; } catch (e) {}
        return window.location.origin + window.location.pathname + (withSearch ? (window.location.search || '') : '');
    }

    async function oauth(provider) {
        clearMsg();
        // Preserve the current page + query string so the user lands back on
        // exactly the same tool / view after the OAuth round-trip.
        // e.g. /tools.html?tool=scales — keeps "스케일" panel active on return.
        const redirectTo = pageUrl(true);
        debugLog('oauth(' + provider + ') redirectTo=' + redirectTo);
        // 구글로 넘어가기 전에 창이 넣은 기록 칸을 뺀다(창은 그대로 보임). 안 빼면 돌아온 뒤
        // 뒤로 가기를 할 때 같은 페이지가 한 번 더 나온다.
        await _histPop();
        try {
            const { data, error } = await sb.auth.signInWithOAuth({
                provider,
                options: {
                    redirectTo,
                    queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
                    scopes: provider === 'kakao' ? 'profile_nickname profile_image' : undefined
                }
            });
            if (error) {
                debugLog('signInWithOAuth error: ' + error.message);
                setMsg(humanError(error), 'error');
                _histReopen();
            } else {
                debugLog('OAuth redirect URL: ' + (data && data.url ? data.url.slice(0, 120) : '(none)'));
            }
        } catch (err) {
            debugLog('oauth() threw: ' + (err && err.message));
            setMsg(humanError(err), 'error');
            _histReopen();
        }
    }
    // 구글로 못 넘어가서 창이 그대로 남았으면, 뒤로 가기로 다시 닫히게 기록 칸을 도로 넣는다
    function _histReopen() {
        const ov = document.getElementById('authOverlay');
        if (ov && ov.classList.contains('open')) _histPush();
    }

    async function resetPassword() {
        clearMsg();
        const email = (document.getElementById('authEmail').value || '').trim();
        if (!email) {
            setMsg('비밀번호 재설정 메일을 받을 이메일 주소를 입력하세요.', 'error');
            document.getElementById('authEmail').focus();
            return;
        }
        try {
            const { error } = await sb.auth.resetPasswordForEmail(email, {
                redirectTo: pageUrl(true)
            });
            if (error) { setMsg(humanError(error), 'error'); return; }
            setMsg('비밀번호 재설정 링크를 메일로 보냈어요.', 'success');
        } catch (err) {
            setMsg(humanError(err), 'error');
        }
    }

    function goToMypage() {
        // 도구 라우팅은 ?tool= 쿼리로 통일 (해시 X — 카톡 공유 호환).
        const path = window.location.pathname;
        if (path.endsWith('/tools.html') || path.endsWith('/tools')) {
            const want = window.location.origin + window.location.pathname + '?tool=mypage';
            const cur = window.location.origin + window.location.pathname + window.location.search;
            if (cur !== want || window.location.hash) {
                window.history.pushState(null, '', want);
            }
            // 라우터(tools.html)가 듣고 있는 popstate 를 깨워 패널 전환
            window.dispatchEvent(new PopStateEvent('popstate'));
        } else {
            window.location.href = '/tools.html?tool=mypage';
        }
    }

    async function signOut() {
        await sb.auth.signOut();
    }

    async function promptNicknameChange() {
        const current = (currentProfile && currentProfile.nickname) || '';
        const next = window.prompt('새 닉네임을 입력하세요 (2~20자)', current);
        if (next == null) return;
        const trimmed = next.trim();
        if (trimmed.length < 2 || trimmed.length > 20) {
            alert('닉네임은 2~20자로 입력해주세요.');
            return;
        }
        const uid = currentSession && currentSession.user && currentSession.user.id;
        if (!uid) return;
        const { error } = await sb.from('profiles').update({ nickname: trimmed }).eq('id', uid);
        if (error) {
            alert('닉네임 변경 중 오류가 발생했어요.\n' + error.message);
            return;
        }
        currentProfile = Object.assign({}, currentProfile, { nickname: trimmed });
        renderSlot();
    }

    // 회원가입 비밀번호 규칙 (2026-11-11 사용자 결정): 9자 이상 + 영문 대문자·소문자·숫자·특수문자 모두.
    // 이미 가입한 사람은 그대로 둔다 — 로그인 때는 검사하지 않는다.
    const PW_MIN = 9;
    const PW_RULES = [
        ['len', '9자 이상', (p) => p.length >= PW_MIN],
        ['upper', '대문자', (p) => /[A-Z]/.test(p)],
        ['lower', '소문자', (p) => /[a-z]/.test(p)],
        ['digit', '숫자', (p) => /[0-9]/.test(p)],
        ['special', '특수문자', (p) => /[!-\/:-@\[-`{-~]/.test(p)],
    ];
    function pwMissing(p) { return PW_RULES.filter(([, , ok]) => !ok(p || '')).map(([, name]) => name); }
    function updatePwRules() {
        const box = document.getElementById('authPwRules');
        const input = document.getElementById('authPassword');
        if (!box || !input) return;
        const p = input.value || '';
        PW_RULES.forEach(([key, , ok]) => {
            const el = box.querySelector('[data-rule="' + key + '"]');
            if (el) el.classList.toggle('ok', ok(p));
        });
    }

    function humanError(err) {
        const msg = (err && err.message) || String(err);
        const map = [
            [/different from the old password|same_password/i, '지금까지 쓰던 비밀번호와 다른 비밀번호로 정해 주세요.'],
            [/Auth session missing|session.*(expired|not found)|JWT expired/i, '재설정 링크의 시간이 지났어요. 로그인 창의 \'비밀번호를 잊으셨나요?\'로 메일을 다시 받아 주세요.'],
            [/Invalid login credentials/i, '이메일 또는 비밀번호가 올바르지 않아요.'],
            [/Email not confirmed/i, '이메일 인증이 필요해요. 받은 메일함을 확인해주세요.'],
            [/User already registered/i, '이미 가입된 이메일이에요. 로그인 탭을 이용해주세요.'],
            [/Password should (be at least|contain)|weak.?password/i, '비밀번호는 영문 대문자·소문자, 숫자, 특수문자를 모두 넣어 9자 이상이어야 해요.'],
            [/rate limit/i, '잠시 후 다시 시도해주세요.']
        ];
        for (const [re, ko] of map) {
            if (re.test(msg)) return ko;
        }
        return msg;
    }

    // ------------------------------------------------------------
    // Robustness helpers — 로그인 검증 요청이 멈춰버리는 상황 대비.
    // 일부 방문자 환경에선 보안/프라이버시 확장이나 제3자 요청 차단기가
    // setSession() 이 supabase.co 로 보내는 교차-출처 검증 요청을 조용히
    // 삼켜버린다. 타임아웃이 없으면 로그인 창만 다시 떠서 사용자는 영문을
    // 모른다. 아래 헬퍼로 (1) 대기 시간을 제한하고, (2) 검증이 막히면 이미
    // 받은 토큰(Supabase OAuth 콜백이 방금 발급한 신뢰 가능한 JWT)으로
    // 세션을 직접 구성해 로그인은 성사시킨다.
    // ------------------------------------------------------------
    function withTimeout(promise, ms, label) {
        let timer;
        const timeout = new Promise(function (_, reject) {
            timer = setTimeout(function () {
                reject(new Error((label || 'operation') + ' timed out after ' + ms + 'ms'));
            }, ms);
        });
        return Promise.race([promise, timeout]).finally(function () { clearTimeout(timer); });
    }

    function decodeJwtPayload(token) {
        try {
            const part = token.split('.')[1];
            const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
            const json = decodeURIComponent(
                atob(b64).split('').map(function (c) {
                    return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
                }).join('')
            );
            return JSON.parse(json);
        } catch (e) { return null; }
    }

    // setSession() 이 네트워크에 닿지 못할 때, OAuth 토큰만으로 바로 쓸 수
    // 있는 세션 객체를 만든다. access_token 은 Supabase 가 방금 서명·발급한
    // JWT 라 그 claim 은 신뢰 가능하다.
    function sessionFromTokens(access_token, refresh_token) {
        const claims = decodeJwtPayload(access_token);
        if (!claims || !claims.sub) return null;
        const nowSec = Math.floor(Date.now() / 1000);
        const exp = claims.exp || (nowSec + 3600);
        return {
            access_token: access_token,
            refresh_token: refresh_token,
            token_type: 'bearer',
            expires_at: exp,
            expires_in: exp - nowSec,
            user: {
                id: claims.sub,
                email: claims.email || '',
                phone: claims.phone || '',
                app_metadata: claims.app_metadata || {},
                user_metadata: claims.user_metadata || {},
                aud: claims.aud || 'authenticated',
                role: claims.role || 'authenticated'
            }
        };
    }

    // 검증이 지연/차단된 경우에만 뜨는, 비난조가 아닌 부드러운 안내.
    let _slowNoticeShown = false;
    function showSlowAuthNotice() {
        if (_slowNoticeShown) return;
        _slowNoticeShown = true;
        try {
            const n = document.createElement('div');
            n.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);max-width:90vw;background:#2a3a35;color:#fff;font:13px/1.5 inherit;padding:12px 16px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,0.25);z-index:100000;display:flex;gap:12px;align-items:center;';
            const span = document.createElement('span');
            span.textContent = '로그인은 됐지만 연결 확인이 지연됐어요. 문제가 계속되면 시크릿 창이나 다른 브라우저로 시도해 보세요.';
            const close = document.createElement('button');
            close.textContent = '닫기';
            close.style.cssText = 'background:rgba(255,255,255,0.18);border:none;color:#fff;padding:4px 10px;border-radius:6px;cursor:pointer;font:inherit;flex-shrink:0;';
            close.onclick = function () { try { n.remove(); } catch (e) {} };
            n.appendChild(span);
            n.appendChild(close);
            (document.body || document.documentElement).appendChild(n);
            setTimeout(function () { try { n.remove(); } catch (e) {} }, 9000);
        } catch (e) {}
    }

    // ------------------------------------------------------------
    // Profile
    // ------------------------------------------------------------
    async function fetchProfile(uid) {
        if (!uid) { currentProfile = null; return; }
        try {
            const { data, error } = await withTimeout(
                sb.from('profiles').select('id, nickname').eq('id', uid).single(),
                8000,
                'fetchProfile'
            );
            currentProfile = error ? null : data;
        } catch (e) {
            currentProfile = null;
        }
    }

    // ------------------------------------------------------------
    // Entry
    // ------------------------------------------------------------
    async function boot() {
        // Phase 1 — synchronous UI setup so the login button + modal DOM
        // exist immediately, even before the Supabase SDK finishes loading.
        injectStyles();
        injectModal();
        renderSlot();

        // Expose the auth API up front. openLogin/openSignup only need the
        // modal DOM (already present), so they work even before the SDK loads.
        // supabase/getSession/getProfile/signOut will read `sb` and state
        // which are filled in after Phase 2.
        window.ahnssamAuth = {
            get supabase() { return sb; },
            getSession: () => currentSession,
            getProfile: () => currentProfile,
            openLogin: () => openModal('login'),
            openSignup: () => openModal('signup'),
            signOut: () => signOut(),
        };

        // Phase 2 — load the SDK in the background and wire up session.
        try {
            await loadSDK();
        } catch (err) {
            console.warn('[auth] Supabase SDK failed to load:', err);
            return;
        }
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true,
                // Implicit flow: OAuth returns access_token in URL hash (#access_token=...).
                // More robust on mobile than PKCE — PKCE requires the code_verifier
                // to survive in sessionStorage across the OAuth redirect round-trip,
                // which breaks in PWAs, in-app webviews, and when the OS browser
                // switches tabs/contexts between the Google consent screen and
                // the app. Hash-fragment tokens don't need sessionStorage.
                flowType: 'implicit'
            }
        });

        debugLog('SDK loaded, client created (flow=implicit)');
        debugLog('URL: ' + window.location.href.slice(0, 200));

        // OAuth hash 처리 — URL 의 hash 또는 페이지 부팅 시 미리 캐치한 글로벌
        // 변수(window.__pendingOAuthHash) 양쪽에서 받음.
        //   __pendingOAuthHash 는 index.html / tools.html 의 <head> 안 인라인
        //   스크립트가 SDK 로드 전에 hash 를 즉시 청소·보존해 두는 값. 이렇게
        //   하면 사용자 주소창에 토큰이 노출되는 시간을 거의 0 으로 줄임.
        const earlyHash = (typeof window.__pendingOAuthHash === 'string') ? window.__pendingOAuthHash : '';
        const hashStr = earlyHash || (window.location.hash || '');
        const searchStr = window.location.search || '';
        const hasOAuthHash = hashStr.indexOf('access_token=') !== -1;
        // 비밀번호 재설정 메일 링크로 돌아오면 hash 에 type=recovery 가 붙는다.
        // (index·tools 등은 <head> 에서 hash 를 먼저 치워 SDK 가 PASSWORD_RECOVERY 를
        //  못 보므로, 여기서 직접 알아본다.)
        const isRecoveryLink = hasOAuthHash && /(^|[#&])type=recovery(&|$)/.test(hashStr);
        // 메일 링크가 만료됐거나 이미 쓰인 경우: #error=...&error_code=otp_expired
        const expiredMailLink = !hasOAuthHash && /(^|[#&])error_code=otp_expired(&|$)/.test(hashStr);
        try {
            if (hasOAuthHash) {
                debugLog('OAuth callback: access_token in hash (implicit flow)');
            } else if (searchStr.includes('code=')) {
                debugLog('OAuth callback: code in query (PKCE flow) — unexpected with flowType:implicit');
            } else {
                debugLog('No OAuth tokens in URL');
            }
        } catch (e) {}

        // ────────────────────────────────────────────────────────────
        // Hash 우선 처리 — URL 에 OAuth hash 가 있으면 stale localStorage
        // 토큰보다 먼저 처리한다. 이렇게 안 하면 (Supabase 마이그레이션 직후
        // 등으로 인해) 만료되거나 무효화된 캐시 토큰을 SDK 가 먼저 시도하다
        // 실패한 뒤 hash 의 새 토큰을 무시해 버리는 케이스가 있음.
        //
        // 절차:
        //   1) 모든 sb-* localStorage 키 제거 (stale token 강제 정리)
        //   2) hash 에서 access_token / refresh_token 파싱
        //   3) sb.auth.setSession 으로 직접 세션 등록
        //   4) URL 의 hash 정리
        // ────────────────────────────────────────────────────────────
        let data = { session: null };
        let sessionErr = null;
        if (hasOAuthHash) {
            try {
                debugLog('Hash priority: clearing stale sb-* localStorage');
                Object.keys(window.localStorage).forEach(function(k) {
                    if (k.indexOf('sb-') === 0 || k.indexOf('supabase.auth.token') === 0) {
                        try { window.localStorage.removeItem(k); } catch (e) {}
                    }
                });
                const params = new URLSearchParams(hashStr.replace(/^#/, ''));
                const access_token = params.get('access_token');
                const refresh_token = params.get('refresh_token');
                if (access_token && refresh_token) {
                    try {
                        const { data: setData, error: setErr } = await withTimeout(
                            sb.auth.setSession({
                                access_token: access_token,
                                refresh_token: refresh_token
                            }),
                            8000,
                            'setSession'
                        );
                        if (setErr) {
                            debugLog('Hash priority setSession error: ' + setErr.message);
                            sessionErr = setErr;
                        } else {
                            debugLog('Hash priority setSession OK');
                            data = setData;
                        }
                    } catch (toErr) {
                        // setSession 이 응답을 안 줌(검증 요청이 차단됐거나 매우
                        // 느림). 이미 가진 토큰으로 세션을 직접 구성해 로그인은
                        // 성사시킨다 — 토큰은 Supabase 콜백이 방금 준 것이라 신뢰 가능.
                        debugLog('Hash priority setSession timeout/blocked: ' + (toErr && toErr.message));
                        const fallback = sessionFromTokens(access_token, refresh_token);
                        if (fallback) {
                            debugLog('Hash priority fallback: built local session from token');
                            data = { session: fallback };
                            showSlowAuthNotice();
                        } else {
                            sessionErr = toErr;
                        }
                    }
                }
                try {
                    const cleanUrl = window.location.origin +
                                     window.location.pathname +
                                     (window.location.search || '');
                    window.history.replaceState(null, '', cleanUrl);
                } catch (e) {}
                // 글로벌 보존 변수도 사용 후 제거 — 메모리 / 보안 청소
                try { delete window.__pendingOAuthHash; } catch (e) { window.__pendingOAuthHash = null; }
            } catch (e) {
                debugLog('Hash priority handler threw: ' + (e && e.message));
            }
        }

        // hash 처리가 없거나 실패한 경우엔 기존 캐시된 세션을 시도.
        if (!data.session) {
            try {
                const got = await withTimeout(sb.auth.getSession(), 8000, 'getSession');
                if (got.error) {
                    debugLog('getSession error: ' + got.error.message);
                    sessionErr = got.error;
                }
                data = got.data || { session: null };
            } catch (toErr) {
                debugLog('getSession timeout/blocked: ' + (toErr && toErr.message));
                data = { session: null };
            }
        }

        currentSession = data.session || null;
        if (currentSession) {
            debugLog('Session restored: ' + currentSession.user.email);
            await fetchProfile(currentSession.user.id);
        } else {
            debugLog('No session after getSession()');
        }
        renderSlot();
        // Notify other modules (ranking/mypage) that auth state has settled,
        // so they can re-render any panel that read a stale (null) session
        // before SDK boot finished.
        try {
            window.dispatchEvent(new CustomEvent('ahnssam-auth-settled', {
                detail: { user: currentSession ? currentSession.user : null }
            }));
        } catch (e) {}

        if (isRecoveryLink) {
            debugLog('Password recovery link → ' + (currentSession ? 'open new-password modal' : 'no session'));
            if (currentSession) {
                openRecovery();
            } else {
                openModal('login');
                setMsg('재설정 링크로 들어오지 못했어요. 이메일을 넣고 아래 \'비밀번호를 잊으셨나요?\'를 눌러 메일을 다시 받아 주세요.', 'error');
            }
        } else if (expiredMailLink) {
            debugLog('Mail link expired (otp_expired)');
            try {
                window.history.replaceState(null, '', window.location.origin + window.location.pathname + (window.location.search || ''));
            } catch (e) {}
            if (!currentSession) {
                openModal('login');
                setMsg('메일 속 링크의 시간이 지났거나 이미 쓰인 링크예요. 비밀번호를 바꾸려면 이메일을 넣고 아래 \'비밀번호를 잊으셨나요?\'를 눌러 메일을 다시 받아 주세요.', 'error');
            }
        }

        sb.auth.onAuthStateChange((event, session) => {
            debugLog('state change: ' + event + ' / ' + (session ? session.user.email : 'no session'));
            currentSession = session || null;
            if (event === 'PASSWORD_RECOVERY' && session) setTimeout(openRecovery, 0);
            // 이 콜백은 SDK 의 auth 잠금 안에서 불린다. 여기서 Supabase 요청을 기다리면
            // 잠금이 영영 안 풀려 이후 모든 요청이 멈춘다(창을 숨겼다 다시 볼 때 잘 터짐).
            // 그래서 프로필 조회·알림은 잠금이 풀린 다음 틱으로 미룬다.
            setTimeout(async () => {
                if (session) {
                    await fetchProfile(session.user.id);
                } else {
                    currentProfile = null;
                }
                renderSlot();
                // 재설정 창은 SIGNED_IN(링크로 로그인됨·탭 다시 보기)으로 닫지 않는다.
                // 창이 넣은 기록 칸이 다 빠진 뒤에 알린다 — 알림을 받고 새로고침하는 페이지(구매 내역)가
                // 빠지기 전의 칸에서 새로고침하면 뒤로 가기가 한 번 헛돌아서.
                if (event === 'SIGNED_IN' && currentMode !== 'recovery') await closeModal();
                if (event === 'SIGNED_OUT' && currentMode === 'recovery') await closeModal();
                try {
                    window.dispatchEvent(new CustomEvent('ahnssam-auth-settled', {
                        detail: { user: session ? session.user : null, event: event }
                    }));
                } catch (e) {}
            }, 0);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
