function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/* ═══════════════════════════════════════════════════════════════════════════
   script.js — Diana Obermeyer Photography (Full)
   ═══════════════════════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {

  const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxGN_ZBZvWYh16bD8NF0vKJvmt7cGy_Ko8aSSJgr58K1RyxZQS4mv_Fd9D4DNbxyXx8/exec";

  // --- 1. NAVBAR SCROLL ---
  const navbar = document.getElementById('navbar');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (navbar) {
    function updateNavbar() { window.scrollY > 60 ? navbar.classList.add('scrolled') : navbar.classList.remove('scrolled'); }
    window.addEventListener('scroll', updateNavbar, { passive: true });
    updateNavbar();
  }

  // --- 2. MOBILE MENU ---
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobileMenu');
  const mobileLinks = mobileMenu ? Array.from(mobileMenu.querySelectorAll('a')) : [];
  function openMenu() {
    hamburger.classList.add('open');
    hamburger.setAttribute('aria-expanded', 'true');
    mobileMenu.inert = false;
    mobileMenu.classList.add('open');
    mobileMenu.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeMenu() {
    if (mobileMenu.contains(document.activeElement)) hamburger.focus();
    mobileMenu.inert = true;
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    mobileMenu.classList.remove('open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  if (hamburger && mobileMenu) {
    mobileMenu.inert = true;
    hamburger.setAttribute('aria-controls', mobileMenu.id);
    window.addEventListener('resize', () => {
      if (mobileMenu.classList.contains('open') && !hamburger.offsetWidth) closeMenu();
    });
    hamburger.addEventListener('click', () => { mobileMenu.classList.contains('open') ? closeMenu() : openMenu(); });
    mobileLinks.forEach(link => link.addEventListener('click', closeMenu));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mobileMenu.classList.contains('open')) { closeMenu(); hamburger.focus(); } });
  }

  // --- 3. SCROLL REVEAL ---
  const revealElements = document.querySelectorAll('.reveal');
  if (prefersReducedMotion) {
    revealElements.forEach((el) => el.classList.add('visible'));
  } else if (revealElements.length > 0 && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add('visible'); revealObserver.unobserve(entry.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealElements.forEach((el) => revealObserver.observe(el));
  } else { revealElements.forEach((el) => el.classList.add('visible')); }

  // --- 4. HERO PARALLAX ---
  const heroImage = document.querySelector('.hero-img-tag');
  if (heroImage && !prefersReducedMotion) {
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(() => { heroImage.style.transform = `translateY(${window.scrollY * 0.3}px)`; ticking = false; });
        ticking = true;
      }
    }, { passive: true });
  }

  // --- 5. SMOOTH SCROLL ---
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const fragment = anchor.getAttribute('href').slice(1);
      if (!fragment) { e.preventDefault(); return; }
      let target;
      try { target = document.getElementById(decodeURIComponent(fragment)); } catch (_) { return; }
      if (target) {
        e.preventDefault();
        const navHeight = navbar ? navbar.offsetHeight : 0;
        const targetTop = target.getBoundingClientRect().top + window.scrollY - navHeight - 20;
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    });
  });

  // --- 6. PORTFOLIO HOVER TILT (applied to image items) ---
  function applyTiltEffect(elements) {
    elements.forEach((item) => {
      item.addEventListener('mousemove', (e) => {
        const rect = item.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const rotateX = (y - centerY) / centerY * -3;
        const rotateY = (x - centerX) / centerX * 3;
        item.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.01)`;
      });
      item.addEventListener('mouseleave', () => { item.style.transform = ''; });
    });
  }

  // --- 7. STATS COUNTER ---
  const statNums = document.querySelectorAll('.stat-num');
  function animateCount(el, target, suffix = '') {
    if (prefersReducedMotion) { el.textContent = `${target}${suffix}`; return; }
    const duration = 1800;
    const startTime = performance.now();
    function update(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(0 + (target - 0) * eased);
      el.textContent = current + suffix;
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }
  if (statNums.length > 0 && 'IntersectionObserver' in window) {
    const statsObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          statNums.forEach((el) => {
            const raw = el.textContent.trim();
            const suffix = raw.includes('%') ? '%' : '';
            const num = parseInt(raw.replace(/\D/g, ''), 10);
            if (!isNaN(num)) animateCount(el, num, suffix);
          });
          statsObserver.disconnect();
        }
      });
    }, { threshold: 0.5 });
    const statsStrip = document.querySelector('.stats-strip');
    if (statsStrip) statsObserver.observe(statsStrip);
  }

  // --- 8. LAZY LOAD FADE ---
  const lazyImages = document.querySelectorAll('img[loading="lazy"]');
  lazyImages.forEach((img) => {
    img.style.opacity = '0';
    img.style.transition = 'opacity 0.6s ease';
    if (img.complete) img.style.opacity = '1';
    else { img.addEventListener('load', () => { img.style.opacity = '1'; }); img.addEventListener('error', () => { img.style.opacity = '1'; }); }
  });

  // --- 9. ACTIVE NAV LINK ---
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';
  const navLinks = document.querySelectorAll('.nav-links a:not(.nav-cta)');
  navLinks.forEach((link) => { if (link.getAttribute('href') === currentPath || (currentPath === '' && link.getAttribute('href') === 'index.html')) link.classList.add('active'); });

  // --- 10. BOOKING WIZARD ---
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    const step1 = document.getElementById('wizard-step-1');
    const step2 = document.getElementById('wizard-step-2');
    const step3 = document.getElementById('wizard-step-3');
    const successScreen = document.getElementById('wizard-success');
    const progressTracking = document.querySelector('.wizard-progress');
    const badge1 = document.getElementById('step-badge-1');
    const badge2 = document.getElementById('step-badge-2');
    const badge3 = document.getElementById('step-badge-3');
    const sessionCards = document.querySelectorAll('.session-card');
    const sessionInput = document.getElementById('session_type');
    const nextBtn2 = document.getElementById('nextBtn-2');
    const prevBtn2 = document.getElementById('prevBtn-2');
    const prevBtn3 = document.getElementById('prevBtn-3');
    const heading2 = document.getElementById('step-2-heading');
    const previewContainer = document.getElementById('preview-container');
    let unavailableDates = [];
    const dateInput = document.getElementById('preferred_date');
    const availability = document.getElementById('availability');
    const today = new Date();
    const minimum = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
    dateInput.min = minimum;
    function validDate() {
      const error = !dateInput.value || dateInput.value < minimum || unavailableDates.includes(dateInput.value);
      dateInput.setCustomValidity(error ? 'Please choose an available date.' : '');
      dateInput.setAttribute('aria-invalid', String(error));
      document.getElementById('dateError').hidden = !error;
      return !error;
    }
    dateInput.addEventListener('input', validDate);

    function initializePremiumCalendar(disabledDatesArray = []) {
      unavailableDates = Array.isArray(disabledDatesArray) ? disabledDatesArray : [];
      if (typeof flatpickr === 'function') {
        dateInput.type = 'text';
        flatpickr("#preferred_date", {
          dateFormat: "Y-m-d", minDate: "today", disable: unavailableDates,
          locale: { firstDayOfWeek: 1 },
          onChange: validDate
        });
      }
      if (dateInput.value) validDate();
    }
    async function fetchStudioAvailability() {
      try {
        const response = await fetch(APPS_SCRIPT_URL + '?action=booked_dates');
        const data = await response.json();
        if (!data.success || !Array.isArray(data.bookedDates)) throw new Error('Availability unavailable');
        availability.textContent = 'Diana will confirm your date by email.';
        initializePremiumCalendar(data.bookedDates);
      } catch (err) {
        availability.textContent = 'We couldn’t check the calendar. You can still request a date and Diana will confirm availability.';
        dateInput.type = 'date';
      }
    }
    fetchStudioAvailability();

    sessionCards.forEach(card => {
      card.addEventListener('click', () => {
        sessionCards.forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        const selection = card.getAttribute('data-value');
        sessionInput.value = selection;
        heading2.textContent = `Tell me about your ${selection.toLowerCase()} session`;
        setTimeout(() => { goToStep(2); }, 350);
      });
    });
    prevBtn2.addEventListener('click', () => goToStep(1));
    prevBtn3.addEventListener('click', () => goToStep(2));
    nextBtn2.addEventListener('click', () => {
      const dateOK = validDate();
      if (!contactForm.reportValidity()) return;
      if (!dateOK) { dateInput.focus(); return; }
      generatePreview();
      goToStep(3);
    });
    function goToStep(stepNum) {
      step1.classList.remove('active'); step2.classList.remove('active'); step3.classList.remove('active');
      const badges = [badge1, badge2, badge3];
      badges.forEach(b => { if (b) { b.style.color = 'var(--stone)'; b.style.fontWeight = '400'; b.style.borderBottom = 'none'; b.style.opacity = '0.4'; } });
      if (stepNum === 1) { step1.classList.add('active'); badge1.style.color = 'var(--gold)'; badge1.style.fontWeight = '600'; badge1.style.borderBottom = '2px solid var(--gold)'; badge1.style.opacity = '1'; }
      else if (stepNum === 2) { step2.classList.add('active'); badge2.style.color = 'var(--gold)'; badge2.style.fontWeight = '600'; badge2.style.borderBottom = '2px solid var(--gold)'; badge2.style.opacity = '1'; }
      else if (stepNum === 3) { step3.classList.add('active'); badge3.style.color = 'var(--gold)'; badge3.style.fontWeight = '600'; badge3.style.borderBottom = '2px solid var(--gold)'; badge3.style.opacity = '1'; }
      const step = [step1, step2, step3][stepNum - 1];
      step.querySelector('button, input, textarea').focus({ preventScroll: true });
      step.scrollIntoView({ block: 'start', behavior: prefersReducedMotion ? 'instant' : 'smooth' });
    }
    function generatePreview() {
      const formData = new FormData(contactForm);
      previewContainer.innerHTML = `<div><strong>Session Selection:</strong> ${escapeHtml(formData.get('session_type'))}</div><div><strong>Full Name:</strong> ${escapeHtml(formData.get('name'))}</div><div><strong>Email Address:</strong> ${escapeHtml(formData.get('email'))}</div><div><strong>Phone Number:</strong> ${escapeHtml(formData.get('phone') || 'Not provided')}</div><div><strong>Requested Date:</strong> ${escapeHtml(formData.get('preferred_date'))}</div><div><strong>Location / Venue:</strong> ${escapeHtml(formData.get('location') || 'Not provided')}</div><div style="margin-top: 0.75rem; border-top: 1px solid rgba(44,44,44,0.08); padding-top: 0.75rem;"><strong>Vision Details & Notes:</strong><br>${escapeHtml(formData.get('message') || '').replace(/\n/g, '<br>')}</div>`;
    }
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (step2.classList.contains('active')) { nextBtn2.click(); return; }
      if (!step3.classList.contains('active') || !sessionInput.value) return;
      if (!validDate()) { goToStep(2); return; }
      const submitBtn = document.getElementById('submitBtn');
      if (submitBtn.disabled) return;
      submitBtn.textContent = 'Sending your request…';
      submitBtn.disabled = true;
      prevBtn3.disabled = true;
      const formData = new FormData(contactForm);
      const payload = {
        name: formData.get('name'), email: formData.get('email'), phone: formData.get('phone'),
        session_type: formData.get('session_type'), preferred_date: formData.get('preferred_date'),
        location: formData.get('location'), message: formData.get('message')
      };
      try {
        const response = await fetch(APPS_SCRIPT_URL, { method: 'POST', mode: 'cors', body: JSON.stringify(payload), headers: { 'Content-Type': 'text/plain' } });
        const result = await response.json();
        if (result.success) {
          document.getElementById('success-ref-id').textContent = result.booking_id;
          contactForm.style.display = 'none';
          progressTracking.style.display = 'none';
          successScreen.hidden = false;
          successScreen.style.display = 'block';
          successScreen.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else { throw new Error(result.error || 'Server rejection.'); }
      } catch (err) {
        alert(`Submission issue: ${err.message}. Please email dianaobermeyerphotography@gmail.com directly.`);
        submitBtn.textContent = 'Submit Booking Request';
        submitBtn.disabled = false;
        prevBtn3.disabled = false;
      }
    });
  }

  // --- 11. FOLDER-BASED PORTFOLIO LOADER ---
  const folderGrid = document.getElementById('folderDirectoryGrid');
  const imageGrid = document.getElementById('dynamicPortfolioGrid');
  const folderBackRow = document.getElementById('folderBackRow');
  const backBtn = document.getElementById('backToFoldersBtn');

  if (folderGrid && imageGrid) {
    let allImages = [];
    let currentCategory = null;
    let currentTitle = '';
    const localPortfolioImages = [
      { photo_url: "images/Weddings%20Portraits-20260822T183305Z-1-001/Weddings%20Portraits/IMG_2843.jpg", category: "weddings", alt_text: "Wedding celebration", caption: "Weddings" },
      { photo_url: "images/Weddings%20Portraits-20260822T183305Z-1-001/Weddings%20Portraits/IMG_3205.jpg", category: "weddings", alt_text: "Wedding portrait", caption: "Weddings" },
      { photo_url: "images/Engagement%20Portraits-20260822T183310Z-1-001/Engagement%20Portraits/IMG_3925.jpg", category: "engagements", alt_text: "Engagement portrait", caption: "Engagements" },
      { photo_url: "images/Engagement%20Portraits-20260822T183310Z-1-001/Engagement%20Portraits/IMG_5804.jpg", category: "engagements", alt_text: "Couple portrait", caption: "Engagements" },
      { photo_url: "images/Family%20Portraits-20260822T183309Z-1-001/Family%20Portraits/IMG_1338.jpg", category: "family-portraits", alt_text: "Family portrait", caption: "Family Portraits" },
      { photo_url: "images/Family%20Portraits-20260822T183309Z-1-001/Family%20Portraits/IMG_1912.jpg", category: "family-portraits", alt_text: "Family outdoors", caption: "Family Portraits" },
      { photo_url: "images/Maternity%20Portraits-20260822T183308Z-1-001/Maternity%20Portraits/IMG_7000.jpg", category: "maternity-portraits", alt_text: "Maternity portrait", caption: "Maternity Portraits" },
      { photo_url: "images/Maternity%20Portraits-20260822T183308Z-1-001/Maternity%20Portraits/IMG_7066.jpg", category: "maternity-portraits", alt_text: "Maternity session", caption: "Maternity Portraits" },
      { photo_url: "images/Children%27s%20Portraits-20260822T183310Z-1-001/Children_s%20Portraits/IMG_0243.jpg", category: "childrens-portraits", alt_text: "Children's portrait", caption: "Children's Portraits" },
      { photo_url: "images/Children%27s%20Portraits-20260822T183310Z-1-001/Children_s%20Portraits/IMG_0322.jpg", category: "childrens-portraits", alt_text: "Children playing outdoors", caption: "Children's Portraits" },
      { photo_url: "images/Senior%20Portraits-20260822T183307Z-1-001/Senior%20Portraits/IMG_0312.jpg", category: "senior-portraits", alt_text: "Senior portrait", caption: "Senior Portraits" },
      { photo_url: "images/Senior%20Portraits-20260822T183307Z-1-001/Senior%20Portraits/IMG_0459.jpg", category: "senior-portraits", alt_text: "Senior portrait outdoors", caption: "Senior Portraits" }
    ];

    async function loadPortfolioFolders() {
      allImages = localPortfolioImages;
      renderPortfolioFolders();
      try {
        const res = await fetch(`${APPS_SCRIPT_URL}?action=gallery`);
        const data = await res.json();
        if (data.success && Array.isArray(data.data) && data.data.length) {
          allImages = [...localPortfolioImages, ...data.data];
          renderPortfolioFolders();
          if (currentCategory) renderImageGrid(allImages.filter(img => (img.category || 'uncategorized') === currentCategory), currentTitle);
        }
      } catch(e) {
        console.error(e);
      }
    }

    function renderPortfolioFolders() {
      const categories = Object.create(null);
      allImages.forEach(img => {
        const cat = img.category || 'uncategorized';
        if (!categories[cat]) categories[cat] = [];
        categories[cat].push(img);
      });
      renderFolderCards(categories);
    }

    function renderFolderCards(categories) {
      folderGrid.innerHTML = '';
      const categoryTitles = {
        weddings: 'Weddings',
        engagements: 'Engagements',
        portraits: 'Portraits',
        'family-portraits': 'Family Portraits',
        'maternity-portraits': 'Maternity Portraits',
        'childrens-portraits': "Children's Portraits",
        'senior-portraits': 'Senior Portraits',
        uncategorized: 'Other Work'
      };
      for (const [cat, images] of Object.entries(categories)) {
        const card = document.createElement('div');
        card.className = 'portfolio-folder-card';
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
        });
        card.innerHTML = `
          <img class="portfolio-folder-cover" src="${escapeHtml(images[0].photo_url)}" alt="${escapeHtml(categoryTitles[cat] || cat)} collection cover" loading="lazy">
          <h3>${escapeHtml(categoryTitles[cat] || cat)}</h3>
          <p>${images.length} photograph${images.length !== 1 ? 's' : ''}</p>
        `;
        card.addEventListener('click', () => showCategoryImages(cat, categoryTitles[cat] || cat));
        folderGrid.appendChild(card);
      }
    }

    function showCategoryImages(category, displayName) {
      currentCategory = category;
      currentTitle = displayName;
      const filtered = allImages.filter(img => (img.category || 'uncategorized') === category);
      renderImageGrid(filtered, displayName);
      folderGrid.style.display = 'none';
      imageGrid.style.display = 'grid';
      folderBackRow.style.display = 'block';
      // Scroll to top of grid
      backBtn?.focus({ preventScroll: true });
      folderBackRow.scrollIntoView({ behavior: prefersReducedMotion ? 'instant' : 'smooth', block: 'start' });
    }

    function renderImageGrid(images, categoryName) {
      imageGrid.innerHTML = '';
      if (images.length === 0) {
        imageGrid.innerHTML = '<p>No images in this collection.</p>';
        return;
      }
      images.forEach((img, index) => {
        const item = document.createElement('a');
        item.href = '#';
        item.className = 'portfolio-item';
        item.setAttribute('data-category', img.category);
        item.innerHTML = `<img src="${escapeHtml(img.photo_url)}" alt="${escapeHtml(img.alt_text || img.caption || categoryName)}" loading="lazy"><div class="portfolio-overlay"><span class="portfolio-label">${escapeHtml(img.caption || categoryName)}</span></div>`;
        
        // Add click handler to open lightbox
        item.addEventListener('click', (e) => {
          e.preventDefault();
          openLightbox(images.map(photo => ({url: photo.photo_url, caption: photo.caption || categoryName})), index);
        });
        
        imageGrid.appendChild(item);
      });
      // Apply hover tilt effect to new items
      const newItems = document.querySelectorAll('#dynamicPortfolioGrid .portfolio-item');
      applyTiltEffect(Array.from(newItems));
    }

    function resetToFolderView() {
      folderGrid.style.display = 'grid';
      imageGrid.style.display = 'none';
      folderBackRow.style.display = 'none';
      const previous = [...folderGrid.children].find(card => card.querySelector('h3')?.textContent === currentTitle);
      currentCategory = null;
      previous?.focus();
    }

    if (backBtn) backBtn.addEventListener('click', resetToFolderView);

    loadPortfolioFolders();
  }

  // --- 12. SERVICES SLIDESHOW ---
  const servicesShowcase = document.getElementById('servicesShowcase');
  if (servicesShowcase) {
    const serviceCards = Array.from(servicesShowcase.querySelectorAll('.service-card'));
    const servicesDots = document.getElementById('servicesDots');
    const servicesPrevious = servicesShowcase.querySelector('.services-prev');
    const servicesNext = servicesShowcase.querySelector('.services-next');
    let serviceIndex = 0;
    let servicesTimer;

    function showService(index) {
      serviceIndex = (index + serviceCards.length) % serviceCards.length;
      serviceCards.forEach((card, cardIndex) => {
        const isActive = cardIndex === serviceIndex;
        card.classList.toggle('active', isActive);
        card.classList.toggle('visible', isActive);
      });
      if (servicesDots) {
        servicesDots.querySelectorAll('button').forEach((dot, dotIndex) => {
          dot.classList.toggle('active', dotIndex === serviceIndex);
          dot.setAttribute('aria-current', dotIndex === serviceIndex ? 'true' : 'false');
        });
      }
    }

    function restartServicesTimer() {
      clearInterval(servicesTimer);
      if (!prefersReducedMotion) servicesTimer = setInterval(() => showService(serviceIndex + 1), 8000);
    }

    if (servicesDots) {
      serviceCards.forEach((card, cardIndex) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.setAttribute('aria-label', `View ${card.querySelector('.service-title').textContent} service`);
        dot.addEventListener('click', () => {
          showService(cardIndex);
          restartServicesTimer();
        });
        servicesDots.appendChild(dot);
      });
    }

    servicesPrevious?.addEventListener('click', () => {
      showService(serviceIndex - 1);
      restartServicesTimer();
    });
    servicesNext?.addEventListener('click', () => {
      showService(serviceIndex + 1);
      restartServicesTimer();
    });
    servicesShowcase.addEventListener('mouseenter', () => clearInterval(servicesTimer));
    servicesShowcase.addEventListener('mouseleave', restartServicesTimer);
    showService(0);
    restartServicesTimer();
  }

  // --- 13. EXPERIENCE PORTFOLIO SLIDESHOW ---
  const experienceShowcase = document.getElementById('experiencePortfolioShowcase');
  if (experienceShowcase) {
    const experiencePhoto = document.getElementById('experiencePortfolioPhoto');
    const experiencePhotoLink = document.getElementById('experiencePortfolioPhotoLink');
    const experienceCategory = document.getElementById('experiencePortfolioCategory');
    const experienceProgress = document.getElementById('experiencePortfolioProgress');
    const experienceDots = document.getElementById('experiencePortfolioDots');
    const experiencePrevious = document.getElementById('experiencePortfolioPrev');
    const experienceNext = document.getElementById('experiencePortfolioNext');
    const experienceSlides = [
      { src: 'images/Weddings%20Portraits-20260822T183305Z-1-001/Weddings%20Portraits/IMG_2919.jpg', alt: 'Wedding celebration' },
      { src: 'images/Engagement%20Portraits-20260822T183310Z-1-001/Engagement%20Portraits/IMG_9552.jpg', alt: 'Engagement portrait' },
      { src: 'images/Family%20Portraits-20260822T183309Z-1-001/Family%20Portraits/IMG_1656.jpg', alt: 'Family portrait' },
      { src: 'images/Maternity%20Portraits-20260822T183308Z-1-001/Maternity%20Portraits/IMG_7066.jpg', alt: 'Maternity portrait' },
      { src: 'images/Senior%20Portraits-20260822T183307Z-1-001/Senior%20Portraits/IMG_0471.jpg', alt: 'Senior portrait' }
    ];
    let experienceIndex = 0;
    let experienceTimer;

    function showExperienceSlide(index, animate = true) {
      experienceIndex = (index + experienceSlides.length) % experienceSlides.length;
      const slide = experienceSlides[experienceIndex];
      if (animate) experiencePhotoLink.classList.add('is-changing');
      const update = () => {
        experiencePhoto.src = slide.src;
        experiencePhoto.alt = slide.alt;
        experienceCategory.textContent = slide.alt;
        experienceProgress.textContent = `${String(experienceIndex + 1).padStart(2, '0')} / ${String(experienceSlides.length).padStart(2, '0')}`;
        experiencePhotoLink.classList.remove('is-changing');
      };
      if (animate) setTimeout(update, 250);
      else update();
      experienceDots.querySelectorAll('button').forEach((dot, dotIndex) => dot.classList.toggle('active', dotIndex === experienceIndex));
    }

    experienceSlides.forEach((slide, slideIndex) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'portfolio-showcase-dot';
      dot.setAttribute('aria-label', `View ${slide.alt} portrait`);
      dot.addEventListener('click', () => { showExperienceSlide(slideIndex); restartExperienceTimer(); });
      experienceDots.appendChild(dot);
    });
    function restartExperienceTimer() {
      clearInterval(experienceTimer);
      if (!prefersReducedMotion) experienceTimer = setInterval(() => showExperienceSlide(experienceIndex + 1), 8000);
    }
    experiencePrevious.addEventListener('click', () => { showExperienceSlide(experienceIndex - 1); restartExperienceTimer(); });
    experienceNext.addEventListener('click', () => { showExperienceSlide(experienceIndex + 1); restartExperienceTimer(); });
    experienceShowcase.addEventListener('mouseenter', () => clearInterval(experienceTimer));
    experienceShowcase.addEventListener('mouseleave', restartExperienceTimer);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') showExperienceSlide(experienceIndex - 1);
      if (event.key === 'ArrowRight') showExperienceSlide(experienceIndex + 1);
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') restartExperienceTimer();
    });
    showExperienceSlide(0, false);
    restartExperienceTimer();
  }

  // Apply tilt to any existing portfolio items on other pages (index, etc.)
  const existingPortfolioItems = document.querySelectorAll('.portfolio-item');
  if (existingPortfolioItems.length) applyTiltEffect(Array.from(existingPortfolioItems));

});

/* ════════════════════════════════════════════════════════════════════════════
   LIGHTBOX FUNCTIONS (Global - outside DOMContentLoaded)
   ════════════════════════════════════════════════════════════════════════════ */

let portfolioViewer;
function openLightbox(photos, index) {
  portfolioViewer ||= SiteUI.photoViewer(document.getElementById('imageLightbox'), document.getElementById('lightboxImage'), document.getElementById('lightboxCaption'));
  portfolioViewer.open(photos, index);
}
function closeLightbox() { portfolioViewer?.close(); }
