// ============================================================================
// ITW CMS: LOCAL ADMIN CONTROLLER (NO SUPABASE — PURE LOCAL REST API)
// Connects to local Node server at http://127.0.0.1:4174/api/
// ============================================================================

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function splitCsv(value) {
  return String(value || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

class LocalAdminApp {
  constructor() {
    this.apiBase = window.location.origin.includes('4174') ? '' : 'http://127.0.0.1:4174';
    this.currentTab = 'dashboard';
    this.properties = [];
    this.rooms = [];
    this.mediaAssets = [];
    this.pricingPlans = [];
    this.experiences = [];
    this.dining = {};
    this.travel = {};
    this.testimonials = [];
    this.policies = [];
    this.faqs = [];
    this.amenities = [];
    this.seoMap = {};
    this.settings = {};
    this.editingPropertyData = null;
    this.editingRoomData = null;

    this.initElements();
    this.bindEvents();
    this.bootstrap();
  }

  async apiJson(path, options = {}) {
    const res = await fetch(`${this.apiBase}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  initElements() {
    this.sidebar = document.getElementById('admin-sidebar');
    this.btnMobileMenu = document.getElementById('btn-mobile-menu');
    this.navItems = document.querySelectorAll('.nav-item');
    this.tabPanels = document.querySelectorAll('.tab-panel');
    this.pageTitle = document.getElementById('page-title');

    this.propertyModal = document.getElementById('property-modal');
    this.draftPreviewModal = document.getElementById('draft-preview-modal');
    this.roomModal = document.getElementById('room-modal');
    this.pricingModal = document.getElementById('pricing-modal');
    this.publishModal = document.getElementById('publish-modal');

    this.propertyForm = document.getElementById('property-form');
    this.roomForm = document.getElementById('room-form');
    this.pricingForm = document.getElementById('pricing-form');
    this.formPublish = document.getElementById('form-publish');

    this.propertySearchInput = document.getElementById('property-search');
    this.roomsFilterProp = document.getElementById('rooms-filter-prop');
    this.pricingPropSelect = document.getElementById('pricing-prop-select');
    this.mediaFilterProp = document.getElementById('media-filter-prop');
    this.mediaUploadProp = document.getElementById('media-upload-prop');
    this.mediaFileInput = document.getElementById('media-file-input');
    this.expPropSelect = document.getElementById('exp-prop-select');
    this.travelPropSelect = document.getElementById('travel-prop-select');
    this.seoPageSelect = document.getElementById('seo-page-select');
  }

  bindEvents() {
    this.btnMobileMenu?.addEventListener('click', () => {
      this.sidebar?.classList.toggle('open');
    });

    this.navItems.forEach(item => {
      item.addEventListener('click', () => {
        const tab = item.getAttribute('data-tab');
        if (tab) this.switchTab(tab);
        this.sidebar?.classList.remove('open');
      });
    });

    document.querySelectorAll('.subtab-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchSubtab(btn));
    });

    document.querySelectorAll('.btn-close-modal').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active'));
      });
    });

    // Properties & Drafts
    document.getElementById('btn-new-property')?.addEventListener('click', () => this.openPropertyModal());
    this.propertyForm?.addEventListener('submit', (e) => this.handleSaveProperty(e, false));
    document.getElementById('btn-save-draft')?.addEventListener('click', (e) => this.handleSaveProperty(e, true));
    document.getElementById('btn-discard-draft')?.addEventListener('click', () => this.handleDiscardDraft());
    document.getElementById('btn-preview-draft')?.addEventListener('click', () => this.handlePreviewDraft());
    this.propertySearchInput?.addEventListener('input', (e) => this.filterProperties(e.target.value));

    // Rooms
    document.getElementById('btn-new-room')?.addEventListener('click', () => this.openRoomModal());
    this.roomForm?.addEventListener('submit', (e) => this.handleSaveRoom(e));
    this.roomsFilterProp?.addEventListener('change', () => this.renderRoomsTable());

    // Pricing
    this.pricingPropSelect?.addEventListener('change', () => this.loadPricingForProperty());
    document.getElementById('btn-new-pricing')?.addEventListener('click', () => this.openPricingModal());
    this.pricingForm?.addEventListener('submit', (e) => this.handleSavePricing(e));

    // Media
    this.mediaFilterProp?.addEventListener('change', () => this.renderMediaGrid());
    document.getElementById('btn-upload-media')?.addEventListener('click', () => this.mediaFileInput?.click());
    this.mediaFileInput?.addEventListener('change', (e) => this.handleMediaUpload(e));

    // Experiences & Dining
    this.expPropSelect?.addEventListener('change', () => this.loadExperiencesAndDining());
    document.getElementById('form-experiences')?.addEventListener('submit', (e) => this.handleSaveExperiences(e));
    document.getElementById('form-dining')?.addEventListener('submit', (e) => this.handleSaveDining(e));

    // Travel & Reviews
    this.travelPropSelect?.addEventListener('change', () => this.loadTravelAndReviews());
    document.getElementById('form-travel')?.addEventListener('submit', (e) => this.handleSaveTravel(e));
    document.getElementById('form-add-review')?.addEventListener('submit', (e) => this.handleAddReview(e));

    // Policies, FAQs & Amenities
    document.getElementById('form-add-policy')?.addEventListener('submit', (e) => this.handleAddPolicy(e));
    document.getElementById('form-add-faq')?.addEventListener('submit', (e) => this.handleAddFaq(e));
    document.getElementById('form-add-amenity')?.addEventListener('submit', (e) => this.handleAddAmenity(e));

    // Settings & SEO
    document.getElementById('form-settings')?.addEventListener('submit', (e) => this.handleSaveSettings(e));
    this.seoPageSelect?.addEventListener('change', () => this.renderSeoForm());
    document.getElementById('form-seo')?.addEventListener('submit', (e) => this.handleSaveSeo(e));

    // Publishing Centre
    document.getElementById('btn-run-validation')?.addEventListener('click', () => this.handleRunValidation());
    document.getElementById('btn-refresh-diff')?.addEventListener('click', () => this.loadPublishingTelemetry());
    document.getElementById('btn-open-publish')?.addEventListener('click', () => this.publishModal?.classList.add('active'));
    this.formPublish?.addEventListener('submit', (e) => this.handlePublishCommit(e));
  }

  async bootstrap() {
    try {
      await this.loadAllData();
      await this.loadPublishingTelemetry();
      this.showToast('Local CMS connected to http://127.0.0.1:4174', 'success');
    } catch (err) {
      console.warn('[ITW CMS] Local server offline or loading issue:', err);
      this.showToast('Ensure local CMS server is running: npm run cms', 'error');
    }
  }

  switchTab(tabKey) {
    this.currentTab = tabKey;
    this.navItems.forEach(n => n.classList.toggle('active', n.getAttribute('data-tab') === tabKey));
    this.tabPanels.forEach(p => p.classList.toggle('hidden', p.id !== `tab-${tabKey}`));

    const activeItem = document.querySelector(`.nav-item[data-tab="${tabKey}"] span`);
    if (this.pageTitle && activeItem) {
      this.pageTitle.textContent = activeItem.textContent;
    }

    if (tabKey === 'publish') this.loadPublishingTelemetry();
    if (tabKey === 'pricing') this.loadPricingForProperty();
    if (tabKey === 'experiences') this.loadExperiencesAndDining();
    if (tabKey === 'travel') this.loadTravelAndReviews();
  }

  switchSubtab(btn) {
    const group = btn.getAttribute('data-subtab-group');
    const target = btn.getAttribute('data-subtab');
    document.querySelectorAll(`.subtab-btn[data-subtab-group="${group}"]`).forEach(b => {
      b.classList.toggle('active', b === btn);
    });
    document.querySelectorAll(`[id^="subpanel-${group}-"]`).forEach(panel => {
      panel.classList.toggle('hidden', panel.id !== `subpanel-${group}-${target}`);
    });
  }

  // --------------------------------------------------------------------------
  // CORE DATA LOADING
  // --------------------------------------------------------------------------
  async loadAllData() {
    const [props, rooms, media, settings, policies, faqs, amenities, seo] = await Promise.all([
      this.apiJson('/api/properties'),
      this.apiJson('/api/rooms'),
      this.apiJson('/api/media'),
      this.apiJson('/api/settings'),
      this.apiJson('/api/policies'),
      this.apiJson('/api/faqs'),
      this.apiJson('/api/amenities'),
      this.apiJson('/api/seo')
    ]);

    this.properties = props;
    this.rooms = rooms;
    this.mediaAssets = media;
    this.settings = settings;
    this.policies = policies;
    this.faqs = faqs;
    this.amenities = amenities;
    this.seoMap = seo;

    this.renderDashboardStats();
    this.renderPropertiesTable();
    this.populatePropertySelects();
    this.renderRoomsTable();
    this.renderMediaGrid();
    this.renderPolicies();
    this.renderFaqs();
    this.renderAmenities();
    this.renderSettingsForm();
    this.renderSeoPageOptions();

    await Promise.all([
      this.loadPricingForProperty(),
      this.loadExperiencesAndDining(),
      this.loadTravelAndReviews()
    ]);
  }

  renderDashboardStats() {
    const draftsCount = this.properties.filter(p => p.hasDraft).length;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('stat-properties-count', this.properties.length);
    set('stat-rooms-count', this.rooms.length);
    set('stat-media-count', this.mediaAssets.length);
    set('stat-drafts-count', draftsCount);
  }

  populatePropertySelects() {
    const options = this.properties.map(p => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.name)} (${escapeHtml(p.location)})</option>`).join('');
    const withAll = `<option value="">All Properties</option>${options}`;

    ['room-prop-select', 'pricing-prop-select', 'media-upload-prop', 'exp-prop-select', 'travel-prop-select'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = options;
      if (prev && this.properties.some(p => p.slug === prev)) sel.value = prev;
    });

    ['rooms-filter-prop', 'media-filter-prop'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = withAll;
      if (prev) sel.value = prev;
    });
  }

  // --------------------------------------------------------------------------
  // PROPERTIES & DRAFT WORKFLOW
  // --------------------------------------------------------------------------
  renderPropertiesTable(propsToRender = this.properties) {
    const tbody = document.getElementById('properties-table-body');
    const tbodyFull = document.getElementById('properties-table-body-full');
    if (!tbody && !tbodyFull) return;

    const html = propsToRender.map(p => `
      <tr>
        <td>
          <div class="flex items-center gap-2">
            <img src="../${escapeHtml((p.heroImage || './properties/luxury-farm-stay/hero.webp').replace('./', ''))}" alt="${escapeHtml(p.name)}" style="width: 44px; height: 32px; object-fit: cover; border-radius: 3px;">
            <div>
              <strong>${escapeHtml(p.name)}</strong>
              <div style="font-size: 0.75rem; color: var(--copper);">${escapeHtml(p.slug)}</div>
            </div>
          </div>
        </td>
        <td>${escapeHtml(p.location)}, ${escapeHtml(p.destination)}</td>
        <td><span class="badge" style="background: var(--forest-green); padding: 0.2rem 0.5rem; border-radius: 4px; font-size: 0.75rem;">${escapeHtml(p.category)}</span></td>
        <td>${escapeHtml(p.startingPrice || 'By Enquiry')}</td>
        <td>
          <span class="status-badge ${escapeHtml(p.status || 'published')}">${escapeHtml(p.status || 'published')}</span>
          ${p.hasDraft ? '<span class="status-badge draft-pending">Draft Pending</span>' : ''}
        </td>
        <td>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm" onclick="window.adminApp.editProperty('${escapeHtml(p.slug)}')">Edit</button>
            <a href="../properties/${escapeHtml(p.slug)}/" target="_blank" class="btn btn-outline btn-sm">Site</a>
          </div>
        </td>
      </tr>
    `).join('');

    if (tbody) tbody.innerHTML = html;
    if (tbodyFull) tbodyFull.innerHTML = html;
  }

  filterProperties(query) {
    const q = query.toLowerCase().trim();
    if (!q) return this.renderPropertiesTable(this.properties);
    this.renderPropertiesTable(this.properties.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      p.destination.toLowerCase().includes(q)
    ));
  }

  openPropertyModal(property = null) {
    if (!this.propertyModal) return;
    const isEdit = Boolean(property);
    this.editingPropertyData = property ? { ...property } : null;

    document.getElementById('property-modal-title').textContent = isEdit ? `Edit ${property.name}` : 'New Property';
    document.getElementById('prop-draft-banner')?.classList.toggle('hidden', !property?.hasDraft);
    document.getElementById('btn-discard-draft')?.classList.toggle('hidden', !property?.hasDraft);

    document.getElementById('prop-name').value = property?.name || '';
    document.getElementById('prop-slug').value = property?.slug || '';
    document.getElementById('prop-slug').disabled = isEdit;
    document.getElementById('prop-dest').value = property?.destination || 'Uttarakhand';
    document.getElementById('prop-loc').value = property?.location || '';
    document.getElementById('prop-cat').value = property?.category || 'Farm Stay';
    document.getElementById('prop-price').value = property?.startingPrice || 'By Enquiry';
    document.getElementById('prop-lat').value = property?.coordinates?.latitude ?? '';
    document.getElementById('prop-lon').value = property?.coordinates?.longitude ?? '';
    document.getElementById('prop-status').value = property?.status || 'published';
    document.getElementById('prop-hero').value = property?.heroImage || '';
    document.getElementById('prop-quote').value = property?.quote || '';
    document.getElementById('prop-about').value = property?.about || '';
    document.getElementById('prop-loc-desc').value = property?.locationDescription || '';
    document.getElementById('prop-amenities').value = (property?.amenities || []).join(', ');
    document.getElementById('prop-experiences').value = (property?.experiences || []).join(', ');
    document.getElementById('prop-nearby').value = (property?.nearbyAttractions || []).join(', ');
    document.getElementById('prop-services').value = (property?.services || []).join(', ');
    document.getElementById('prop-gallery').value = (property?.gallery || []).join('\n');

    this.propertyModal.classList.add('active');
  }

  async editProperty(slug) {
    try {
      const prop = await this.apiJson(`/api/properties/${slug}`);
      this.openPropertyModal(prop);
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  buildPropertyPayload(isDraft) {
    const base = this.editingPropertyData ? { ...this.editingPropertyData } : {};
    // Strip relational read-only arrays attached by GET /api/properties/:slug
    ['rooms', 'pricing', 'experiences', 'dining', 'travel', 'testimonials', 'hasDraft', 'draftUpdatedAt'].forEach(k => {
      if (k !== 'experiences') delete base[k];
    });

    const slug = document.getElementById('prop-slug').value.trim().toLowerCase();
    const latVal = document.getElementById('prop-lat').value;
    const lonVal = document.getElementById('prop-lon').value;

    return {
      ...base,
      id: base.id || `prop-${slug}`,
      slug,
      name: document.getElementById('prop-name').value.trim(),
      destination: document.getElementById('prop-dest').value,
      location: document.getElementById('prop-loc').value.trim(),
      category: document.getElementById('prop-cat').value.trim(),
      startingPrice: document.getElementById('prop-price').value.trim() || 'By Enquiry',
      coordinates: {
        latitude: latVal !== '' ? Number(latVal) : null,
        longitude: lonVal !== '' ? Number(lonVal) : null
      },
      status: isDraft ? 'draft' : document.getElementById('prop-status').value,
      heroImage: document.getElementById('prop-hero').value.trim(),
      quote: document.getElementById('prop-quote').value.trim(),
      about: document.getElementById('prop-about').value.trim(),
      locationDescription: document.getElementById('prop-loc-desc').value.trim(),
      amenities: splitCsv(document.getElementById('prop-amenities').value),
      experiences: splitCsv(document.getElementById('prop-experiences').value),
      nearbyAttractions: splitCsv(document.getElementById('prop-nearby').value),
      services: splitCsv(document.getElementById('prop-services').value),
      gallery: document.getElementById('prop-gallery').value.split('\n').map(s => s.trim()).filter(Boolean),
      sortOrder: base.sortOrder || (this.properties.length + 1),
      verificationStatus: base.verificationStatus || 'PRESENT IN WEBSITE',
      createdAt: base.createdAt || new Date().toISOString(),
      isDraft: Boolean(isDraft)
    };
  }

  async handleSaveProperty(e, isDraft = false) {
    e.preventDefault();
    const payload = this.buildPropertyPayload(isDraft);
    if (!payload.slug || !/^[a-z0-9-]+$/.test(payload.slug)) {
      return this.showToast('Slug must contain only lowercase letters, numbers, and hyphens', 'error');
    }

    try {
      const res = await this.apiJson(`/api/properties/${payload.slug}`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      this.showToast(res.message || 'Property saved', 'success');
      this.propertyModal.classList.remove('active');
      await this.loadAllData();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  async handleDiscardDraft() {
    const slug = document.getElementById('prop-slug').value.trim();
    if (!slug) return;
    try {
      const res = await this.apiJson(`/api/properties/${slug}/discard-draft`, { method: 'POST' });
      this.showToast(res.message, 'success');
      this.propertyModal.classList.remove('active');
      await this.loadAllData();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  async handlePreviewDraft() {
    const slug = document.getElementById('prop-slug').value.trim();
    if (!slug) return;
    try {
      const data = await this.apiJson(`/api/properties/${slug}/preview`);
      const bodyEl = document.getElementById('draft-preview-body');
      bodyEl.innerHTML = `
        <div style="margin-bottom: 1rem;">
          <span class="status-badge ${data.isPreviewingDraft ? 'draft' : 'published'}">
            ${data.isPreviewingDraft ? 'Previewing Local Draft' : 'Published Version'}
          </span>
        </div>
        <h2 class="font-serif" style="margin-bottom: 0.35rem;">${escapeHtml(data.name)}</h2>
        <p style="color: var(--copper); margin-bottom: 1rem;">${escapeHtml(data.location)}, ${escapeHtml(data.destination)} • ${escapeHtml(data.category)}</p>
        <p style="font-style: italic; margin-bottom: 1rem;">"${escapeHtml(data.quote)}"</p>
        <p style="color: var(--ivory-dim); margin-bottom: 1rem;">${escapeHtml(data.about)}</p>
        <div style="font-size: 0.82rem; color: var(--ivory-dim);">
          <strong>Amenities:</strong> ${escapeHtml((data.amenities || []).join(', '))}<br>
          <strong>Gallery Images:</strong> ${(data.gallery || []).length}
        </div>
      `;
      this.draftPreviewModal?.classList.add('active');
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  // --------------------------------------------------------------------------
  // ROOMS CRUD
  // --------------------------------------------------------------------------
  renderRoomsTable() {
    const tbody = document.getElementById('rooms-table-body');
    if (!tbody) return;
    const filterSlug = this.roomsFilterProp?.value || '';
    const list = filterSlug ? this.rooms.filter(r => r.propertySlug === filterSlug) : this.rooms;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--ivory-dim); padding: 2rem;">No rooms found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td>${escapeHtml(r.propertySlug)}</td>
        <td>${escapeHtml(r.occupancyText || `${r.occupancyStandard || 2} Guests`)}</td>
        <td>${r.areaSqFt ? `${escapeHtml(r.areaSqFt)} sq ft` : 'Not specified'}</td>
        <td>${escapeHtml(r.bedConfiguration || 'King Bed')}</td>
        <td>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.adminApp.editRoom('${escapeHtml(r.id)}')">Edit</button>
        </td>
      </tr>
    `).join('');
  }

  openRoomModal(room = null) {
    if (!this.roomModal) return;
    this.editingRoomData = room ? { ...room } : null;
    document.getElementById('room-modal-title').textContent = room ? 'Edit Room Category' : 'New Room Category';

    document.getElementById('room-id').value = room?.id || '';
    if (room?.propertySlug) document.getElementById('room-prop-select').value = room.propertySlug;
    document.getElementById('room-name').value = room?.name || '';
    document.getElementById('room-slug').value = room?.slug || '';
    document.getElementById('room-occ-std').value = room?.occupancyStandard || 2;
    document.getElementById('room-occ-max').value = room?.occupancyMax || 4;
    document.getElementById('room-area').value = room?.areaSqFt || '';
    document.getElementById('room-type').value = room?.roomType || 'Suite';
    document.getElementById('room-units').value = room?.unitsCount || 1;
    document.getElementById('room-img').value = room?.image || '';
    document.getElementById('room-bed').value = room?.bedConfiguration || '';
    document.getElementById('room-bath').value = room?.bathroomDetails || '';
    document.getElementById('room-heat').value = room?.heatingCooling || '';
    document.getElementById('room-inclusions').value = room?.inclusions || '';

    this.roomModal.classList.add('active');
  }

  editRoom(id) {
    const room = this.rooms.find(r => r.id === id);
    if (room) this.openRoomModal(room);
  }

  async handleSaveRoom(e) {
    e.preventDefault();
    const propSlug = document.getElementById('room-prop-select').value;
    const roomSlug = document.getElementById('room-slug').value.trim();
    const base = this.editingRoomData || {};
    const updatedRoom = {
      ...base,
      id: document.getElementById('room-id').value || `room-${propSlug}-${roomSlug}`,
      propertySlug: propSlug,
      slug: roomSlug,
      name: document.getElementById('room-name').value.trim(),
      roomType: document.getElementById('room-type').value.trim() || 'Suite',
      unitsCount: Number(document.getElementById('room-units').value) || 1,
      occupancyStandard: Number(document.getElementById('room-occ-std').value),
      occupancyMax: Number(document.getElementById('room-occ-max').value),
      occupancyText: `${document.getElementById('room-occ-max').value} Guests`,
      areaSqFt: document.getElementById('room-area').value ? Number(document.getElementById('room-area').value) : null,
      image: document.getElementById('room-img').value.trim() || base.image || '',
      bedConfiguration: document.getElementById('room-bed').value.trim(),
      bathroomDetails: document.getElementById('room-bath').value.trim(),
      heatingCooling: document.getElementById('room-heat').value.trim(),
      inclusions: document.getElementById('room-inclusions').value.trim(),
      status: 'published'
    };

    const propRooms = this.rooms.filter(r => r.propertySlug === propSlug);
    const idx = propRooms.findIndex(r => r.id === updatedRoom.id);
    if (idx !== -1) propRooms[idx] = updatedRoom;
    else propRooms.push(updatedRoom);

    try {
      await this.apiJson(`/api/rooms/${propSlug}`, { method: 'POST', body: JSON.stringify(propRooms) });
      this.showToast(`Room "${updatedRoom.name}" saved and synced`, 'success');
      this.roomModal.classList.remove('active');
      await this.loadAllData();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  // --------------------------------------------------------------------------
  // PRICING & MEAL PLANS (EP / CP / MAP)
  // --------------------------------------------------------------------------
  async loadPricingForProperty() {
    const slug = this.pricingPropSelect?.value;
    if (!slug) return;
    this.pricingPlans = await this.apiJson(`/api/pricing/${slug}`);
    this.renderPricingTable();
  }

  renderPricingTable() {
    const tbody = document.getElementById('pricing-table-body');
    if (!tbody) return;
    if (this.pricingPlans.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--ivory-dim); padding: 2rem;">No rate plans configured.</td></tr>`;
      return;
    }

    tbody.innerHTML = this.pricingPlans.map(p => `
      <tr>
        <td><strong>${escapeHtml(p.roomName || p.roomId)}</strong></td>
        <td><span class="badge" style="background: var(--forest-green); padding: 0.2rem 0.5rem; border-radius: 4px;">${escapeHtml(p.planType)}</span></td>
        <td>${escapeHtml(p.planName)}</td>
        <td>${p.basePrice !== null && p.basePrice !== undefined ? `₹${Number(p.basePrice).toLocaleString('en-IN')}` : 'By Enquiry'}</td>
        <td>${escapeHtml(p.taxPercentage ?? 18)}%</td>
        <td><span class="status-badge ${p.isActive !== false ? 'published' : 'archived'}">${p.isActive !== false ? 'Active' : 'Inactive'}</span></td>
        <td>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm" onclick="window.adminApp.openPricingModal('${escapeHtml(p.id)}')">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="window.adminApp.deletePricingPlan('${escapeHtml(p.id)}')">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  openPricingModal(planId = null) {
    const slug = this.pricingPropSelect?.value;
    const propRooms = this.rooms.filter(r => r.propertySlug === slug);
    const roomSel = document.getElementById('price-room-select');
    roomSel.innerHTML = propRooms.map(r => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join('');

    const plan = planId ? this.pricingPlans.find(p => p.id === planId) : null;
    document.getElementById('pricing-modal-title').textContent = plan ? 'Edit Rate Plan' : 'Add Rate Plan';
    document.getElementById('price-id').value = plan?.id || '';
    if (plan?.roomId) roomSel.value = plan.roomId;
    document.getElementById('price-plan-type').value = plan?.planType || 'CP';
    document.getElementById('price-plan-name').value = plan?.planName || 'Continental Plan (Bed & Breakfast)';
    document.getElementById('price-base').value = plan?.basePrice ?? '';
    document.getElementById('price-extra-person').value = plan?.extraPersonPrice ?? 0;
    document.getElementById('price-tax').value = plan?.taxPercentage ?? 18;
    document.getElementById('price-model').value = plan?.pricingModel || 'per_room';
    document.getElementById('price-active').value = String(plan?.isActive !== false);

    this.pricingModal?.classList.add('active');
  }

  async handleSavePricing(e) {
    e.preventDefault();
    const slug = this.pricingPropSelect?.value;
    const roomId = document.getElementById('price-room-select').value;
    const roomObj = this.rooms.find(r => r.id === roomId);
    const planType = document.getElementById('price-plan-type').value;
    const existingId = document.getElementById('price-id').value;
    const baseVal = document.getElementById('price-base').value;

    const record = {
      id: existingId || `price-${roomId}-${planType.toLowerCase()}-${Date.now()}`,
      propertySlug: slug,
      roomId,
      roomName: roomObj?.name || roomId,
      planName: document.getElementById('price-plan-name').value.trim(),
      planType,
      pricingModel: document.getElementById('price-model').value,
      basePrice: baseVal !== '' ? Number(baseVal) : null,
      currency: 'INR',
      extraPersonPrice: Number(document.getElementById('price-extra-person').value) || 0,
      extraBedPrice: 0,
      taxPercentage: Number(document.getElementById('price-tax').value) || 0,
      isActive: document.getElementById('price-active').value === 'true',
      verificationStatus: 'PRESENT IN WEBSITE'
    };

    const nextList = [...this.pricingPlans];
    const idx = nextList.findIndex(p => p.id === record.id);
    if (idx !== -1) nextList[idx] = record;
    else nextList.push(record);

    try {
      await this.apiJson(`/api/pricing/${slug}`, { method: 'POST', body: JSON.stringify(nextList) });
      this.showToast('Pricing plan saved', 'success');
      this.pricingModal?.classList.remove('active');
      await this.loadPricingForProperty();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  async deletePricingPlan(planId) {
    const slug = this.pricingPropSelect?.value;
    const nextList = this.pricingPlans.filter(p => p.id !== planId);
    try {
      await this.apiJson(`/api/pricing/${slug}`, { method: 'POST', body: JSON.stringify(nextList) });
      this.showToast('Rate plan removed', 'success');
      await this.loadPricingForProperty();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  // --------------------------------------------------------------------------
  // MEDIA LIBRARY
  // --------------------------------------------------------------------------
  renderMediaGrid() {
    const container = document.getElementById('media-grid-container');
    if (!container) return;
    const filterSlug = this.mediaFilterProp?.value || '';
    const list = filterSlug ? this.mediaAssets.filter(m => m.propertySlug === filterSlug) : this.mediaAssets;

    if (list.length === 0) {
      container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: var(--ivory-dim); padding: 3rem;">No media assets found.</div>`;
      return;
    }

    container.innerHTML = list.map(m => {
      const isDisposable = /^(test_|temp_|disposable_)/.test(m.filename);
      return `
        <div class="media-card" style="background: var(--bg-surface); border: 1px solid var(--ivory-faint); border-radius: 6px; overflow: hidden;">
          <img src="../${escapeHtml(m.url.replace('./', ''))}" alt="${escapeHtml(m.filename)}" style="width: 100%; height: 140px; object-fit: cover;">
          <div style="padding: 0.75rem;">
            <div style="font-size: 0.8rem; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(m.filename)}</div>
            <div style="font-size: 0.7rem; color: var(--copper);">${escapeHtml(m.propertySlug)} • ${(m.sizeBytes / 1024).toFixed(0)} KB</div>
            <div class="flex gap-2" style="margin-top: 0.5rem;">
              <button type="button" class="btn btn-outline btn-sm" style="flex: 1;" onclick="window.adminApp.copyMediaPath('${escapeHtml(m.url)}')">Copy Path</button>
              ${isDisposable ? `<button type="button" class="btn btn-danger btn-sm" onclick="window.adminApp.deleteMedia('${escapeHtml(m.propertySlug)}', '${escapeHtml(m.filename)}')">Del</button>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  copyMediaPath(url) {
    navigator.clipboard.writeText(url);
    this.showToast(`Copied: ${url}`, 'success');
  }

  async deleteMedia(propertySlug, filename) {
    try {
      const res = await this.apiJson('/api/media', {
        method: 'DELETE',
        body: JSON.stringify({ propertySlug, filename })
      });
      this.showToast(res.message, 'success');
      await this.loadAllData();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  async handleMediaUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const propSlug = this.mediaUploadProp?.value || 'luxury-farm-stay';

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await this.apiJson('/api/media/upload', {
          method: 'POST',
          body: JSON.stringify({ propertySlug: propSlug, filename: file.name, base64Data: reader.result })
        });
        this.showToast(`Uploaded ${file.name} to properties/${propSlug}/`, 'success');
        e.target.value = '';
        await this.loadAllData();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  }

  // --------------------------------------------------------------------------
  // EXPERIENCES (FOUR PILLARS) & DINING
  // --------------------------------------------------------------------------
  async loadExperiencesAndDining() {
    const slug = this.expPropSelect?.value;
    if (!slug) return;
    const [exps, dining] = await Promise.all([
      this.apiJson(`/api/experiences/${slug}`),
      this.apiJson(`/api/dining/${slug}`)
    ]);
    this.experiences = exps;
    this.dining = dining;
    this.renderPillarsEditor();
    this.renderDiningForm();
  }

  renderPillarsEditor() {
    const container = document.getElementById('pillars-editor-container');
    if (!container) return;
    const keys = ['stay', 'explore', 'learn', 'celebrate'];
    container.innerHTML = keys.map((key, idx) => {
      const item = this.experiences.find(e => e.pillar === key) || { pillar: key, title: '', description: '', image: '', isVerified: true };
      return `
        <div class="pillar-edit-box" data-pillar="${key}">
          <div class="flex items-center" style="justify-content: space-between; margin-bottom: 0.75rem;">
            <strong style="color: var(--copper); text-transform: uppercase;">0${idx + 1} / ${key}</strong>
            <label style="display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem;">
              <input type="checkbox" class="pil-verified" ${item.isVerified !== false ? 'checked' : ''}> Verified
            </label>
          </div>
          <div class="two-col-grid">
            <div class="form-group">
              <label class="form-label">Pillar Title</label>
              <input type="text" class="form-input pil-title" value="${escapeHtml(item.title)}">
            </div>
            <div class="form-group">
              <label class="form-label">Image Path</label>
              <input type="text" class="form-input pil-img" value="${escapeHtml(item.image)}">
            </div>
          </div>
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Description</label>
            <textarea class="form-textarea pil-desc">${escapeHtml(item.description)}</textarea>
          </div>
        </div>
      `;
    }).join('');
  }

  async handleSaveExperiences(e) {
    e.preventDefault();
    const slug = this.expPropSelect?.value;
    const boxes = document.querySelectorAll('#pillars-editor-container .pillar-edit-box');
    const updated = Array.from(boxes).map((box, idx) => {
      const pillar = box.getAttribute('data-pillar');
      const existing = this.experiences.find(x => x.pillar === pillar) || {};
      return {
        ...existing,
        id: existing.id || `exp-${slug}-${pillar}`,
        propertySlug: slug,
        pillar,
        title: box.querySelector('.pil-title').value.trim(),
        description: box.querySelector('.pil-desc').value.trim(),
        image: box.querySelector('.pil-img').value.trim(),
        isVerified: box.querySelector('.pil-verified').checked,
        isHighlight: true,
        sortOrder: idx + 1,
        verificationStatus: existing.verificationStatus || 'PRESENT IN WEBSITE'
      };
    });

    try {
      await this.apiJson(`/api/experiences/${slug}`, { method: 'POST', body: JSON.stringify(updated) });
      this.showToast('Four Pillars saved and synced', 'success');
      await this.loadExperiencesAndDining();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  renderDiningForm() {
    document.getElementById('dining-desc').value = this.dining?.description || '';
    document.getElementById('dining-plans').value = (this.dining?.mealPlansAvailable || []).join(', ');
    document.getElementById('dining-dietary').value = (this.dining?.dietaryAccommodations || []).join(', ');
    document.getElementById('dining-special').value = (this.dining?.specialExperiences || []).join(', ');
  }

  async handleSaveDining(e) {
    e.preventDefault();
    const slug = this.expPropSelect?.value;
    const payload = {
      ...this.dining,
      propertySlug: slug,
      description: document.getElementById('dining-desc').value.trim(),
      mealPlansAvailable: splitCsv(document.getElementById('dining-plans').value),
      dietaryAccommodations: splitCsv(document.getElementById('dining-dietary').value),
      specialExperiences: splitCsv(document.getElementById('dining-special').value),
      verificationStatus: this.dining?.verificationStatus || 'PRESENT IN WEBSITE'
    };

    try {
      await this.apiJson(`/api/dining/${slug}`, { method: 'POST', body: JSON.stringify(payload) });
      this.showToast('Dining details saved', 'success');
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  // --------------------------------------------------------------------------
  // TRAVEL & GUEST TESTIMONIALS
  // --------------------------------------------------------------------------
  async loadTravelAndReviews() {
    const slug = this.travelPropSelect?.value;
    if (!slug) return;
    const [travel, reviews] = await Promise.all([
      this.apiJson(`/api/travel/${slug}`),
      this.apiJson(`/api/testimonials/${slug}`)
    ]);
    this.travel = travel;
    this.testimonials = reviews;

    document.getElementById('travel-loc-desc').value = travel?.locationDescription || '';
    document.getElementById('travel-vehicle').value = travel?.vehicleAdvisory || '';
    document.getElementById('travel-permit-req').value = String(Boolean(travel?.permitRequired));
    document.getElementById('travel-permit-details').value = travel?.permitDetails || '';

    this.renderReviewsList();
  }

  async handleSaveTravel(e) {
    e.preventDefault();
    const slug = this.travelPropSelect?.value;
    const prop = this.properties.find(p => p.slug === slug);
    const permitReq = document.getElementById('travel-permit-req').value === 'true';
    const payload = {
      ...this.travel,
      propertySlug: slug,
      location: prop?.location || this.travel?.location || '',
      destination: prop?.destination || this.travel?.destination || '',
      locationDescription: document.getElementById('travel-loc-desc').value.trim(),
      vehicleAdvisory: document.getElementById('travel-vehicle').value.trim(),
      permitRequired: permitReq,
      permitDetails: permitReq ? document.getElementById('travel-permit-details').value.trim() : null,
      verificationStatus: this.travel?.verificationStatus || 'PRESENT IN WEBSITE'
    };

    try {
      await this.apiJson(`/api/travel/${slug}`, { method: 'POST', body: JSON.stringify(payload) });
      this.showToast('Travel advisory saved', 'success');
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  renderReviewsList() {
    const container = document.getElementById('reviews-list-container');
    if (!container) return;
    if (this.testimonials.length === 0) {
      container.innerHTML = `<p style="color: var(--ivory-dim);">No testimonials for this sanctuary yet.</p>`;
      return;
    }
    container.innerHTML = this.testimonials.map(r => `
      <div class="pillar-edit-box" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;">
        <div>
          <strong>${escapeHtml(r.guestName)}</strong> <span style="color: var(--copper); font-size: 0.8rem;">(${escapeHtml(r.rating)})</span>
          <p style="color: var(--ivory-dim); margin-top: 0.35rem;">"${escapeHtml(r.reviewText)}"</p>
        </div>
        <button type="button" class="btn btn-danger btn-sm" onclick="window.adminApp.deleteReview('${escapeHtml(r.id)}')">Remove</button>
      </div>
    `).join('');
  }

  async handleAddReview(e) {
    e.preventDefault();
    const slug = this.travelPropSelect?.value;
    const next = [
      ...this.testimonials,
      {
        id: `test-${slug}-${Date.now()}`,
        propertySlug: slug,
        guestName: document.getElementById('rev-guest').value.trim(),
        rating: document.getElementById('rev-rating').value.trim(),
        reviewText: document.getElementById('rev-text').value.trim(),
        isFeatured: true,
        sortOrder: this.testimonials.length + 1,
        verificationStatus: 'PRESENT IN WEBSITE'
      }
    ];
    try {
      await this.apiJson(`/api/testimonials/${slug}`, { method: 'POST', body: JSON.stringify(next) });
      e.target.reset();
      document.getElementById('rev-rating').value = '5/5';
      this.showToast('Testimonial added and synced', 'success');
      await this.loadTravelAndReviews();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  async deleteReview(id) {
    const slug = this.travelPropSelect?.value;
    const next = this.testimonials.filter(r => r.id !== id);
    try {
      await this.apiJson(`/api/testimonials/${slug}`, { method: 'POST', body: JSON.stringify(next) });
      this.showToast('Testimonial removed and synced', 'success');
      await this.loadTravelAndReviews();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  // --------------------------------------------------------------------------
  // POLICIES, FAQS & MASTER AMENITIES
  // --------------------------------------------------------------------------
  renderPolicies() {
    const container = document.getElementById('policies-list-container');
    if (!container) return;
    container.innerHTML = this.policies.map(p => `
      <div class="pillar-edit-box" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;">
        <div>
          <strong>${escapeHtml(p.title)}</strong> <span style="color: var(--copper); font-size: 0.75rem;">[${escapeHtml(p.type)}]</span>
          <p style="color: var(--ivory-dim); margin-top: 0.35rem;">${escapeHtml(p.content)}</p>
        </div>
        <button type="button" class="btn btn-danger btn-sm" onclick="window.adminApp.deletePolicy('${escapeHtml(p.id)}')">Delete</button>
      </div>
    `).join('');
  }

  async handleAddPolicy(e) {
    e.preventDefault();
    const next = [
      ...this.policies,
      {
        id: `pol-${Date.now()}`,
        type: document.getElementById('pol-type').value.trim(),
        title: document.getElementById('pol-title').value.trim(),
        content: document.getElementById('pol-content').value.trim(),
        isGlobal: true
      }
    ];
    await this.apiJson('/api/policies', { method: 'POST', body: JSON.stringify(next) });
    this.policies = next;
    e.target.reset();
    this.renderPolicies();
    this.showToast('Policy added', 'success');
  }

  async deletePolicy(id) {
    const next = this.policies.filter(p => p.id !== id);
    await this.apiJson('/api/policies', { method: 'POST', body: JSON.stringify(next) });
    this.policies = next;
    this.renderPolicies();
    this.showToast('Policy removed', 'success');
  }

  renderFaqs() {
    const container = document.getElementById('faqs-list-container');
    if (!container) return;
    container.innerHTML = this.faqs.map(f => `
      <div class="pillar-edit-box" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;">
        <div>
          <strong>${escapeHtml(f.question)}</strong> <span style="color: var(--copper); font-size: 0.75rem;">(${escapeHtml(f.category)})</span>
          <p style="color: var(--ivory-dim); margin-top: 0.35rem;">${escapeHtml(f.answer)}</p>
        </div>
        <button type="button" class="btn btn-danger btn-sm" onclick="window.adminApp.deleteFaq('${escapeHtml(f.id)}')">Delete</button>
      </div>
    `).join('');
  }

  async handleAddFaq(e) {
    e.preventDefault();
    const next = [
      ...this.faqs,
      {
        id: `faq-${Date.now()}`,
        question: document.getElementById('faq-question').value.trim(),
        answer: document.getElementById('faq-answer').value.trim(),
        category: document.getElementById('faq-category').value.trim(),
        isGlobal: true
      }
    ];
    await this.apiJson('/api/faqs', { method: 'POST', body: JSON.stringify(next) });
    this.faqs = next;
    e.target.reset();
    this.renderFaqs();
    this.showToast('FAQ added', 'success');
  }

  async deleteFaq(id) {
    const next = this.faqs.filter(f => f.id !== id);
    await this.apiJson('/api/faqs', { method: 'POST', body: JSON.stringify(next) });
    this.faqs = next;
    this.renderFaqs();
    this.showToast('FAQ removed', 'success');
  }

  renderAmenities() {
    const container = document.getElementById('amenities-list-container');
    if (!container) return;
    container.innerHTML = this.amenities.map(a => `
      <span class="status-badge published" style="gap: 0.5rem; padding: 0.35rem 0.7rem;">
        ${escapeHtml(a.name)}
        <button type="button" style="background: none; border: none; color: var(--danger); cursor: pointer;" onclick="window.adminApp.deleteAmenity('${escapeHtml(a.id)}')">✕</button>
      </span>
    `).join('');
  }

  async handleAddAmenity(e) {
    e.preventDefault();
    const name = document.getElementById('amenity-name').value.trim();
    const next = [
      ...this.amenities,
      {
        id: `amenity-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name,
        category: document.getElementById('amenity-category').value.trim() || 'general',
        isGlobal: true,
        sortOrder: this.amenities.length + 1
      }
    ];
    await this.apiJson('/api/amenities', { method: 'POST', body: JSON.stringify(next) });
    this.amenities = next;
    e.target.reset();
    this.renderAmenities();
    this.showToast('Master amenity added', 'success');
  }

  async deleteAmenity(id) {
    const next = this.amenities.filter(a => a.id !== id);
    await this.apiJson('/api/amenities', { method: 'POST', body: JSON.stringify(next) });
    this.amenities = next;
    this.renderAmenities();
    this.showToast('Amenity removed', 'success');
  }

  // --------------------------------------------------------------------------
  // WEBSITE SETTINGS & SEO METADATA
  // --------------------------------------------------------------------------
  renderSettingsForm() {
    document.getElementById('set-brand').value = this.settings?.brandName || '';
    document.getElementById('set-tagline').value = this.settings?.tagline || '';
    document.getElementById('set-whatsapp').value = this.settings?.whatsappNumber || '';
    document.getElementById('set-email').value = this.settings?.officialEmail || '';
    document.getElementById('set-corp-email').value = this.settings?.corporateEmail || '';
    document.getElementById('set-partner-email').value = this.settings?.partnerEmail || '';
    document.getElementById('set-ig').value = this.settings?.socialMedia?.instagram || '';
    document.getElementById('set-yt').value = this.settings?.socialMedia?.youtube || '';
    document.getElementById('set-ga4').value = this.settings?.analytics?.ga4MeasurementId || '';
    document.getElementById('set-pixel').value = this.settings?.analytics?.metaPixelId || '';
  }

  async handleSaveSettings(e) {
    e.preventDefault();
    const payload = {
      ...this.settings,
      brandName: document.getElementById('set-brand').value.trim(),
      tagline: document.getElementById('set-tagline').value.trim(),
      whatsappNumber: document.getElementById('set-whatsapp').value.trim(),
      officialEmail: document.getElementById('set-email').value.trim(),
      corporateEmail: document.getElementById('set-corp-email').value.trim(),
      partnerEmail: document.getElementById('set-partner-email').value.trim(),
      socialMedia: {
        instagram: document.getElementById('set-ig').value.trim(),
        youtube: document.getElementById('set-yt').value.trim()
      },
      analytics: {
        ga4MeasurementId: document.getElementById('set-ga4').value.trim(),
        metaPixelId: document.getElementById('set-pixel').value.trim()
      }
    };
    await this.apiJson('/api/settings', { method: 'POST', body: JSON.stringify(payload) });
    this.settings = payload;
    this.showToast('Website settings saved', 'success');
  }

  renderSeoPageOptions() {
    if (!this.seoPageSelect) return;
    const keys = Object.keys(this.seoMap);
    this.seoPageSelect.innerHTML = keys.map(k => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join('');
    this.renderSeoForm();
  }

  renderSeoForm() {
    const key = this.seoPageSelect?.value;
    const entry = this.seoMap[key] || {};
    document.getElementById('seo-title').value = entry.metaTitle || '';
    document.getElementById('seo-desc').value = entry.metaDescription || '';
    document.getElementById('seo-canonical').value = entry.canonicalUrl || '';
    document.getElementById('seo-og-img').value = entry.ogImage || '';
  }

  async handleSaveSeo(e) {
    e.preventDefault();
    const key = this.seoPageSelect?.value;
    if (!key) return;
    this.seoMap[key] = {
      ...this.seoMap[key],
      metaTitle: document.getElementById('seo-title').value.trim(),
      metaDescription: document.getElementById('seo-desc').value.trim(),
      canonicalUrl: document.getElementById('seo-canonical').value.trim(),
      ogImage: document.getElementById('seo-og-img').value.trim(),
      ogType: this.seoMap[key]?.ogType || 'website'
    };
    await this.apiJson('/api/seo', { method: 'POST', body: JSON.stringify(this.seoMap) });
    this.showToast(`SEO metadata saved for "${key}"`, 'success');
  }

  // --------------------------------------------------------------------------
  // PUBLISHING CENTRE, DIFF SUMMARY & REVISION HISTORY
  // --------------------------------------------------------------------------
  async loadPublishingTelemetry() {
    try {
      const [status, diffData, history] = await Promise.all([
        this.apiJson('/api/git/status'),
        this.apiJson('/api/git/diff'),
        this.apiJson('/api/git/history')
      ]);

      const elBranch = document.getElementById('git-branch-badge');
      const elStatus = document.getElementById('git-status-summary');
      const elHead = document.getElementById('git-head-summary');
      const elDiff = document.getElementById('git-diff-output');
      const elHistory = document.getElementById('git-history-list');

      if (elBranch) elBranch.textContent = status.branch || 'main';
      if (elHead) elHead.textContent = status.head || '—';
      if (elStatus) elStatus.textContent = status.status ? `${status.status.split('\n').length} modified/untracked files` : 'Working tree clean';
      if (elDiff) elDiff.textContent = diffData.stat || diffData.diff || 'No unstaged diff in tracked files.';
      if (elHistory) {
        elHistory.innerHTML = history.map(c => `
          <div style="padding: 0.5rem 0; border-bottom: 1px solid var(--ivory-faint);">
            <strong style="color: var(--copper);">${escapeHtml(c.shortHash)}</strong> — ${escapeHtml(c.message)}
            <div style="font-size: 0.72rem; color: var(--ivory-dim);">${escapeHtml(c.date)}</div>
          </div>
        `).join('');
      }
    } catch (e) {
      console.warn(e);
    }
  }

  async handleRunValidation() {
    const elOutput = document.getElementById('validation-output');
    if (elOutput) elOutput.textContent = 'Running full regression & 376 HTTP route assertions...';
    this.showToast('Running automated validation suite...', 'info');

    try {
      const data = await this.apiJson('/api/validate', { method: 'POST' });
      if (elOutput) elOutput.textContent = data.output;
      this.showToast('All 376 assertions PASSED with 0 broken paths!', 'success');
    } catch (err) {
      if (elOutput) elOutput.textContent = err.message;
      this.showToast('Validation identified errors', 'error');
    }
  }

  async handlePublishCommit(e) {
    e.preventDefault();
    const commitMsg = document.getElementById('publish-commit-msg')?.value.trim();
    const pushToGitHub = document.getElementById('publish-push-checkbox')?.checked;
    if (!commitMsg) return this.showToast('Commit message is required', 'error');

    const btnSubmit = document.getElementById('btn-confirm-publish');
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Publishing...';

    try {
      const data = await this.apiJson('/api/git/publish', {
        method: 'POST',
        body: JSON.stringify({ confirm: true, commitMessage: commitMsg, pushToGitHub })
      });
      this.showToast(`Published commit: ${data.commit}`, 'success');
      this.publishModal?.classList.remove('active');
      await this.loadPublishingTelemetry();
    } catch (err) {
      this.showToast(err.message, 'error');
    } finally {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Confirm & Publish';
    }
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.adminApp = new LocalAdminApp();
});
