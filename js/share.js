/* Share — Recipe Sharing Functions */

const Share = {
  // 공유 URL 생성 — share_slug 있으면 사용, 없으면 recipe.id 사용
  // 공개 레시피 페이지 구현 전까지는 ?recipe= 파라미터 방식으로 URL 구조 준비
  getShareUrl(recipe) {
    const key = recipe.shareSlug || recipe.id;
    return `${window.location.origin}?recipe=${key}`;
  },

  // share_slug 생성 — timestamp(base36) + random 4자
  _generateSlug() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  },

  // 레시피 캐시 조회 → 없으면 Supabase 조회
  // renderShareScreen()에서 window.currentShareRecipe에 이미 로드된 경우 DB 요청 생략
  async _getRecipe(recipeId) {
    if (window.currentShareRecipe?.id === recipeId) {
      return { data: window.currentShareRecipe, error: null };
    }
    return await Recipe.getRecipe(recipeId);
  },

  // is_shared = true 업데이트 + share_slug 최초 생성·저장
  // 공유 버튼을 실제로 실행한 시점에만 호출됨 (공유 화면 진입 시에는 호출 안 함)
  async markAsShared(recipeId) {
    const { data: recipe } = await this._getRecipe(recipeId);

    // 이미 slug가 있으면 재사용, 없으면 새로 생성
    const slug = recipe?.shareSlug || this._generateSlug();

    const { data, error } = await Recipe.setShared(recipeId, true, slug);

    if (!error) {
      // 캐시 동기화 — 다음 공유 버튼 클릭 시 DB 재조회 없이 최신 slug 사용 가능
      if (window.currentShareRecipe?.id === recipeId) {
        window.currentShareRecipe.isShared = true;
        if (data?.shareSlug) window.currentShareRecipe.shareSlug = data.shareSlug;
      }
    }
    return { data, error };
  },

  // 링크 복사 — is_shared 업데이트 후 클립보드에 공유 URL 복사
  async copyLink(recipeId) {
    try {
      const { data: recipe, error: fetchError } = await this._getRecipe(recipeId);
      if (fetchError || !recipe) {
        App.showToast('레시피를 찾을 수 없습니다.');
        return { error: fetchError || new Error('Recipe not found') };
      }

      // is_shared 업데이트 (slug 생성 포함)
      const { error: shareError } = await this.markAsShared(recipeId);
      if (shareError) {
        console.warn('is_shared 업데이트 실패 (링크 복사는 계속 진행):', shareError);
      }

      // 업데이트된 캐시에서 URL 생성
      const updatedRecipe = window.currentShareRecipe?.id === recipeId
        ? window.currentShareRecipe
        : recipe;
      const url = this.getShareUrl(updatedRecipe);

      await navigator.clipboard.writeText(url);
      App.showToast('링크가 복사되었습니다!');
      return { error: null };
    } catch (error) {
      console.error('Copy link error:', error);
      App.showToast('링크 복사에 실패했습니다.');
      return { error };
    }
  },

  // 기타 공유 (Web Share API) — is_shared 업데이트 후 브라우저 공유 시트 오픈
  async webShare(recipeId) {
    try {
      if (!navigator.share) {
        App.showToast('이 브라우저에서는 공유 기능을 지원하지 않습니다.');
        return { error: new Error('Web Share API not supported') };
      }

      const { data: recipe, error: fetchError } = await this._getRecipe(recipeId);
      if (fetchError || !recipe) {
        App.showToast('레시피를 찾을 수 없습니다.');
        return { error: fetchError || new Error('Recipe not found') };
      }

      // 공유 실행 전 is_shared 업데이트
      const { error: shareError } = await this.markAsShared(recipeId);
      if (shareError) {
        console.warn('is_shared 업데이트 실패 (공유는 계속 진행):', shareError);
      }

      const updatedRecipe = window.currentShareRecipe?.id === recipeId
        ? window.currentShareRecipe
        : recipe;
      const url = this.getShareUrl(updatedRecipe);

      await navigator.share({
        title: recipe.title,
        text: recipe.description || '맛있는 레시피를 공유합니다.',
        url
      });

      App.showToast('공유했습니다!');
      return { error: null };
    } catch (error) {
      // 사용자가 직접 취소한 경우는 에러 아님
      if (error.name !== 'AbortError') {
        console.error('Share error:', error);
        App.showToast('공유에 실패했습니다.');
      }
      return { error };
    }
  },

  // 카카오톡 공유 — Kakao JS SDK v2 (Kakao.Share.sendDefault)
  async kakaoShare(recipeId) {
    if (typeof window.Kakao === 'undefined' || !window.Kakao.isInitialized?.()) {
      App.showToast('카카오 SDK가 로드되지 않았습니다. 잠시 후 다시 시도해주세요.');
      return { error: new Error('Kakao SDK not initialized') };
    }

    const { data: recipe, error: fetchError } = await this._getRecipe(recipeId);
    if (fetchError || !recipe) {
      App.showToast('레시피를 찾을 수 없습니다.');
      return { error: fetchError || new Error('Recipe not found') };
    }

    await this.markAsShared(recipeId);
    const updatedRecipe = window.currentShareRecipe?.id === recipeId
      ? window.currentShareRecipe
      : recipe;
    const url = this.getShareUrl(updatedRecipe);

    try {
      if (recipe.imageUrl) {
        // 이미지 있는 경우: feed 타입 (썸네일 포함)
        window.Kakao.Share.sendDefault({
          objectType: 'feed',
          content: {
            title: recipe.title,
            description: recipe.description || '맛있는 레시피를 공유합니다.',
            imageUrl: recipe.imageUrl,
            link: { mobileWebUrl: url, webUrl: url }
          },
          buttons: [{
            title: '레시피 보기',
            link: { mobileWebUrl: url, webUrl: url }
          }]
        });
      } else {
        // 이미지 없는 경우: text 타입
        window.Kakao.Share.sendDefault({
          objectType: 'text',
          text: `[My Recipe Book] ${recipe.title}\n${recipe.description || '맛있는 레시피를 공유합니다.'}`,
          link: { mobileWebUrl: url, webUrl: url },
          buttons: [{
            title: '레시피 보기',
            link: { mobileWebUrl: url, webUrl: url }
          }]
        });
      }
      return { error: null };
    } catch (error) {
      console.error('Kakao share error:', error);
      App.showToast('카카오톡 공유에 실패했습니다.');
      return { error };
    }
  },

  // 문자 메시지 공유 — is_shared 업데이트 후 SMS 앱 오픈
  async smsShare(recipeId) {
    try {
      const { data: recipe, error: fetchError } = await this._getRecipe(recipeId);
      if (fetchError || !recipe) {
        App.showToast('레시피를 찾을 수 없습니다.');
        return { error: fetchError || new Error('Recipe not found') };
      }

      await this.markAsShared(recipeId);

      const updatedRecipe = window.currentShareRecipe?.id === recipeId
        ? window.currentShareRecipe
        : recipe;
      const url = this.getShareUrl(updatedRecipe);
      const message = `[My Recipe Book] ${recipe.title}\n${recipe.description}\n\n레시피 보기: ${url}`;

      window.location.href = `sms:?body=${encodeURIComponent(message)}`;
      return { error: null };
    } catch (error) {
      console.error('SMS share error:', error);
      App.showToast('문자 공유에 실패했습니다.');
      return { error };
    }
  }
};
