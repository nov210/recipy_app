/* Recipe — Supabase CRUD + Image Storage */

// Supabase DB snake_case → JS camelCase 변환
function mapRecipe(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description || '',
    category: row.category || '',
    ingredients: row.ingredients || '',
    steps: Array.isArray(row.steps) ? row.steps : (row.steps ? JSON.parse(row.steps) : []),
    memo: row.memo || '',
    imageUrl: row.image_url || '',
    cookTime: row.cook_time || '30분',
    isShared: row.is_shared || false,
    shareSlug: row.share_slug || null,
    isSaved: true,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

const CATEGORIES = ['전체', '한식', '양식', '디저트', '간단요리', '일식', '중식'];

const Recipe = {
  // 내 레시피 목록 조회
  async getMyRecipes(filter = 'all', query = '') {
    try {
      const user = Auth.getUser();
      if (!user) return { data: [], error: null };

      let q = supabase
        .from('recipes')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (filter && filter !== 'all' && filter !== '전체') {
        q = q.eq('category', filter);
      }

      if (query && query.trim()) {
        q = q.or(`title.ilike.%${query}%,description.ilike.%${query}%,ingredients.ilike.%${query}%`);
      }

      const { data, error } = await q;
      if (error) return { data: null, error };
      return { data: (data || []).map(mapRecipe), error: null };
    } catch (error) {
      console.error('Get recipes error:', error);
      return { data: null, error };
    }
  },

  // 레시피 상세 조회
  async getRecipe(id) {
    try {
      const { data, error } = await supabase
        .from('recipes')
        .select('*')
        .eq('id', id)
        .single();
      if (error) return { data: null, error };
      return { data: mapRecipe(data), error: null };
    } catch (error) {
      console.error('Get recipe error:', error);
      return { data: null, error };
    }
  },

  // 레시피 등록
  async createRecipe(formData, imageFile = null) {
    try {
      const user = Auth.getUser();
      if (!user) return { data: null, error: new Error('로그인이 필요합니다.') };

      let imageUrl = '';
      if (imageFile) {
        const { url, error: uploadError } = await this.uploadImage(imageFile, user.id);
        if (uploadError) return { data: null, error: uploadError };
        imageUrl = url;
      }

      const payload = {
        user_id: user.id,
        title: formData.title,
        description: formData.description || '',
        category: formData.category || null,
        ingredients: formData.ingredients || '',
        steps: formData.steps || [],
        memo: formData.memo || '',
        image_url: imageUrl || null,
        cook_time: formData.cookTime || '30분',
        is_shared: false
      };

      const { data, error } = await supabase
        .from('recipes')
        .insert(payload)
        .select()
        .single();

      if (error) return { data: null, error };
      return { data: mapRecipe(data), error: null };
    } catch (error) {
      console.error('Create recipe error:', error);
      return { data: null, error };
    }
  },

  // 레시피 수정
  async updateRecipe(id, formData, imageFile = null) {
    try {
      const user = Auth.getUser();
      if (!user) return { data: null, error: new Error('로그인이 필요합니다.') };

      let imageUrl = formData.imageUrl || '';
      if (imageFile) {
        const { url, error: uploadError } = await this.uploadImage(imageFile, user.id);
        if (uploadError) return { data: null, error: uploadError };
        imageUrl = url;
      }

      const payload = {
        title: formData.title,
        description: formData.description || '',
        category: formData.category || null,
        ingredients: formData.ingredients || '',
        steps: formData.steps || [],
        memo: formData.memo || '',
        image_url: imageUrl,
        cook_time: formData.cookTime || '30분'
      };

      const { data, error } = await supabase
        .from('recipes')
        .update(payload)
        .eq('id', id)
        .eq('user_id', user.id)
        .select()
        .single();

      if (error) return { data: null, error };
      return { data: mapRecipe(data), error: null };
    } catch (error) {
      console.error('Update recipe error:', error);
      return { data: null, error };
    }
  },

  // 레시피 삭제
  async deleteRecipe(id) {
    try {
      const user = Auth.getUser();
      if (!user) return { error: new Error('로그인이 필요합니다.') };

      const { error } = await supabase
        .from('recipes')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      return { error };
    } catch (error) {
      console.error('Delete recipe error:', error);
      return { error };
    }
  },

  // 삭제 확인 (모달에서 호출)
  async confirmDelete(recipeId) {
    try {
      // 삭제 전 imageUrl 확보 (Storage 정리용)
      const { data: recipe } = await this.getRecipe(recipeId);

      const { error } = await this.deleteRecipe(recipeId);
      UI.closeDeleteModal();

      if (error) {
        console.error('Delete recipe error:', error);
        App.showToast('삭제에 실패했습니다.');
        return;
      }

      // Storage 파일 삭제 (best-effort — 실패해도 레시피 삭제는 이미 완료)
      if (recipe?.imageUrl) {
        const marker = '/object/public/recipe-images/';
        const idx = recipe.imageUrl.indexOf(marker);
        if (idx !== -1) {
          const storagePath = decodeURIComponent(recipe.imageUrl.slice(idx + marker.length));
          supabase.storage.from('recipe-images').remove([storagePath])
            .catch(err => console.warn('Storage 파일 삭제 실패 (무시):', err));
        }
      }

      App.showToast('레시피가 삭제되었습니다');
      setTimeout(() => App.navigate('screen-home'), 500);
    } catch (error) {
      console.error('Delete error:', error);
      App.showToast('삭제에 실패했습니다.');
    }
  },

  // 이미지 업로드
  async uploadImage(file, userId) {
    try {
      if (!file.type.startsWith('image/')) {
        return { url: '', error: new Error('이미지 파일만 업로드할 수 있습니다.') };
      }
      if (file.size > 10 * 1024 * 1024) {
        return { url: '', error: new Error('파일 크기는 10MB 이하여야 합니다.') };
      }

      const ext = file.name.split('.').pop().toLowerCase();
      const path = `${userId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

      const { error } = await supabase.storage
        .from('recipe-images')
        .upload(path, file, { upsert: true, contentType: file.type });

      if (error) return { url: '', error };

      const { data } = supabase.storage
        .from('recipe-images')
        .getPublicUrl(path);

      return { url: data.publicUrl, error: null };
    } catch (error) {
      console.error('Upload image error:', error);
      return { url: '', error };
    }
  },

  // 공유 상태 업데이트 (is_shared + share_slug 동시 저장)
  // shareSlug: 최초 공유 시 Share._generateSlug()로 생성한 값 전달, 이미 있으면 null 전달
  async setShared(id, isShared, shareSlug = null) {
    try {
      const user = Auth.getUser();
      if (!user) return { error: new Error('로그인이 필요합니다.') };

      const payload = { is_shared: isShared };
      if (isShared && shareSlug) payload.share_slug = shareSlug;

      const { data, error } = await supabase
        .from('recipes')
        .update(payload)
        .eq('id', id)
        .eq('user_id', user.id)
        .select('id, is_shared, share_slug')
        .single();

      if (error) return { data: null, error };
      return {
        data: { id: data.id, isShared: data.is_shared, shareSlug: data.share_slug },
        error: null
      };
    } catch (error) {
      return { data: null, error };
    }
  },

  // 동기 조회 — 제거 예정, 하위 호환용 stub
  getRecipeSync(_id) {
    return { data: null, error: new Error('비동기 getRecipe를 사용하세요') };
  },

  // 카테고리 목록
  getCategories() {
    return CATEGORIES;
  },

  // 레시피 카드 HTML 생성
  renderCard(recipe) {
    const badgeHtml = recipe.isShared
      ? '<div class="recipe-card-badge shared">공유됨</div>'
      : recipe.isSaved
      ? '<div class="recipe-card-badge saved">저장됨</div>'
      : '';

    const createdDate = new Date(recipe.createdAt).toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).replace(/\./g, '');

    const imgSrc = recipe.imageUrl || 'assets/images/Hero Image Section.jpg';

    return `<div class="recipe-card" data-recipe-id="${recipe.id}">
      <div class="recipe-card-image">
        <img src="${imgSrc}" alt="${recipe.title}" loading="lazy" onerror="this.src='assets/images/Hero Image Section.jpg'">
        ${badgeHtml}
      </div>
      <div class="recipe-card-content">
        <div class="recipe-card-header">
          <h3 class="recipe-card-title">${recipe.title}</h3>
          <div class="recipe-card-like" data-recipe-id="${recipe.id}">♡</div>
        </div>
        <p class="recipe-card-description">${recipe.description}</p>
        <div class="recipe-card-footer">
          <span class="recipe-card-date">${createdDate}</span>
          <div class="recipe-card-meta">
            <span class="recipe-card-meta-icon">⏱</span>
            <span>${recipe.cookTime}</span>
          </div>
        </div>
      </div>
    </div>`;
  },

  // 레시피 목록 HTML 생성
  renderList(recipes) {
    if (!recipes || recipes.length === 0) {
      return `<div class="recipe-list-state">
        <div style="font-size:48px;margin-bottom:12px;">🍽️</div>
        <p>등록된 레시피가 없습니다.<br>첫 레시피를 등록해보세요!</p>
      </div>`;
    }
    return recipes.map(r => this.renderCard(r)).join('');
  }
};
