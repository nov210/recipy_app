# My Recipe Book — Supabase 설정 가이드

> 작성 기준: Supabase Project `jqysvyyulurvyonhkhel`  
> 기준일: 2026-06-23  
> 이 문서의 SQL은 Supabase Dashboard → SQL Editor에 바로 붙여넣기 후 실행 가능

---

## 목차

1. [실행 순서 요약](#1-실행-순서-요약)
2. [Step 1 — 테이블 생성 SQL](#2-step-1--테이블-생성-sql)
3. [Step 2 — 트리거 생성 SQL](#3-step-2--트리거-생성-sql)
4. [Step 3 — RLS 정책 SQL](#4-step-3--rls-정책-sql)
5. [Step 4 — Storage 버킷 생성](#5-step-4--storage-버킷-생성)
6. [실행 후 확인 항목](#6-실행-후-확인-항목)
7. [절대 사용하면 안 되는 Key 안내](#7-절대-사용하면-안-되는-key-안내)
8. [브라우저에서 사용할 Key 위치 안내](#8-브라우저에서-사용할-key-위치-안내)

---

## 1. 실행 순서 요약

아래 순서를 반드시 지켜야 한다.  
순서를 어기면 외래 키 참조 오류 또는 RLS 정책 오류가 발생할 수 있다.

```
1. Supabase Dashboard → SQL Editor → Step 1 SQL 실행  (테이블 생성)
2. Supabase Dashboard → SQL Editor → Step 2 SQL 실행  (트리거 생성)
3. Supabase Dashboard → SQL Editor → Step 3 SQL 실행  (RLS 정책)
4. Supabase Dashboard → Storage → 버킷 수동 생성       (recipe-images)
5. Supabase Dashboard → SQL Editor → Step 4 SQL 실행  (Storage 정책)
6. Supabase Dashboard → Authentication → 이메일 설정 확인
7. js/supabase.js에 anon key 입력
8. 브라우저에서 동작 확인
```

---

## 2. Step 1 — 테이블 생성 SQL

> **SQL Editor에 아래 전체를 붙여넣고 실행한다.**  
> `CREATE TABLE IF NOT EXISTS`이므로 중복 실행해도 기존 데이터가 삭제되지 않는다.

```sql
-- ================================================================
-- Step 1: 테이블 생성
-- My Recipe Book — profiles + recipes
-- ================================================================

-- 1-A. profiles 테이블
--      auth.users에 새 사용자가 생성되면 트리거로 자동 row 생성됨
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT,
  nickname    TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- 1-B. recipes 테이블
--      ingredients: TEXT  → 사용자가 textarea에 입력한 재료 문자열
--      steps:       JSONB → JS에서 배열로 전송 ['단계1', '단계2', ...]
--      image_url:   TEXT  → Supabase Storage public URL
--      image_path:  TEXT  → Storage 내부 경로 (userId/timestamp-fileName)
--      share_slug:  TEXT  → 공유 URL에 사용할 고유 식별자 (공유 시점에 JS로 생성)
--      cook_time:   TEXT  → 현재 프론트엔드(recipe.js)가 전송하는 필드. 추후 제거 가능
CREATE TABLE IF NOT EXISTS public.recipes (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title       TEXT        NOT NULL,
  description TEXT,
  category    TEXT,
  ingredients TEXT,
  steps       JSONB       DEFAULT '[]'::JSONB,
  memo        TEXT,
  image_url   TEXT,
  image_path  TEXT,
  is_shared   BOOLEAN     DEFAULT FALSE,
  share_slug  TEXT        UNIQUE,
  cook_time   TEXT        DEFAULT '30분',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
```

**실행 후 확인:**  
Dashboard → Table Editor → `profiles`, `recipes` 테이블이 보이면 성공.

---

## 3. Step 2 — 트리거 생성 SQL

> **Step 1 완료 후에 실행한다.**  
> `CREATE OR REPLACE`이므로 중복 실행해도 안전하다.

```sql
-- ================================================================
-- Step 2: 트리거 생성
-- ================================================================

-- 2-A. 신규 사용자 가입 시 profiles row 자동 생성
--      auth.users INSERT → handle_new_user() 실행 → profiles INSERT
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, nickname)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 2-B. profiles updated_at 자동 갱신
CREATE OR REPLACE FUNCTION public.update_profiles_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_profiles_updated_at();

-- 2-C. recipes updated_at 자동 갱신
CREATE OR REPLACE FUNCTION public.update_recipes_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS recipes_updated_at ON public.recipes;
CREATE TRIGGER recipes_updated_at
  BEFORE UPDATE ON public.recipes
  FOR EACH ROW
  EXECUTE FUNCTION public.update_recipes_updated_at();
```

**실행 후 확인:**  
Dashboard → Database → Functions에서 `handle_new_user`, `update_profiles_updated_at`, `update_recipes_updated_at` 3개가 보이면 성공.

---

## 4. Step 3 — RLS 정책 SQL

> **Step 1, 2 완료 후에 실행한다.**  
> `DROP POLICY IF EXISTS` 후 `CREATE POLICY`를 사용하므로 중복 실행해도 안전하다.  
> `service_role key`를 전제로 한 정책은 없다. `anon`, `authenticated` 역할만 사용한다.

```sql
-- ================================================================
-- Step 3: RLS 정책 설정
-- ================================================================

-- ─────────────────────────────────────────
-- 3-A. profiles RLS
-- ─────────────────────────────────────────

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 본인 프로필 조회
DROP POLICY IF EXISTS "users can view own profile" ON public.profiles;
CREATE POLICY "users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

-- 본인 프로필 생성 (트리거가 자동 생성하지만 직접 insert도 허용)
DROP POLICY IF EXISTS "users can insert own profile" ON public.profiles;
CREATE POLICY "users can insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

-- 본인 프로필 수정
DROP POLICY IF EXISTS "users can update own profile" ON public.profiles;
CREATE POLICY "users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- ─────────────────────────────────────────
-- 3-B. recipes RLS
-- ─────────────────────────────────────────

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;

-- 본인 레시피 조회 (로그인한 사용자만)
DROP POLICY IF EXISTS "users can view own recipes" ON public.recipes;
CREATE POLICY "users can view own recipes"
  ON public.recipes FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 공유된 레시피는 누구나 조회 가능 (비로그인 포함)
-- is_shared = true인 경우 anon 사용자도 조회 가능
DROP POLICY IF EXISTS "public can view shared recipes" ON public.recipes;
CREATE POLICY "public can view shared recipes"
  ON public.recipes FOR SELECT
  TO anon, authenticated
  USING (is_shared = true);

-- 레시피 등록 (로그인한 사용자, user_id는 본인 uid와 일치해야 함)
DROP POLICY IF EXISTS "users can insert own recipes" ON public.recipes;
CREATE POLICY "users can insert own recipes"
  ON public.recipes FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 본인 레시피 수정
DROP POLICY IF EXISTS "users can update own recipes" ON public.recipes;
CREATE POLICY "users can update own recipes"
  ON public.recipes FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 본인 레시피 삭제
DROP POLICY IF EXISTS "users can delete own recipes" ON public.recipes;
CREATE POLICY "users can delete own recipes"
  ON public.recipes FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
```

**실행 후 확인:**  
Dashboard → Authentication → Policies에서 `profiles` 3개, `recipes` 5개 정책이 보이면 성공.

---

## 5. Step 4 — Storage 버킷 생성

### 5-A. Dashboard에서 수동 생성 (권장)

SQL로 버킷을 생성하면 기존 버킷과 충돌 시 오류가 날 수 있다.  
**Dashboard에서 직접 만드는 방법이 더 안전하고 확실하다.**

```
1. Supabase Dashboard → Storage 메뉴 클릭
2. 우측 상단 New bucket 버튼 클릭
3. Name: recipe-images 입력
4. Public bucket 토글 ON (체크)
5. Save 클릭
```

> **Public bucket으로 설정하는 이유:**  
> 레시피 이미지는 공유 기능에서 비로그인 사용자도 볼 수 있어야 한다.  
> Public bucket으로 설정하면 `getPublicUrl()`로 인증 없이 이미지를 불러올 수 있다.

### 5-B. Storage 정책 SQL (버킷 생성 후 SQL Editor에서 실행)

> 버킷을 Dashboard에서 만든 뒤 아래 SQL을 실행한다.  
> Public bucket이라도 업로드/삭제는 정책으로 제한해야 한다.

```sql
-- ================================================================
-- Step 4: Storage 정책
-- 버킷 이름: recipe-images (Public bucket)
-- 경로 형식: {userId}/{timestamp}-{fileName}
-- ================================================================

-- 공개 읽기 (public bucket 설정과 일치)
DROP POLICY IF EXISTS "anyone can view recipe images" ON storage.objects;
CREATE POLICY "anyone can view recipe images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'recipe-images');

-- 로그인한 사용자만 업로드 가능
DROP POLICY IF EXISTS "authenticated users can upload recipe images" ON storage.objects;
CREATE POLICY "authenticated users can upload recipe images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'recipe-images');

-- 본인이 업로드한 이미지만 수정 가능
-- 경로의 첫 번째 폴더가 auth.uid()와 일치하는지 확인
DROP POLICY IF EXISTS "users can update own recipe images" ON storage.objects;
CREATE POLICY "users can update own recipe images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'recipe-images'
    AND (SELECT auth.uid())::TEXT = (storage.foldername(name))[1]
  );

-- 본인이 업로드한 이미지만 삭제 가능
DROP POLICY IF EXISTS "users can delete own recipe images" ON storage.objects;
CREATE POLICY "users can delete own recipe images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'recipe-images'
    AND (SELECT auth.uid())::TEXT = (storage.foldername(name))[1]
  );
```

**이미지 경로 규칙:**  
`recipe-images` 버킷 안에서 `{userId}/{timestamp}-{fileName}` 형식으로 저장한다.  
예: `a1b2c3d4-xxxx/1719100000000-photo.jpg`

이 형식을 지키면 Storage 정책의 `(storage.foldername(name))[1]` 조건이  
파일 경로의 첫 번째 폴더(`userId`)를 정확히 검사할 수 있다.

---

## 6. 실행 후 확인 항목

### 테이블 확인

| 확인 항목 | 위치 | 기대 결과 |
|---|---|---|
| profiles 테이블 존재 | Dashboard → Table Editor | profiles 테이블 보임 |
| recipes 테이블 존재 | Dashboard → Table Editor | recipes 테이블 보임 |
| recipes.steps 타입 | Table Editor → recipes → Columns | `jsonb` 타입 |
| recipes.is_shared 기본값 | Table Editor → recipes → Columns | `false` |
| recipes.share_slug UNIQUE | Table Editor → recipes → Columns | unique constraint 있음 |

### RLS 정책 확인

| 확인 항목 | 위치 | 기대 결과 |
|---|---|---|
| profiles RLS 활성화 | Authentication → Policies → profiles | RLS enabled 표시 |
| profiles 정책 수 | Authentication → Policies → profiles | SELECT, INSERT, UPDATE 3개 |
| recipes RLS 활성화 | Authentication → Policies → recipes | RLS enabled 표시 |
| recipes 정책 수 | Authentication → Policies → recipes | SELECT(2), INSERT, UPDATE, DELETE 5개 |

### 트리거 확인

| 확인 항목 | 위치 | 기대 결과 |
|---|---|---|
| 트리거 함수 | Database → Functions | handle_new_user 보임 |
| 회원가입 트리거 | Database → Triggers | on_auth_user_created 보임 |
| updated_at 트리거 | Database → Triggers | profiles_updated_at, recipes_updated_at 보임 |

### Storage 확인

| 확인 항목 | 위치 | 기대 결과 |
|---|---|---|
| 버킷 생성 | Storage | recipe-images 버킷 보임 |
| 버킷 공개 여부 | Storage → recipe-images | Public 표시 |
| Storage 정책 수 | Storage → recipe-images → Policies | SELECT(1), INSERT(1), UPDATE(1), DELETE(1) 4개 |

### 동작 테스트

```
1. 회원가입 → profiles 테이블에 row 자동 생성 확인
2. 로그인 → recipes 조회 성공 (빈 목록이어도 에러 없음)
3. 레시피 등록 → recipes 테이블에 row 생성 확인
4. 이미지 업로드 → recipe-images 버킷에 파일 업로드 확인
5. 다른 사용자 레시피 조회 시도 → 조회 불가 (RLS 차단)
6. is_shared = true 레시피 → 비로그인 상태에서도 조회 가능
```

---

## 7. 절대 사용하면 안 되는 Key 안내

### ❌ 절대 사용 금지: service_role key

```
위치: Dashboard → Project Settings → API → service_role (secret)
```

- `service_role key`는 RLS를 완전히 우회한다.
- 이 키가 브라우저에 노출되면 누구나 모든 사용자의 데이터를 조회, 수정, 삭제할 수 있다.
- **프론트엔드 코드(HTML, CSS, JS)에는 절대 사용하지 않는다.**
- 서버(Node.js, Edge Function 등)에서만 사용한다.

### ✅ 브라우저에서 사용 가능: anon public key

```
위치: Dashboard → Project Settings → API → anon public
```

- `anon key`는 공개 목적으로 설계된 키다.
- RLS 정책에 따라 접근이 제한되므로 브라우저에 노출되어도 안전하다.
- `js/supabase.js`의 `SUPABASE_ANON_KEY`에만 이 키를 사용한다.

---

## 8. 브라우저에서 사용할 Key 위치 안내

### Key 확인 위치

```
Supabase Dashboard
  → 좌측 사이드바 하단 Project Settings 클릭
  → API 탭 클릭
  → "Project API keys" 섹션
     - anon public → 이 값을 복사
  → "Project URL" 섹션
     - URL → 이 값을 복사
```

### js/supabase.js에 입력

`js/supabase.js` 파일을 열고 아래 두 값을 입력한다.

```js
const SUPABASE_URL = 'https://jqysvyyulurvyonhkhel.supabase.co'; // 이미 입력됨

const SUPABASE_ANON_KEY = '여기에 anon public key 붙여넣기';
//                         ↑ Dashboard → Project Settings → API → anon public
```

> `service_role` 또는 `secret`이라고 표시된 키는 절대 여기에 넣지 않는다.

### Authentication 이메일 설정 확인

```
Dashboard → Authentication → Providers → Email
- Confirm email: 개발 단계에서는 OFF 권장 (이메일 인증 없이 바로 로그인 가능)
- 배포 전에는 ON으로 변경
```

---

## 데이터 타입 결정 근거

| 컬럼 | 타입 | 이유 |
|---|---|---|
| `ingredients` | TEXT | `recipe.js`가 textarea 입력값을 문자열로 전송. `ilike` 검색을 위해 TEXT가 적합 |
| `steps` | JSONB | `recipe.js`가 배열 `['단계1', '단계2']`로 전송. Supabase가 배열로 자동 파싱 |
| `image_url` | TEXT | Storage `getPublicUrl()` 반환값 저장 |
| `image_path` | TEXT | Storage 내부 경로 저장 (삭제 시 필요) |
| `share_slug` | TEXT UNIQUE | 공유 URL 생성 시 JS에서 생성 후 저장. NULL 허용 (미공유 레시피) |
| `cook_time` | TEXT | 현재 `recipe.js`가 전송하는 필드. 미포함 시 insert 오류 발생 |
