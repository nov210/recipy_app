/* Auth — Supabase Authentication */

const Auth = {
  currentUser: null,

  // 이메일 회원가입
  async signUp(name, email, password) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name }
        }
      });
      if (error) return { data: null, error };
      return { data, error: null };
    } catch (error) {
      console.error('Sign up error:', error);
      return { data: null, error };
    }
  },

  // 이메일 로그인
  async signIn(email, password) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { data: null, error };
      this.currentUser = data.user;
      return { data, error: null };
    } catch (error) {
      console.error('Sign in error:', error);
      return { data: null, error };
    }
  },

  // Google 로그인
  async signInWithGoogle() {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + window.location.pathname
        }
      });
      return { data, error };
    } catch (error) {
      console.error('Google sign in error:', error);
      return { data: null, error };
    }
  },

  // Kakao 로그인
  async signInWithKakao() {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'kakao',
        options: {
          redirectTo: window.location.origin + window.location.pathname
        }
      });
      return { data, error };
    } catch (error) {
      console.error('Kakao sign in error:', error);
      return { data: null, error };
    }
  },

  // 로그아웃
  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      this.currentUser = null;
      return { error };
    } catch (error) {
      console.error('Sign out error:', error);
      return { error };
    }
  },

  // 현재 사용자 반환 (동기)
  getUser() {
    return this.currentUser;
  },

  // 로그인 여부 확인 (동기)
  isLoggedIn() {
    return !!this.currentUser;
  },

  // 현재 사용자 비동기 조회
  async fetchUser() {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (!error && user) {
        this.currentUser = user;
      }
      return { user, error };
    } catch (error) {
      return { user: null, error };
    }
  },

  // 현재 세션 조회 (페이지 새로고침 시 로그인 상태 복원용)
  async getSession() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (session) this.currentUser = session.user;
      return { session, error };
    } catch (error) {
      return { session: null, error };
    }
  },

  // 인증 상태 변경 감지
  onAuthChange(callback) {
    supabase.auth.onAuthStateChange((event, session) => {
      this.currentUser = session?.user ?? null;
      callback(event, session);
    });
  },

  // 프로필 조회
  async getProfile(userId) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      return { data, error };
    } catch (error) {
      console.error('Get profile error:', error);
      return { data: null, error };
    }
  },

  // 프로필 업데이트
  async updateProfile(userId, profile) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update(profile)
        .eq('id', userId)
        .select()
        .single();
      return { data, error };
    } catch (error) {
      console.error('Update profile error:', error);
      return { data: null, error };
    }
  },

  // Supabase 에러 메시지 한국어 변환
  getKoreanError(error) {
    if (!error) return null;
    const msg = error.message || '';
    if (msg.includes('Invalid login credentials')) return '이메일 또는 비밀번호가 올바르지 않습니다.';
    if (msg.includes('Email not confirmed')) return '이메일 인증이 필요합니다. 이메일을 확인해주세요.';
    if (msg.includes('User already registered')) return '이미 가입된 이메일입니다.';
    if (msg.includes('Password should be at least')) return '비밀번호는 6자 이상이어야 합니다.';
    if (msg.includes('rate limit')) return '잠시 후 다시 시도해주세요.';
    return '오류가 발생했습니다. 다시 시도해주세요.';
  }
};
