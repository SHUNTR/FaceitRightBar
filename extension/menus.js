(() => {
  const railSelector = [
    '[data-slot="controls"]',
    '[class*="_controls"] > aside',
    '[class*="_popup"]:is([class*="_panel"], [class*="_narrow"]):has([class*="_navigation"])'
  ].join(',');
  const wrapper = '[class*="_positioner"],[data-popper-placement],[data-radix-popper-content-wrapper],[data-floating-ui-placement]';
  const floating = wrapper + ',[role="menu"],[role="listbox"],[role="tooltip"],[data-side][data-align]';
  const tracked = new Map();
  let anchor;
  let frame;

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  const resize = new ResizeObserver(schedule);
  const changes = new MutationObserver(records => {
    for (const record of records) {
      if (anchor && record.type === 'attributes' && record.target.matches(floating)) {
        register(record.target);
      }
      for (const node of record.addedNodes) {
        if (!anchor || node.nodeType !== 1) continue;
        if (node.matches(floating)) register(node);
        node.querySelectorAll(floating).forEach(register);
      }
    }
    schedule();
  });

  function register(node) {
    const box = node.closest(wrapper) || node;
    if (tracked.has(box) || box.contains(anchor) || box.matches(railSelector)) return;
    if (!['fixed', 'absolute'].includes(getComputedStyle(box).position) || !box.getClientRects().length) return;
    tracked.set(box, { source: anchor, shift: 0 });
    resize.observe(box);
    schedule();
  }

  function update() {
    frame = 0;
    const width = document.documentElement.clientWidth;
    for (const [box, state] of tracked) {
      const rail = state.source.getBoundingClientRect();
      const rect = box.getBoundingClientRect();
      if (!box.isConnected || !rail.width || box.hidden || !rect.width) {
        resize.unobserve(box);
        tracked.delete(box);
        box.removeAttribute('data-fod-shift');
        box.style.removeProperty('--fod-x');
        continue;
      }

      // Let FACEIT handle collision detection when it already opens inward.
      // Correct stale left-edge coordinates and outward-opening submenus only.
      const left = rect.left - state.shift;
      const right = left + rect.width;
      const limit = Math.max(4, width - rect.width - 4);
      const inward = Math.max(4, rail.left - rect.width - 4);
      let target = left;
      const outward = box.dataset.side === 'right' || box.dataset.popperPlacement?.startsWith('right');
      if (right > width || left >= rail.right - 1 || right < width / 2 || left < 0 ||
          (outward && right > rail.left && rail.left > width / 2)) {
        target = inward > 4 ? inward : limit;
      }
      const shift = target - left;
      if (Math.abs(shift - state.shift) < 0.5) continue;
      state.shift = shift;
      box.toggleAttribute('data-fod-shift', !!shift);
      box.style.setProperty('--fod-x', shift + 'px');
    }
    if (!anchor && !tracked.size) changes.disconnect();
  }

  function follow(event) {
    const item = event.target;
    if (!(item instanceof Element)) return;
    let next = item.closest(railSelector);
    // A portal may take focus synchronously before MutationObserver runs.
    const popup = item.closest(floating);
    if (anchor && popup && event.type === 'focusin') register(popup);
    for (const box of tracked.keys()) {
      if (box.contains(item)) next = box;
    }
    if (next && next.getBoundingClientRect().right < document.documentElement.clientWidth / 2) next = null;
    if (anchor === next) return;
    anchor = next;
    if (anchor) {
      changes.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['style', 'data-side', 'hidden', 'data-open']
      });
    }
    schedule();
  }

  for (const type of ['pointerover', 'pointerdown', 'focusin', 'keydown']) {
    document.addEventListener(type, follow, true);
  }
  window.addEventListener('resize', schedule);
})();
