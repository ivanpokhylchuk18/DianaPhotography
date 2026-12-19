/* Shared password visibility and photo navigation for client and studio pages. */
const SiteUI = (() => {
  function passwords(root) {
    const inputs = [...(root.querySelectorAll?.('input[type="password"]') || [])];
    if (root.matches?.('input[type="password"]')) inputs.unshift(root);
    inputs.forEach(input => {
      if (input.dataset.visibilityControl) return;
      input.dataset.visibilityControl = 'true';
      const wrapper = document.createElement('div');
      wrapper.className = 'password-field';
      input.before(wrapper); wrapper.append(input);
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'password-toggle';
      button.textContent = 'Show'; button.setAttribute('aria-label', 'Show password');
      button.setAttribute('aria-pressed', 'false');
      if (input.id) button.setAttribute('aria-controls', input.id);
      button.addEventListener('click', () => {
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        button.textContent = visible ? 'Hide' : 'Show';
        button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
        button.setAttribute('aria-pressed', String(visible));
      });
      wrapper.append(button);
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    passwords(document);
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(passwords)))
      .observe(document.body, { childList: true, subtree: true });
  });

  function photoViewer(root, image, caption, loadOriginal) {
    let photos = [], index = 0, opened = false, previousFocus, overflow, touch;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Photo viewer');
    const closeButton = root.querySelector('.lightbox-close');
    closeButton.setAttribute('aria-label', 'Close photo viewer');
    image.draggable = false;
    const navigation = document.createElement('div'); navigation.className = 'photo-navigation';
    const previous = document.createElement('button'), next = document.createElement('button');
    previous.type = next.type = 'button';
    previous.className = 'photo-previous'; next.className = 'photo-next';
    previous.textContent = '‹'; next.textContent = '›';
    previous.title = 'Previous photo (Left arrow)'; next.title = 'Next photo (Right arrow)';
    previous.setAttribute('aria-label', 'Previous photo'); next.setAttribute('aria-label', 'Next photo');
    const count = document.createElement('span'); count.className = 'photo-count'; count.setAttribute('aria-live', 'polite');
    navigation.append(previous, count, next); root.append(navigation);
    let loading, originalUrl;
    const notice = document.createElement('span');
    notice.className = 'photo-notice';
    notice.setAttribute('role', 'status');
    root.append(notice);
    function clearOriginal() {
      loading?.abort();
      if (originalUrl) URL.revokeObjectURL(originalUrl);
      originalUrl = null;
      notice.textContent = '';
    }
    async function render() {
      clearOriginal();
      const photo = photos[index];
      if (photo.url) image.src = photo.url;
      else image.removeAttribute('src');
      image.alt = photos[index].caption || `Photo ${index + 1}`;
      if (caption) caption.textContent = photos[index].caption || '';
      count.textContent = `${index + 1} / ${photos.length}`;
      previous.disabled = next.disabled = photos.length < 2;
      if (loadOriginal && photo.private_preview) {
        loading = new AbortController();
        const { signal } = loading;
        notice.textContent = 'Loading original…';
        try {
          const file = await loadOriginal(index, signal);
          if (signal.aborted) return;
          originalUrl = URL.createObjectURL(file);
          image.src = originalUrl;
          notice.textContent = '';
        } catch (_) {
          if (!signal.aborted) notice.textContent = 'Original unavailable. Reopen the photo to retry.';
        }
      }
    }
    function move(step) { if (opened) { index = (index + step + photos.length) % photos.length; render(); } }
    previous.addEventListener('click', () => move(-1)); next.addEventListener('click', () => move(1));
    navigation.addEventListener('click', event => event.stopPropagation());
    root.addEventListener('click', event => { if (event.target === root) close(); });
    root.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 && !event.target.closest('button')
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
    }, { passive: true });
    root.addEventListener('touchend', event => {
      if (!touch || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - touch.x;
      const dy = event.changedTouches[0].clientY - touch.y;
      touch = null;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
    }, { passive: true });
    root.addEventListener('touchcancel', () => { touch = null; });
    function keydown(event) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1);
      }
      if (event.key === 'Tab') {
        const buttons = [...root.querySelectorAll('button:not(:disabled)')];
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    function close() {
      if (!opened) return;
      clearOriginal();
      image.removeAttribute('src');
      photos = [];
      opened = false; touch = null; root.style.display = 'none'; root.classList.remove('active');
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keydown);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    }
    return {
      open(items, start = 0) {
        if (!items.length) return;
        photos = items; index = Math.max(0, Math.min(start, photos.length - 1));
        if (!opened) { previousFocus = document.activeElement; overflow = document.body.style.overflow; }
        opened = true; root.style.display = 'flex'; root.classList.add('active');
        document.body.style.overflow = 'hidden'; render(); closeButton.focus();
        document.addEventListener('keydown', keydown);
      }, close
    };
  }
  return { photoViewer };
})();
