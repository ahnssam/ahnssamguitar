-- 2026-12-14 "적용해줘" → 적용함. 확인: anon select 권한 없음 · 다른 로그인 사용자 0줄 · 운영 계정 437줄 전부.
-- 반주 도구 곡 프리셋(public.presets) 읽기도 운영 계정만 (2026-12-14)
--
-- 왜: 2026-12-14 음저협 회신 — '코드만 적힌 형태도 악보로 보고 사용료 정산 대상'.
--     반주(연습도구) 프리셋도 전송 이용허락 대상이라, 사용자가 '해당 서비스는 모두 내린다'로 정했다.
--     화면(tools.html)에서 검색칸·목록을 숨겨도 공개 키만 있으면 API 로 곡 목록을 읽을 수 있으니 DB 에서도 막는다.
--
-- 바꾼 뒤:
--   읽기   — 운영 계정(public.is_site_admin())만. 로그인 안 한 사람(anon)은 표 권한부터 없음.
--            다른 로그인 사용자는 0줄 (지금 운영 계정 아닌 사람이 가진 곡은 0곡 — 2026-12-14 확인).
--   쓰기   — 그대로 (presets_rls_lockdown.sql).
--   그대로 되는 것: 로컬 악보검색 툴의 *_for_tool 토큰 함수(security definer), 프리셋 빌더(운영 계정 로그인).
--   상관없는 것: 일반 사용자의 '내 프리셋' 10칸(user_presets — 자기가 직접 적은 진행을 자기만 봄).
--
-- 되돌리기: presets_select 를 예전 식 `(is_public = true) or (user_id = auth.uid())` 로, grant select on public.presets to anon.

begin;

drop policy if exists presets_select on public.presets;
create policy presets_select on public.presets
  for select to authenticated
  using ((select public.is_site_admin()));

revoke select on public.presets from anon;

commit;

-- ─── 적용 뒤 확인 ───────────────────────────────────────────────
-- set local role anon; select count(*) from public.presets;            → permission denied
-- set local role authenticated; select set_config('request.jwt.claims', '{"email":"x@example.com"}', true);
--   select count(*) from public.presets;                                 → 0
-- 운영 계정 이메일로 claims 를 바꾸면                                     → 전체(437곡)
