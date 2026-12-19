// File sharing requires a fresh tap after the network requests finish. A resolved
// share promise does not mean that the recipient app saved anything.
const GalleryPhotos = (() => {
  function canShare(files) {
    try { return navigator.canShare({ files }); } catch (_) { return false; }
  }

  function setup(options) {
    const { images } = options;
    const byId = id => document.getElementById(id);
    const mobile = GalleryDownload.isMobile();
    const help = byId('phoneHelp');
    help.hidden = !mobile;
    if (!mobile) return;
    if (!window.isSecureContext || typeof navigator.share !== 'function' ||
        typeof File !== 'function' || !canShare([new File(['x'], 'photo.jpg', {type:'image/jpeg'})])) {
      help.open = true;
      return;
    }

    const panel = byId('phoneSave'), select = byId('phoneGroup'), status = byId('phoneStatus');
    const action = byId('phoneAction'), confirm = byId('phoneConfirm'), cancel = byId('phoneCancel');
    const smaller = byId('phoneSmaller'), fallback = byId('phoneFallback'), progress = byId('phoneProgress');
    const zipButton = byId('downloadAllBtn');
    const android = /Android/i.test(navigator.userAgent);
    const size = byId('phoneSize');
    byId('phoneSizeLabel').hidden = android || images.length <= 3;
    const hint = android
      ? 'In the share menu, choose a photos app if available. Check that the images appear there before continuing.'
      : 'In the share menu, scroll down and tap Save Images, then check the Photos app.';
    byId('phoneTitle').textContent = android ? 'Save or share photos' : 'Save to Photos';
    byId('phoneHint').textContent = hint;
    // Android Chromium caps shares at 10 files / 50 MiB. On iOS allow room
    // for 20 x 16 MiB originals, while bounding the total for larger exports.
    const byteLimit = (android ? 48 : 320) * 1024 * 1024;
    let groups;
    const range = ids => ids.length === 1 ? 'Photo ' + (ids[0] + 1)
      : 'Photos ' + (ids[0] + 1) + '–' + (ids[ids.length - 1] + 1);
    function planGroups(start) {
      const maxCount = android ? 10 : Number(size.value);
      // Keep the current photo at the start of the new group when resizing.
      const before = GalleryDownload.planParts(images.slice(0, start), byteLimit, maxCount);
      const after = GalleryDownload.planParts(images.slice(start), byteLimit, maxCount);
      groups = before.concat(after.map(ids => ids.map(id => id + start)));
      select.replaceChildren();
      groups.forEach((ids, i) => select.add(new Option(range(ids), String(i))));
      select.selectedIndex = before.length;
      byId('phoneGroupLabel').hidden = groups.length === 1;
    }
    planGroups(0);
    panel.hidden = false;
    progress.max = images.length;
    const confirmed = new Set();
    let controller, sharing = false, files = [], offset = 0, batchSize = 0, objectUrl;
    const busy = () => !!controller || sharing;
    const group = () => groups[select.selectedIndex];
    const current = () => group().slice(offset, offset + batchSize);
    function message(text, error = false) {
      status.textContent = text;
      status.classList.toggle('error', error);
    }
    function lock(value) {
      size.disabled = select.disabled = action.disabled = zipButton.disabled = smaller.disabled = confirm.disabled = value;
    }
    function release() {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
      fallback.removeAttribute('src');
      fallback.hidden = true;
    }
    function reset() {
      release();
      files = [];
      offset = 0;
      confirm.hidden = smaller.hidden = cancel.hidden = true;
      action.hidden = false;
      action.classList.remove('secondary');
      action.textContent = 'Prepare ' + range(group()).toLowerCase();
      progress.value = confirmed.size;
      progress.hidden = !confirmed.size;
      message(images.length === 1 ? 'One original photo' :
        `${images.length} originals · ${groups.length} ${groups.length === 1 ? 'group' : 'groups'}. Keep this page open while preparing each group.`);
    }
    function ready(limit) {
      release();
      batchSize = Math.min(limit, files.length);
      while (batchSize > 1 && !canShare(files.slice(0, batchSize))) batchSize--;
      action.classList.remove('secondary');
      action.hidden = confirm.hidden = true;
      smaller.hidden = batchSize <= 1;
      const last = offset + batchSize === group().length && select.selectedIndex === groups.length - 1;
      confirm.textContent = last ? 'I’ve saved these · Finish' : 'I’ve saved these · Continue';
      if (!canShare(files.slice(0, batchSize))) return showOriginal();
      message(range(current()) + ' ready. Open the share menu below.');
      action.textContent = `Open share menu · ${batchSize} ${batchSize === 1 ? 'photo' : 'photos'}`;
      action.hidden = false;
    }
    function showOriginal() {
      release();
      batchSize = 1;
      objectUrl = URL.createObjectURL(files[0]);
      fallback.src = objectUrl;
      fallback.hidden = confirm.hidden = false;
      action.hidden = smaller.hidden = true;
      message(range(current()) + ' can’t be shared here. Touch and hold the image to save it, or use the ZIP option.');
    }
    async function prepare() {
      const ids = group();
      controller = new AbortController();
      lock(true);
      cancel.hidden = false;
      action.textContent = 'Preparing…';
      message('Preparing ' + range(ids).toLowerCase() + '… Keep this page open.');
      try {
        files = await GalleryDownload.prepareFiles({ ...options, indices: ids, signal: controller.signal,
          onProgress: text => message(text) });
        if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        ready(files.length);
      } catch (error) {
        reset();
        if (error.name === 'AbortError') message('Preparation cancelled. You can restart this group.');
        else message(`${range(ids)} could not be prepared. ${error.message} Retry this group or choose another.`, true);
      } finally {
        controller = null;
        cancel.hidden = true;
        lock(false);
      }
    }
    async function share() {
      sharing = true;
      lock(true);
      confirm.hidden = true;
      try {
        // No awaits before share. Send just the images, never the link or credentials.
        await navigator.share({ files: files.slice(0, batchSize) });
        message(`Check ${range(current()).toLowerCase()} in your photos app. If they’re missing, open the menu again.`);
        confirm.hidden = false;
        action.textContent = 'Open share menu again';
        action.classList.add('secondary');
      } catch (error) {
        if (error.name === 'AbortError') message('Share menu closed. Your photos are ready to try again.');
        else if (batchSize > 1) ready(Math.floor(batchSize / 2));
        else showOriginal();
      } finally {
        sharing = false;
        lock(false);
      }
    }
    action.onclick = () => { if (!busy()) return files.length ? share() : prepare(); };
    smaller.onclick = () => ready(Math.floor(batchSize / 2));
    cancel.onclick = () => controller?.abort();
    select.onchange = reset;
    size.onchange = () => {
      planGroups(group()[offset]);
      reset();
    };
    confirm.onclick = () => {
      if (busy() || confirm.hidden) return;
      release();
      confirm.hidden = true;
      current().forEach(index => confirmed.add(index));
      progress.value = confirmed.size;
      progress.hidden = false;
      files.splice(0, batchSize);
      offset += batchSize;
      if (files.length) return ready(batchSize);
      if (select.selectedIndex + 1 < groups.length) {
        select.selectedIndex++;
        reset();
        return prepare();
      }
      reset();
      message(`You confirmed ${confirmed.size} of ${images.length} photos. Check your photos app.` +
        (groups.length > 1 ? ' Choose any group above to save it again.' : ''));
      action.textContent = 'Prepare this group again';
    };
    reset();
    return {
      busy,
      pause() { reset(); panel.hidden = true; },
      resume() { panel.hidden = false; }
    };
  }
  return { setup };
})();
