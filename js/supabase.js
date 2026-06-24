/* supabase.js — Supabase Client 초기화
 *
 * ⚠️  보안 원칙
 *   - SUPABASE_PUBLISHABLE_KEY 에는 anon public 또는 publishable key 만 사용
 *   - service_role key / secret key 는 절대 이 파일에 넣지 않는다
 *   - 이 파일은 브라우저에 그대로 노출되므로 공개 가능한 키만 허용
 */

// ── 1. 프로젝트 설정 ──────────────────────────────────────────
// Dashboard → Project Settings → API 에서 값 확인
//
// ⚠️  SUPABASE_URL 주의: createClient 는 base URL 만 받는다
//     올바른 형식: 'https://xxxxxxxxxx.supabase.co'
//     잘못된 형식: 'https://xxxxxxxxxx.supabase.co/rest/v1/'  ← /rest/v1/ 붙이면 안 됨
const SUPABASE_URL = 'https://jqysvyyulurvyonhkhel.supabase.co';

// Dashboard → Project Settings → API → "anon public" 또는 "publishable key" 값을 아래에 입력
// anon public (eyJhbGci... 형식) 과 publishable key (sb_publishable_... 형식) 모두 사용 가능
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_SNfTnUd60WhC8E3FJ0yuQw_LfuJS-Lq';

// ── 2. Client 생성 ────────────────────────────────────────────
// CDN이 var supabase를 전역 선언하므로 const supabase로 재선언하면 SyntaxError 발생
// createClient를 먼저 추출한 뒤 window.supabase를 초기화된 클라이언트로 교체한다
// → auth.js / recipe.js 등에서 supabase.xxx 로 그대로 사용 가능
const { createClient } = window.supabase;
window.supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
window.supabaseClient = window.supabase;

// ── 3. Key 미설정 시 콘솔 경고 ────────────────────────────────
if (
  SUPABASE_PUBLISHABLE_KEY === 'YOUR_SUPABASE_PUBLISHABLE_KEY' ||
  SUPABASE_PUBLISHABLE_KEY === ''
) {
  console.warn('⚠️  [supabase.js] SUPABASE_PUBLISHABLE_KEY 가 설정되지 않았습니다.');
  console.warn('   Dashboard → Project Settings → API → anon public key 를 복사해서 넣으세요.');
}

// ── 4. 연결 테스트 함수 ───────────────────────────────────────
// 브라우저 콘솔에서 checkSupabaseConnection() 으로 실행
// 예: checkSupabaseConnection().then(ok => console.log('결과:', ok))
window.checkSupabaseConnection = async function () {
  console.group('🔍 Supabase 연결 테스트');
  console.log('URL  :', SUPABASE_URL);
  console.log('Key  :', SUPABASE_PUBLISHABLE_KEY.slice(0, 20) + '...');

  // Key 미설정 체크
  if (
    SUPABASE_PUBLISHABLE_KEY === 'YOUR_SUPABASE_PUBLISHABLE_KEY' ||
    SUPABASE_PUBLISHABLE_KEY === ''
  ) {
    console.error('❌ SUPABASE_PUBLISHABLE_KEY 가 설정되지 않았습니다.');
    console.error('   js/supabase.js 를 열고 SUPABASE_PUBLISHABLE_KEY 에 anon public key 를 입력하세요.');
    console.groupEnd();
    if (typeof UI !== 'undefined') UI.showToast('Supabase Key를 먼저 설정해주세요', 3000);
    return false;
  }

  try {
    // getSession() 은 인증 없이도 항상 응답이 옴 — 연결 자체를 확인하는 데 사용
    const { data, error } = await window.supabaseClient.auth.getSession();

    if (error) {
      console.error('❌ 연결 실패:', error.message);
      console.error('   확인 사항: URL 오탈자, Key 값 오류, 네트워크 상태');
      console.groupEnd();
      if (typeof UI !== 'undefined') UI.showToast('Supabase 연결 실패: ' + error.message, 3000);
      return false;
    }

    const sessionStatus = data.session ? '세션 있음 (로그인됨)' : '세션 없음 (로그인 전)';
    console.log('✅ 연결 성공');
    console.log('세션 :', sessionStatus);
    console.groupEnd();
    if (typeof UI !== 'undefined') UI.showToast('✅ Supabase 연결 성공', 2000);
    return true;
  } catch (err) {
    console.error('❌ 연결 오류 — URL 또는 Key 를 확인하세요:', err.message);
    console.groupEnd();
    if (typeof UI !== 'undefined') UI.showToast('Supabase 연결 오류: URL/Key 확인 필요', 3000);
    return false;
  }
};
