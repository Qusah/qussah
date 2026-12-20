/**
 * Product Hero card (components/partials/qpack-card.twig) — qissa-package and
 * qissa-dual-hero. Wires every [data-qpack] card on the page once:
 *
 *   · the swipeable main image, synced with its thumbnails and its arrows;
 *   · what the pack holds — the quick view's own description parser, so the
 *     card and the ticket list the same contents (hidden when there is
 *     nothing), each line as a bold count and a name;
 *   · «اشترِ الآن» — add one, then straight to checkout, the quick view's buy
 *     flow (salla.cart.submit sends a guest to Salla's login first). If the add
 *     fails (options, stock…) the product's page takes over; if only the
 *     checkout step fails, the item is in the cart, so go there.
 *
 * product-card.js runs it on every page. Nothing here touches salla.* before a
 * click (Rocket Loader may run the SDK after this file).
 */
import { insideLines } from './qissa-quick-view';

const INSIDE_MAX = 6;   // three rows of two

// A price printed as text («299 ر.س», «١٬٢٩٩٫٥٠») as a number: Twig on Salla can't do sums on prices, so the
// cards print them and the discounts are worked out here (product-card.js too). Arabic digits and separators
// read as numbers.
export const priceNum = (s) => {
  const m = String(s || '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/٫/g, '.').match(/\d[\d,٬]*(?:\.\d+)?/);
  return m ? parseFloat(m[0].replace(/[,٬]/g, '')) : 0;
};

// «خصم 14%» after the struck price (show_discount): rounded down so it never claims more than the real
// discount, none under 1%. The card's digits face (WesternDigits) draws no «%» — iPhones showed «خصم 14» —
// so the sign gets a span of its own in the Arabic face, as the product cards' .qprod__pct.
function fillDiscount(card) {
  const off = card.querySelector('.qpack__price-off[data-was][hidden]');
  if (!off) return;
  const was = priceNum(off.dataset.was), now = priceNum(off.dataset.now);
  const n = was > now && now > 0 ? Math.floor((was - now) / was * 100) : 0;
  if (n < 1) return;
  const parts = (off.dataset.textOff || '').replace(':pct', n).split('%');
  off.textContent = parts[0];
  parts.slice(1).forEach((rest) => {
    const pct = off.appendChild(document.createElement('span'));
    pct.className = 'qpack__pct';
    pct.textContent = '%';
    off.appendChild(document.createTextNode(rest));
  });
  off.hidden = false;
}

// A description line as [count, name]. «1 كرتون مناديل 600 مفرد / 32 عبوة» carries
// its count after the slash; a spec line «عدد الشدات: 10 شدات» its value after the
// colon, which takes the bold line and leaves its label under it; «32 عبوة مناديل
// قصة 600» opens with it (the number and its unit). Any other line is all name.
function countAndName(text) {
  const cut = text.lastIndexOf('/');
  if (cut > 0) {
    const count = text.slice(cut + 1).trim(), name = text.slice(0, cut).trim();
    if (name && count.length <= 24 && /^[\d٠-٩]/.test(count)) return [count, name];
  }
  const colon = text.search(/[:：]/);
  if (colon > 0) {
    const label = text.slice(0, colon).trim(), value = text.slice(colon + 1).trim();
    if (value && label.length <= 32) return [value, label];
  }
  const m = text.match(/^([\d٠-٩][\d٠-٩.,٫٬]*\s*[^\s\d٠-٩]+)\s+(.+)$/);
  return m ? [m[1], m[2]] : ['', text];
}

function fillInside(card) {
  const list = card.querySelector('[data-qpack-inside]');
  if (!list) return;
  const items = insideLines(list.getAttribute('data-qpack-inside') || '');
  items.slice(0, INSIDE_MAX).forEach(text => {
    const li = document.createElement('li');
    li.className = 'qpack__inside-item';
    li.title = text;   // a long line is cut short; the full line on hover
    const [count, name] = countAndName(text);
    if (count) li.appendChild(document.createElement('b')).textContent = count;
    li.appendChild(document.createElement('span')).textContent = name;
    list.appendChild(li);
  });
  if (items.length) {
    list.hidden = false;
    const title = card.querySelector('[data-qpack-inside-title]');   // v2's «تتضمن الآتي:»
    if (title) title.hidden = false;
  }
}

function gallery(card) {
  const main = card.querySelector('[data-qpack-main]');
  if (!main) return;
  const thumbs = card.querySelector('[data-qpack-thumbs]');
  const slides = [...main.querySelectorAll('.qpack__slide')];
  const thumbBtns = thumbs ? [...thumbs.querySelectorAll('.qpack__thumb')] : [];
  let idx = 0, lock = false, lockT, settleT, raf;

  // centre an element within its OWN scroll container (RTL-safe, no page jump)
  const centerIn = (container, el) => {
    if (!container || !el) return;
    const cr = container.getBoundingClientRect(), er = el.getBoundingClientRect();
    const delta = (er.left + er.width / 2) - (cr.left + cr.width / 2);
    if (Math.abs(delta) < 2) return;
    container.scrollBy({ left: delta, behavior: 'smooth' });
  };
  const thumbsScroll = () => thumbs && thumbs.scrollWidth > thumbs.clientWidth;
  const setActive = i => thumbBtns.forEach((b, k) => {
    if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  // index of the image currently centred in the main viewport (RTL-safe)
  const current = () => {
    const r = main.getBoundingClientRect(), mid = r.left + r.width / 2;
    let best = 0, bd = Infinity;
    slides.forEach((s, k) => {
      const sr = s.getBoundingClientRect(), d = Math.abs(sr.left + sr.width / 2 - mid);
      if (d < bd) { bd = d; best = k; }
    });
    return best;
  };
  const go = i => {
    idx = Math.max(0, Math.min(slides.length - 1, i));
    lock = true;   // ignore the scroll events our own animation fires
    centerIn(main, slides[idx]);
    if (thumbsScroll()) centerIn(thumbs, thumbBtns[idx]);
    setActive(idx);
    clearTimeout(lockT);
    lockT = setTimeout(() => { lock = false; }, 450);
  };

  setActive(0);
  thumbBtns.forEach((btn, i) => btn.addEventListener('click', () => go(i)));
  // the arrows go round: past the last photo comes the first
  card.querySelectorAll('[data-qpack-nav]').forEach(btn => btn.addEventListener('click', () => {
    go((idx + Number(btn.getAttribute('data-qpack-nav')) + slides.length) % slides.length);
  }));

  main.addEventListener('scroll', () => {
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const i = current();
      setActive(i);
      if (lock) return;
      idx = i;
      clearTimeout(settleT);
      settleT = setTimeout(() => { if (thumbsScroll()) centerIn(thumbs, thumbBtns[idx]); }, 140);
    });
  }, { passive: true });

  // desktop mouse drag on the main image; a drag never counts as a click
  let down = false, sx = 0, sl = 0, moved = false;
  main.addEventListener('mousedown', e => { down = true; moved = false; sx = e.pageX; sl = main.scrollLeft; main.classList.add('is-grabbing'); });
  main.addEventListener('mousemove', e => {
    if (!down) return;
    const dx = e.pageX - sx;
    if (Math.abs(dx) > 3) moved = true;
    main.scrollLeft = sl - dx;
  });
  const endDrag = () => { down = false; main.classList.remove('is-grabbing'); };
  main.addEventListener('mouseup', endDrag);
  main.addEventListener('mouseleave', endDrag);
  main.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
}

function buyNow(card) {
  const buy = card.querySelector('[data-qpack-buy]');
  if (!buy) return;
  buy.addEventListener('click', () => {
    if (!(window.salla && salla.cart) || buy.getAttribute('aria-busy')) return;
    buy.setAttribute('aria-busy', 'true');
    const go = href => { if (href) window.location.href = href; };
    Promise.resolve(salla.cart.addItem({ id: buy.getAttribute('data-id'), quantity: 1 }))
      .then(
        () => Promise.resolve(salla.cart.submit()).catch(() => go(buy.getAttribute('data-cart'))),
        () => go(buy.getAttribute('data-url'))
      )
      .then(() => setTimeout(() => buy.removeAttribute('aria-busy'), 1200));
  });
}

export function initPackCards(root = document) {
  root.querySelectorAll('[data-qpack]:not([data-qpack-init])').forEach(card => {
    card.setAttribute('data-qpack-init', '');
    fillInside(card);
    fillDiscount(card);
    gallery(card);
    buyNow(card);
  });
}
