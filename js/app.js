/* App — Main SPA Controller */

// Screens that show bottom navigation
const SCREENS_WITH_NAV = ['screen-home', 'screen-detail', 'screen-share', 'screen-mypage'];

// Screens that require authentication — 비로그인 접근 차단 대상
const PROTECTED_SCREENS = [
  'screen-home',
  'screen-detail',
  'screen-create',
  'screen-edit',
  'screen-share',
  'screen-mypage'
];

const App = {
  currentScreen: 'screen-onboarding',
  currentTab: '1',
  screenHistory: [],

  // Initialize App
  async init() {
    console.log('App initialized');
    this.setupEventListeners();
    this.setupAuthStateListener();

    // 현재 세션 확인 후 초기 화면 결정 (새로고침 시 로그인 상태 유지)
    try {
      const { session } = await Auth.getSession();
      this.navigate(session ? 'screen-home' : 'screen-onboarding');
    } catch {
      this.navigate('screen-onboarding');
    }
  },

  // Handle Logout
  async handleLogout() {
    const { error } = await Auth.signOut();
    if (error) {
      this.showToast('로그아웃 중 오류가 발생했습니다.');
      return;
    }
    // 폼 초기화 — 브라우저 자동완성으로 인한 재로그인 방지
    document.getElementById('login-form')?.reset();
    document.getElementById('signup-form')?.reset();
    this.navigate('screen-login');
  },

  // Setup Event Listeners
  setupEventListeners() {
    // Bottom Navigation
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', () => {
        const screenId = item.dataset.screen;
        const tabId = item.dataset.tab || '1';
        if (screenId) {
          this.currentTab = tabId;
          this.navigate(screenId);
        }
      });
    });

    // Google 로그인 버튼
    document.querySelectorAll('.btn-social-google').forEach(btn => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const { error } = await Auth.signInWithGoogle();
        if (error) {
          this.showToast('Google 로그인에 실패했습니다. 다시 시도해주세요.');
          btn.disabled = false;
        }
        // 성공 시 OAuth 리다이렉트가 발생하므로 별도 처리 불필요
      });
    });

    // Kakao 로그인 버튼
    document.querySelectorAll('.btn-social-kakao').forEach(btn => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const { error } = await Auth.signInWithKakao();
        if (error) {
          this.showToast('카카오 로그인에 실패했습니다. 다시 시도해주세요.');
          btn.disabled = false;
        }
        // 성공 시 OAuth 리다이렉트가 발생하므로 별도 처리 불필요
      });
    });

    // Back Button (Will be used in screens)
    document.addEventListener('click', (e) => {
      if (e.target.closest('.btn-back')) {
        this.goBack();
      }
    });

    // Modal Overlay Click (Close on overlay click)
    const modalDelete = document.getElementById('modal-delete');
    if (modalDelete) {
      modalDelete.addEventListener('click', (e) => {
        // Close modal only if clicking the overlay itself, not the sheet
        if (e.target === modalDelete) {
          this.closeDeleteModal();
        }
      });
    }

    // Share Modal Overlay Click
    const modalShare = document.getElementById('modal-share');
    if (modalShare) {
      modalShare.addEventListener('click', (e) => {
        // Close modal only if clicking the overlay itself, not the sheet
        if (e.target === modalShare) {
          this.closeShareModal();
        }
      });
    }

    // My Info Modal Overlay Click
    const modalMyInfo = document.getElementById('modal-myinfo');
    if (modalMyInfo) {
      modalMyInfo.addEventListener('click', (e) => {
        if (e.target === modalMyInfo) this.closeMyInfoModal();
      });
    }

    // App Guide Modal Overlay Click
    const modalAppGuide = document.getElementById('modal-appguide');
    if (modalAppGuide) {
      modalAppGuide.addEventListener('click', (e) => {
        if (e.target === modalAppGuide) this.closeAppGuideModal();
      });
    }

    // Search Input (Home Screen) - Setup on home screen load
    // Will be attached in renderHomeScreen instead

    // Login Form Submit
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleLoginSubmit();
      });
    }

    // Signup Form Submit
    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
      signupForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSignupSubmit();
      });
    }
  },

  // Handle Login Form Submit
  async handleLoginSubmit() {
    const form = document.getElementById('login-form');
    const email = form.querySelector('input[name="email"]').value.trim();
    const password = form.querySelector('input[name="password"]').value;
    const submitBtn = form.querySelector('button[type="submit"]');

    if (!email || !password) {
      this.showToast('이메일과 비밀번호를 입력해주세요');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = '로그인 중...';

    const { error } = await Auth.signIn(email, password);

    submitBtn.disabled = false;
    submitBtn.textContent = '로그인';

    if (error) {
      this.showToast(Auth.getKoreanError(error));
      return;
    }

    this.showToast('로그인되었습니다');
    this.navigate('screen-home');
  },

  // Handle Signup Form Submit
  async handleSignupSubmit() {
    const form = document.getElementById('signup-form');
    const name = form.querySelector('input[name="name"]').value.trim();
    const email = form.querySelector('input[name="email"]').value.trim();
    const password = form.querySelector('input[name="password"]').value;
    const submitBtn = form.querySelector('button[type="submit"]');

    if (!name || !email || !password) {
      this.showToast('모든 항목을 입력해주세요');
      return;
    }

    if (password.length < 6) {
      this.showToast('비밀번호는 6자 이상이어야 합니다');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = '가입 중...';

    const { data, error } = await Auth.signUp(name, email, password);

    submitBtn.disabled = false;
    submitBtn.textContent = '가입하기';

    if (error) {
      this.showToast(Auth.getKoreanError(error));
      return;
    }

    if (data?.session) {
      // 이메일 인증 OFF — 자동 로그인됨, auth 상태 리스너가 홈으로 이동
      this.showToast('가입이 완료되었습니다. 환영합니다!');
    } else {
      // 이메일 인증 ON — 이메일 확인 안내
      this.showToast('이메일을 확인하여 가입을 완료해주세요.');
      this.navigate('screen-login');
    }
  },

  // Navigate to Screen
  navigate(screenId) {
    // Auth guard: 비로그인 사용자의 보호 화면 접근 차단
    if (PROTECTED_SCREENS.includes(screenId) && !Auth.getUser()) {
      this.showToast('로그인이 필요합니다');
      screenId = 'screen-login';
    }

    // 탭 클릭이 currentTab을 이미 설정했으면 덮어쓰지 않는다.
    // 클릭한 탭의 data-screen이 현재 screenId와 일치하는 경우 = 탭 클릭으로 진입
    const navItems = document.querySelectorAll('.nav-item');
    const isTabClick = [...navItems].some(
      item => item.dataset.screen === screenId && item.dataset.tab === this.currentTab
    );
    if (!isTabClick) {
      // 프로그래밍 방식 진입 시 기본 탭 설정
      const screenTabMap = {
        'screen-home': '1',
        'screen-detail': '2',
        'screen-share': '2',
        'screen-create': '3',
        'screen-mypage': '4'
      };
      if (screenTabMap[screenId]) {
        this.currentTab = screenTabMap[screenId];
      }
    }

    // Check if we're staying on the same screen (important for tabs with same screen)
    const isSameScreen = this.currentScreen === screenId;

    if (!isSameScreen) {
      // Add current screen to history before changing
      this.screenHistory.push(this.currentScreen);

      // Hide current screen
      const currentScreen = document.getElementById(this.currentScreen);
      if (currentScreen) {
        currentScreen.classList.remove('is-active');
      }

      // Show new screen
      const newScreen = document.getElementById(screenId);
      if (newScreen) {
        newScreen.classList.add('is-active');
        this.currentScreen = screenId;
        this.updateBottomNav(screenId);
      }
    }

    // Always update active tab (even if screen is the same)
    this.setActiveTab(screenId);

    // Only render screen content if it's a new screen
    if (!isSameScreen && document.getElementById(screenId)) {

      // Render screen-specific content
      if (screenId === 'screen-home') {
        this.renderHomeScreen();
      } else if (screenId === 'screen-detail') {
        this.renderDetailScreen();
      } else if (screenId === 'screen-share') {
        this.renderShareScreen();
      } else if (screenId === 'screen-create') {
        this.setupCreateScreen();
      } else if (screenId === 'screen-edit') {
        this.setupEditScreen();
      } else if (screenId === 'screen-mypage') {
        this.renderMypageScreen();
      }

      console.log('Navigated to:', screenId);
    }
  },

  // Render Detail Screen
  async renderDetailScreen() {
    const recipeId = window.currentDetailRecipeId;
    if (!recipeId) {
      this.navigate('screen-home');
      return;
    }

    const { data: recipe, error } = await Recipe.getRecipe(recipeId);
    if (error || !recipe) {
      this.showToast('레시피를 찾을 수 없습니다');
      this.navigate('screen-home');
      return;
    }

    // 소유자 확인 — 본인 레시피가 아니면 수정/삭제 버튼 숨김
    const currentUser = Auth.getUser();
    const isOwner = currentUser && recipe.userId === currentUser.id;
    const deleteSection = document.querySelector('#screen-detail .detail-delete-section');
    const editBtn = document.querySelector('#screen-detail .detail-action-bar .btn-secondary');
    if (deleteSection) deleteSection.style.display = isOwner ? '' : 'none';
    if (editBtn) editBtn.style.display = isOwner ? '' : 'none';

    // Update hero image (이미지 없으면 placeholder)
    const heroImage = document.getElementById('detail-hero-image');
    if (heroImage) {
      heroImage.src = recipe.imageUrl || 'assets/images/Hero Image Section.jpg';
      heroImage.alt = recipe.title;
    }

    // Update category chips (카테고리 없으면 빈 상태)
    const categoryChips = document.getElementById('detail-category-chips');
    if (categoryChips) {
      categoryChips.innerHTML = recipe.category
        ? `<div class="detail-category-chip">${recipe.category}</div>`
        : '';
    }

    // Update title
    const title = document.getElementById('detail-title');
    if (title) {
      title.textContent = recipe.title;
    }

    // Update meta (date and cook time)
    const meta = document.getElementById('detail-meta');
    if (meta) {
      const createdDate = new Date(recipe.createdAt).toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).replace(/\./g, '');
      meta.textContent = `${createdDate} · ${recipe.cookTime}`;
    }

    // Update ingredients
    const ingredientsContainer = document.getElementById('detail-ingredients');
    if (ingredientsContainer) {
      const ingredientsList = recipe.ingredients.split(', ');
      ingredientsContainer.innerHTML = ingredientsList
        .map(ingredient => {
          const parts = ingredient.split(' ');
          const amount = parts[parts.length - 1];
          const name = parts.slice(0, -1).join(' ');
          return `
            <div class="detail-ingredient-item">
              <input type="checkbox" class="detail-ingredient-checkbox" />
              <span class="detail-ingredient-text">${name}</span>
              <span class="detail-ingredient-amount">${amount}</span>
            </div>
          `;
        })
        .join('');
    }

    // Update steps
    const stepsContainer = document.getElementById('detail-steps');
    if (stepsContainer) {
      stepsContainer.innerHTML = recipe.steps
        .map((step, index) => `
          <div class="detail-step-card">
            <div class="detail-step-number">${index + 1}</div>
            <div class="detail-step-content">${step}</div>
          </div>
        `)
        .join('');
    }

    // Update tip/memo
    const tipCard = document.getElementById('detail-tip-card');
    if (tipCard) {
      if (recipe.memo) {
        tipCard.innerHTML = `
          <div class="detail-tip-header">
            <svg class="detail-tip-icon" width="15" height="20" viewBox="0 0 15 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M7.5 20C6.95 20 6.47917 19.8042 6.0875 19.4125C5.69583 19.0208 5.5 18.55 5.5 18H9.5C9.5 18.55 9.30417 19.0208 8.9125 19.4125C8.52083 19.8042 8.05 20 7.5 20ZM3.5 17V15H11.5V17H3.5ZM3.75 14C2.6 13.3167 1.6875 12.4 1.0125 11.25C0.3375 10.1 0 8.85 0 7.5C0 5.41667 0.729167 3.64583 2.1875 2.1875C3.64583 0.729167 5.41667 0 7.5 0C9.58333 0 11.3542 0.729167 12.8125 2.1875C14.2708 3.64583 15 5.41667 15 7.5C15 8.85 14.6625 10.1 13.9875 11.25C13.3125 12.4 12.4 13.3167 11.25 14H3.75ZM4.35 12H10.65C11.4 11.4667 11.9792 10.8083 12.3875 10.025C12.7958 9.24167 13 8.4 13 7.5C13 5.96667 12.4667 4.66667 11.4 3.6C10.3333 2.53333 9.03333 2 7.5 2C5.96667 2 4.66667 2.53333 3.6 3.6C2.53333 4.66667 2 5.96667 2 7.5C2 8.4 2.20417 9.24167 2.6125 10.025C3.02083 10.8083 3.6 11.4667 4.35 12Z" fill="#D97706"/>
            </svg>
            <strong>셰프의 팁</strong>
          </div>
          <div class="detail-tip-content">${recipe.memo}</div>
        `;
        tipCard.classList.remove('empty');
      } else {
        tipCard.innerHTML = '셰프의 팁이 없습니다.';
        tipCard.classList.add('empty');
      }
    }
  },

  // Render Home Screen
  async renderHomeScreen() {
    const grid = document.getElementById('recipe-grid');
    if (!grid) return;

    // 필터 칩을 전체로 초기화
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('chip-active'));
    const allChip = document.querySelector('.chip[data-filter="all"]');
    if (allChip) allChip.classList.add('chip-active');

    // 검색창 초기화
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = '';

    // 로딩 상태 표시
    grid.innerHTML = this._loadingHtml();

    const { data: recipes, error } = await Recipe.getMyRecipes('all', '');
    if (error) {
      console.error('레시피 목록 조회 실패:', error);
      grid.innerHTML = this._errorHtml();
      this.showToast('레시피를 불러올 수 없습니다.');
      return;
    }

    grid.innerHTML = Recipe.renderList(recipes);
    this._attachCardListeners(grid);

    // 검색 이벤트 (중복 등록 방지를 위해 교체)
    if (searchInput) {
      const newInput = searchInput.cloneNode(true);
      searchInput.parentNode.replaceChild(newInput, searchInput);
      let searchTimeout;
      newInput.addEventListener('input', async (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(async () => {
          await this._reloadRecipes(newInput.value);
        }, 300);
      });
    }

    // 필터 칩 이벤트
    this.setupFilterChips();
  },

  // 카드 클릭·좋아요 이벤트 연결
  _attachCardListeners(container) {
    container.querySelectorAll('.recipe-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.recipe-card-like')) return;
        const recipeId = card.dataset.recipeId;
        window.currentDetailRecipeId = recipeId;
        this.navigate('screen-detail');
      });
    });

    container.querySelectorAll('.recipe-card-like').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.textContent = btn.textContent === '♡' ? '♥' : '♡';
      });
    });
  },

  // 현재 필터·검색어로 목록 다시 불러오기
  async _reloadRecipes(query) {
    const grid = document.getElementById('recipe-grid');
    if (!grid) return;

    const activeChip = document.querySelector('.chip-active');
    const categoryMap = {
      'all': 'all',
      'korean': '한식',
      'western': '양식',
      'dessert': '디저트',
      'simple': '간단요리'
    };
    const filter = categoryMap[activeChip?.dataset.filter] || 'all';

    grid.innerHTML = this._loadingHtml();
    const { data: recipes, error } = await Recipe.getMyRecipes(filter, query || '');
    if (error) {
      console.error('레시피 목록 조회 실패:', error);
      grid.innerHTML = this._errorHtml();
      this.showToast('레시피를 불러올 수 없습니다.');
      return;
    }

    grid.innerHTML = Recipe.renderList(recipes);
    this._attachCardListeners(grid);
  },

  // 로딩 상태 HTML
  _loadingHtml() {
    return `<div class="recipe-list-state">
      <div class="recipe-list-spinner"></div>
      <p>레시피를 불러오는 중...</p>
    </div>`;
  },

  // 에러 상태 HTML
  _errorHtml() {
    return `<div class="recipe-list-state recipe-list-state--error">
      <p>레시피를 불러올 수 없습니다.<br>잠시 후 다시 시도해주세요.</p>
    </div>`;
  },

  // Setup Filter Chips
  setupFilterChips() {
    const chips = document.querySelectorAll('.chip');
    chips.forEach(chip => {
      const newChip = chip.cloneNode(true);
      chip.parentNode.replaceChild(newChip, chip);
    });

    document.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', async (e) => {
        e.preventDefault();
        document.querySelectorAll('.chip').forEach(c => c.classList.remove('chip-active'));
        chip.classList.add('chip-active');

        const searchQuery = document.getElementById('search-input')?.value || '';
        await this._reloadRecipes(searchQuery);
      });
    });
  },

  // Go Back
  goBack() {
    const prevScreen = this.screenHistory.pop() || 'screen-home';
    this.navigate(prevScreen);
  },

  // Update Bottom Navigation Visibility
  updateBottomNav(screenId) {
    const bottomNav = document.getElementById('bottom-nav');
    if (SCREENS_WITH_NAV.includes(screenId)) {
      bottomNav.removeAttribute('hidden');
    } else {
      bottomNav.setAttribute('hidden', '');
    }
  },

  // Set Active Tab
  setActiveTab(screenId) {
    const navItems = document.querySelectorAll('.nav-item');

    // Remove active class from all tabs
    navItems.forEach(item => {
      item.classList.remove('is-active');
    });

    // Special mapping for screens without direct nav
    const tabMapping = {
      'screen-detail': 'screen-home',
      'screen-share': 'screen-home'
    };

    const activeScreen = tabMapping[screenId] || screenId;
    const activeTab = this.currentTab || '1';

    // Find the tab that matches both screen and tab number
    let activeItem = null;
    navItems.forEach(item => {
      if (item.dataset.screen === activeScreen && item.dataset.tab === activeTab) {
        activeItem = item;
      }
    });

    // Activate the found tab
    if (activeItem) {
      activeItem.classList.add('is-active');
    }
  },

  // 인증 상태 변경 리스너 등록 (지속적 감지용)
  setupAuthStateListener() {
    Auth.onAuthChange((event, session) => {
      // INITIAL_SESSION: 새로고침 시 저장된 세션 복원 / SIGNED_IN: 로그인 완료
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session) {
        const authScreens = ['screen-onboarding', 'screen-login', 'screen-signup'];
        if (authScreens.includes(this.currentScreen)) {
          this.navigate('screen-home');
        }
      } else if (event === 'SIGNED_OUT') {
        this.navigate('screen-login');
      }
    });
  },

  // 마이페이지 렌더 — 로그인된 사용자 정보 표시
  async renderMypageScreen() {
    const user = Auth.getUser();
    if (!user) return;

    const emailEl = document.getElementById('mypage-profile-email');
    if (emailEl) emailEl.textContent = user.email || '';

    const nameEl = document.getElementById('mypage-profile-name');
    const { data: profile } = await Auth.getProfile(user.id);
    if (nameEl) {
      nameEl.textContent = profile?.nickname
        || user.user_metadata?.name
        || user.email?.split('@')[0]
        || '사용자';
    }

    // 저장된 프로필 사진 로드
    if (profile?.avatar_url) {
      const avatarImg = document.querySelector('#screen-mypage .profile-avatar img');
      if (avatarImg) avatarImg.src = profile.avatar_url;
    }
  },

  // 프로필 사진 변경
  async changeProfilePhoto() {
    const user = Auth.getUser();
    if (!user) {
      this.showToast('로그인이 필요합니다.');
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';

    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      // 즉시 미리보기
      const reader = new FileReader();
      reader.onload = (ev) => {
        const avatarImg = document.querySelector('#screen-mypage .profile-avatar img');
        if (avatarImg) avatarImg.src = ev.target.result;
      };
      reader.readAsDataURL(file);

      this.showToast('사진을 업로드 중입니다...');

      try {
        const timestamp = Date.now();
        const path = `profiles/${user.id}/${timestamp}-${file.name}`;

        const { error: uploadError } = await supabase
          .storage
          .from('recipe-images')
          .upload(path, file, { upsert: true });

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase
          .storage
          .from('recipe-images')
          .getPublicUrl(path);

        const avatarUrl = urlData.publicUrl;

        const { error: updateError } = await Auth.updateProfile(user.id, { avatar_url: avatarUrl });
        if (updateError) throw updateError;

        const avatarImg = document.querySelector('#screen-mypage .profile-avatar img');
        if (avatarImg) avatarImg.src = avatarUrl;

        this.showToast('프로필 사진이 변경되었습니다!');
      } catch (err) {
        console.error('Profile photo upload error:', err);
        this.showToast('사진 업로드에 실패했습니다.');
      }
    };

    input.click();
  },

  // Open My Info Modal — populate from existing mypage DOM then open
  openMyInfoModal() {
    const nameEl = document.getElementById('mypage-profile-name');
    const emailEl = document.getElementById('mypage-profile-email');
    const statNums = document.querySelectorAll('#screen-mypage .stat-number');

    const modalName = document.getElementById('myinfo-name');
    const modalEmail = document.getElementById('myinfo-email');
    const modalRecipeCount = document.getElementById('myinfo-recipe-count');
    const modalSharedCount = document.getElementById('myinfo-shared-count');

    if (modalName) modalName.textContent = nameEl?.textContent || '사용자';
    if (modalEmail) modalEmail.textContent = emailEl?.textContent || '';
    if (modalRecipeCount) modalRecipeCount.textContent = statNums[0]?.textContent || '0';
    if (modalSharedCount) modalSharedCount.textContent = statNums[1]?.textContent || '0';

    UI.openMyInfoModal();
  },

  closeMyInfoModal() {
    UI.closeMyInfoModal();
  },

  // Open App Guide Modal
  openAppGuideModal() {
    UI.openAppGuideModal();
  },

  closeAppGuideModal() {
    UI.closeAppGuideModal();
  },

  // Navigate to home and show shared recipes toast
  goToSharedRecipes() {
    this.navigate('screen-home');
    this.showToast('공유한 레시피를 확인해보세요.');
  },

  // Show Toast Message
  showToast(message, duration = 2000) {
    UI.showToast(message, duration);
  },

  // Open Delete Modal
  openDeleteModal(recipeId) {
    window.currentDeleteRecipeId = recipeId;
    UI.openDeleteModal(recipeId);
  },

  // Close Delete Modal
  closeDeleteModal() {
    window.currentDeleteRecipeId = null;
    UI.closeDeleteModal();
  },

  // Navigate to Edit Screen
  navigateToEdit() {
    if (window.currentDetailRecipeId) {
      this.navigate('screen-edit');
      // Reset modal callback
      window.editModalCallback = null;
    }
  },

  // Navigate to Share Screen
  navigateToShare() {
    if (window.currentDetailRecipeId) {
      this.navigate('screen-share');
    }
  },

  // Close Share Modal (modal-share overlay 닫기)
  closeShareModal() {
    window.currentShareRecipeId = null;
    UI.closeShareModal();
  },

  // Render Share Screen
  async renderShareScreen() {
    const recipeId = window.currentDetailRecipeId;
    if (!recipeId) {
      this.navigate('screen-home');
      return;
    }

    const { data: recipe, error } = await Recipe.getRecipe(recipeId);
    if (error || !recipe) {
      this.showToast('레시피를 찾을 수 없습니다.');
      this.navigate('screen-home');
      return;
    }

    // Share.* 함수에서 캐시로 활용 — DB 재조회 없이 레시피 데이터 사용
    window.currentShareRecipe = recipe;

    const title = document.getElementById('share-recipe-title');
    const desc = document.getElementById('share-recipe-description');
    const img = document.getElementById('share-recipe-image');

    if (title) title.textContent = recipe.title || '';
    if (desc) desc.textContent = recipe.description || '';
    if (img) {
      img.src = recipe.imageUrl || 'assets/images/Hero Image Section.jpg';
      img.alt = recipe.title || '';
    }

    // 이미 공유된 레시피라면 공유 상태 뱃지 표시
    const shareCard = document.getElementById('share-recipe-card');
    if (shareCard) {
      const existingBadge = shareCard.querySelector('.share-status-badge');
      if (existingBadge) existingBadge.remove();

      if (recipe.isShared) {
        const badge = document.createElement('div');
        badge.className = 'share-status-badge';
        badge.textContent = '공유됨';
        shareCard.appendChild(badge);
      }
    }
  },

  // Setup Create Recipe Screen
  setupCreateScreen() {
    // Setup image upload
    const imageInput = document.getElementById('image-input');
    const imagePreview = document.getElementById('image-preview');

    if (imageInput) {
      imageInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            if (imagePreview) {
              imagePreview.src = event.target?.result;
              imagePreview.style.display = 'block';
            }
          };
          reader.readAsDataURL(file);
        }
      });
    }

    // Setup ingredients counter
    const ingredientsInput = document.getElementById('recipe-ingredients');
    if (ingredientsInput) {
      ingredientsInput.addEventListener('input', (e) => {
        const count = e.target.value.length;
        const counter = document.getElementById('ingredients-count');
        if (counter) {
          counter.textContent = count;
        }
      });
    }
  },

  // Add Cooking Step
  addCookingStep() {
    const container = document.getElementById('steps-container');
    if (!container) return;

    const stepCount = container.querySelectorAll('.step-item').length + 1;
    const newStep = document.createElement('div');
    newStep.className = 'step-item';
    newStep.dataset.step = stepCount;
    newStep.innerHTML = `
      <div class="step-number step-number--empty">${stepCount}</div>
      <textarea class="form-textarea step-textarea" placeholder="단계를 설명해주세요."></textarea>
    `;

    container.appendChild(newStep);
    this.showToast(`${stepCount}단계가 추가되었습니다`);
  },

  // Handle Create Recipe
  async handleCreateRecipe() {
    const title = document.getElementById('recipe-title')?.value?.trim();
    const ingredients = document.getElementById('recipe-ingredients')?.value?.trim();
    const memo = document.getElementById('recipe-memo')?.value?.trim() || '';
    const category = document.getElementById('recipe-category')?.value || null;
    const steps = Array.from(document.querySelectorAll('#steps-container .step-textarea'))
      .map(t => t.value.trim())
      .filter(Boolean);

    if (!title) { this.showToast('레시피 제목을 입력해주세요'); return; }
    if (!ingredients) { this.showToast('재료를 입력해주세요'); return; }
    if (steps.length === 0) { this.showToast('조리 순서를 입력해주세요'); return; }

    const imageFile = document.getElementById('image-input')?.files?.[0] || null;

    const saveBtn = document.querySelector('.create-action-bar .btn-save');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '저장 중...'; }

    const { error } = await Recipe.createRecipe(
      { title, description: '', category, ingredients, steps, memo, cookTime: '30분' },
      imageFile
    );

    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '저장하기'; }

    if (error) {
      console.error('레시피 저장 실패:', error);
      if (error.message && (error.message.includes('이미지') || error.message.includes('MB'))) {
        this.showToast(error.message);
      } else {
        this.showToast('저장에 실패했습니다. 다시 시도해주세요.');
      }
      return;
    }

    this.resetCreateForm();
    this.showToast('레시피가 저장되었습니다!');
    this.navigate('screen-home');
  },

  // Setup Edit Recipe Screen
  setupEditScreen() {
    const recipeId = window.currentDetailRecipeId;
    if (!recipeId) {
      this.navigate('screen-home');
      return;
    }

    // Load recipe data into edit form
    this.loadRecipeToEditForm(recipeId);

    // Setup image upload
    const imageInput = document.getElementById('image-input-edit');
    const imagePreview = document.getElementById('image-edit-preview');
    const imageEditArea = document.getElementById('image-edit-area');

    if (imageInput) {
      imageInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            if (imagePreview) {
              imagePreview.src = event.target?.result;
              imagePreview.style.display = 'block';
            }
          };
          reader.readAsDataURL(file);
        }
      });
    }

    // Make image area clickable
    if (imageEditArea) {
      imageEditArea.addEventListener('click', () => {
        imageInput?.click();
      });
    }
  },

  // Load Recipe Data to Edit Form
  async loadRecipeToEditForm(recipeId) {
    const { data: recipe, error } = await Recipe.getRecipe(recipeId);
    if (error || !recipe) {
      this.showToast('레시피를 불러올 수 없습니다');
      this.navigate('screen-home');
      return;
    }

    // Load image — 기존 URL을 보존해 수정 시 덮어쓸 수 있게 저장
    window.currentEditRecipeImageUrl = recipe.imageUrl || '';
    const imagePreview = document.getElementById('image-edit-preview');
    if (imagePreview) {
      imagePreview.src = recipe.imageUrl || 'assets/images/Hero Image Section.jpg';
      imagePreview.style.display = 'block';
    }

    // Load category
    const categorySelect = document.getElementById('edit-recipe-category');
    if (categorySelect) {
      categorySelect.value = recipe.category || '';
    }

    // Load title
    const titleInput = document.getElementById('edit-recipe-title');
    if (titleInput) {
      titleInput.value = recipe.title || '';
    }

    // Load ingredients
    const ingredientsContainer = document.getElementById('ingredients-container');
    if (ingredientsContainer) {
      ingredientsContainer.innerHTML = '';
      if (recipe.ingredients_list && Array.isArray(recipe.ingredients_list)) {
        recipe.ingredients_list.forEach(ingredient => {
          this.addIngredientRow(ingredient.name || '', ingredient.amount || '');
        });
      } else if (recipe.ingredients && typeof recipe.ingredients === 'string') {
        // Parse ingredients string: "재료1 분량, 재료2 분량, ..."
        const ingredientsList = recipe.ingredients.split(',').map(s => s.trim());
        ingredientsList.forEach(item => {
          // Try to split by space to separate name and amount
          const parts = item.trim().split(/\s+(?=[0-9])/);
          const name = parts[0] || '';
          const amount = parts.slice(1).join(' ') || '';
          this.addIngredientRow(name, amount);
        });
      } else {
        // Fallback: add one empty row
        this.addIngredientRow('', '');
      }
    }

    // Load cooking steps
    const stepsContainer = document.getElementById('steps-edit-container');
    if (stepsContainer) {
      stepsContainer.innerHTML = '';
      if (recipe.steps && Array.isArray(recipe.steps)) {
        recipe.steps.forEach((step, index) => {
          this.addEditStep(step, index + 1);
        });
      } else {
        // Fallback: add one empty step
        this.addEditStep('', 1);
      }
    }

    // Load memo
    const memoInput = document.getElementById('edit-recipe-memo');
    if (memoInput) {
      memoInput.value = recipe.memo || '';
    }
  },

  // Add Ingredient Row
  addIngredientRow(name = '', amount = '') {
    const container = document.getElementById('ingredients-container');
    if (!container) return;

    const row = document.createElement('div');
    row.className = 'ingredient-row';
    row.innerHTML = `
      <input type="text" class="form-input ingredient-name-input" placeholder="재료명" value="${name}" />
      <input type="text" class="form-input ingredient-amount-input" placeholder="분량" value="${amount}" />
      <button type="button" class="btn-remove-ingredient" onclick="this.closest('.ingredient-row').remove()">×</button>
    `;

    container.appendChild(row);
  },

  // Add Edit Step
  addEditStep(stepText = '', stepNumber = null) {
    const container = document.getElementById('steps-edit-container');
    if (!container) return;

    if (!stepNumber) {
      stepNumber = container.querySelectorAll('.step-edit-item').length + 1;
    }

    const step = document.createElement('div');
    step.className = 'step-edit-item';
    step.innerHTML = `
      <div class="step-edit-badge">Step ${stepNumber}</div>
      <div class="step-edit-textarea-wrapper">
        <textarea class="form-textarea step-edit-textarea" placeholder="단계를 설명해주세요.">${stepText}</textarea>
        <button type="button" class="btn-remove-step" onclick="this.closest('.step-edit-item').remove()">×</button>
      </div>
    `;

    container.appendChild(step);
  },

  // Reset Create Recipe Form — 저장 완료 후 폼 초기 상태로 복원
  resetCreateForm() {
    const els = {
      title:       document.getElementById('recipe-title'),
      ingredients: document.getElementById('recipe-ingredients'),
      category:    document.getElementById('recipe-category'),
      memo:        document.getElementById('recipe-memo'),
      count:       document.getElementById('ingredients-count'),
      preview:     document.getElementById('image-preview'),
      imageInput:  document.getElementById('image-input')
    };
    if (els.title)       els.title.value = '';
    if (els.ingredients) els.ingredients.value = '';
    if (els.category)    els.category.value = '';
    if (els.memo)        els.memo.value = '';
    if (els.count)       els.count.textContent = '0';
    if (els.preview)     { els.preview.src = ''; els.preview.style.display = 'none'; }
    if (els.imageInput)  els.imageInput.value = '';

    const stepsContainer = document.getElementById('steps-container');
    if (stepsContainer) {
      stepsContainer.innerHTML = `
        <div class="step-item" data-step="1">
          <div class="step-number">1</div>
          <textarea class="form-textarea step-textarea" placeholder="첫 번째 단계를 설명해주세요."></textarea>
        </div>
        <div class="step-item" data-step="2">
          <div class="step-number step-number--empty">2</div>
          <textarea class="form-textarea step-textarea" placeholder="다음 단계를 설명해주세요."></textarea>
        </div>`;
    }
  },

  // Handle Edit Recipe
  async handleEditRecipe() {
    const recipeId = window.currentDetailRecipeId;
    if (!recipeId) { this.showToast('수정할 레시피를 찾을 수 없습니다.'); return; }

    const title = document.getElementById('edit-recipe-title')?.value;
    const memo = document.getElementById('edit-recipe-memo')?.value || '';

    // Get ingredients — name/amount rows → "name amount" 콤마 구분 텍스트
    const ingredientInputs = document.querySelectorAll('.ingredient-row');
    const ingredientsText = Array.from(ingredientInputs)
      .map(row => {
        const name = (row.querySelector('.ingredient-name-input')?.value || '').trim();
        const amount = (row.querySelector('.ingredient-amount-input')?.value || '').trim();
        return name ? (amount ? `${name} ${amount}` : name) : '';
      })
      .filter(Boolean)
      .join(', ');

    // Get steps
    const steps = Array.from(document.querySelectorAll('.step-edit-textarea'))
      .map(t => t.value.trim())
      .filter(Boolean);

    if (!title || !title.trim()) { this.showToast('레시피 제목을 입력해주세요'); return; }
    if (!ingredientsText) { this.showToast('재료를 입력해주세요'); return; }
    if (steps.length === 0) { this.showToast('조리 순서를 입력해주세요'); return; }

    const category = document.getElementById('edit-recipe-category')?.value || null;
    const imageFile = document.getElementById('image-input-edit')?.files?.[0] || null;

    const saveBtn = document.querySelector('.edit-action-bar .btn-save');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '저장 중...'; }

    const { error } = await Recipe.updateRecipe(
      recipeId,
      {
        title: title.trim(),
        description: '',
        category: category || null,
        ingredients: ingredientsText,
        steps,
        memo,
        imageUrl: window.currentEditRecipeImageUrl || '',
        cookTime: '30분'
      },
      imageFile
    );

    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '수정 완료'; }

    if (error) {
      console.error('레시피 수정 실패:', error);
      if (error.message && (error.message.includes('이미지') || error.message.includes('MB'))) {
        this.showToast(error.message);
      } else {
        this.showToast('수정에 실패했습니다. 다시 시도해주세요.');
      }
      return;
    }

    this.showToast('레시피가 수정되었습니다!');
    // navigate()는 isSameScreen 체크로 renderDetailScreen을 건너뛰므로 강제 렌더 호출
    setTimeout(() => {
      const screenId = 'screen-detail';
      const current = document.getElementById(this.currentScreen);
      if (current) current.classList.remove('is-active');
      const next = document.getElementById(screenId);
      if (next) next.classList.add('is-active');
      this.currentScreen = screenId;
      this.updateBottomNav(screenId);
      this.setActiveTab(screenId);
      this.renderDetailScreen();
    }, 300);
  }
};

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
