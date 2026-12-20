/**
 * Cards that <salla-products-list> draws in the home sections.
 *
 * Salla's theme review wants the sections' products to come through its own
 * products list instead of a loop in the page. The list creates one card
 * element per product and hands it the product object:
 *
 *   <qissa-pack-card>   the Product Hero card (qissa-package, qissa-dual-hero)
 *   <qissa-offer-card>  the offers card with the countdown (qissa-offers)
 *
 * The card's markup stays in Twig: the section prints it once, in a
 * <template data-card>, with its words, switches and icons already in place.
 * Here the template is copied and only the product's own parts are filled in:
 *
 *   data-if="sale"     the element goes when that is not true of the product
 *                      (a leading "!" turns it round)
 *   data-text="name"   its text
 *   data-money="now"   a price, as Salla prints it
 *   data-href          the product's link
 *   data-photo         printed once per photo
 *
 * photosOf() brings the rest of a product's photos: the products API sends the
 * main one only. Every card on the page shares one request.
 */
import { promoBadgeAttr, promoFirst } from './promo-cycle';
import { soldLabel } from './qissa-sold-count';
import { initPackCards } from './qissa-pack-card';
import { getDetails } from './qissa-quick-view';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------------------------------------------------------------- photos */
const photos = new Map();   // product id → promise of its photos
let queue = [];

function flush() {
  const part = queue;
  queue = [];
  Promise.resolve(salla.product.fetchOptions(part.map(q => q.id), { with: ['images'] }))
    .then(res => new Map(((res && res.data) || []).map(p => [String(p.id), p.images])), () => new Map())
    .then(byId => part.forEach(q => q.done(byId.get(q.id) || [])));
}

export function photosOf(productId) {
  const id = String(productId);
  if (!photos.has(id)) {
    photos.set(id, new Promise((done) => {
      if (!queue.length) setTimeout(flush, 60);
      queue.push({ id, done });
    }));
  }
  return photos.get(id);
}

// The gallery's first photo is the main one in another file: the one already on
// show stays behind it until it has loaded, so the card never blinks empty.
export function keepPhoto(old, img) {
  if (!old || !img || !old.currentSrc || img.complete && img.naturalWidth) return;
  img.style.background = `url("${old.currentSrc}") center / ${old.fit || 'cover'} no-repeat`;
  img.addEventListener('load', () => { img.style.background = ''; }, { once: true });
}
export const photoNow = img => img && { currentSrc: img.naturalWidth ? img.currentSrc : '', fit: getComputedStyle(img).objectFit };

/* ------------------------------------------------------------ the template */
function fill(root, values, url) {
  root.querySelectorAll('[data-if]').forEach((el) => {
    const key = el.dataset.if, not = key[0] === '!';
    if (!!values[not ? key.slice(1) : key] === not) el.remove();
  });
  root.querySelectorAll('[data-text]').forEach((el) => { el.textContent = values[el.dataset.text]; });
  root.querySelectorAll('[data-money]').forEach((el) => { el.innerHTML = salla.money(values[el.dataset.money]); });
  root.querySelectorAll('[data-href]').forEach((el) => { el.href = url; });
  const promo = root.querySelector('[data-promo]');
  if (promo) promo.outerHTML = `<span class="${promo.className}"${promoBadgeAttr(values.promo, esc)}>${esc(promoFirst(values.promo))}</span>`;
}

class ListCard extends HTMLElement {
  connectedCallback() {
    if (this.firstChild || !this.product) return;   // a move in the page is not a new card
    this.draw();
  }

  draw() {
    const section = this.closest('section');
    const template = section && section.querySelector('template[data-card]');
    if (!template) return;
    const p = this.product;
    const card = document.importNode(template.content, true);
    const stars = parseFloat(p.rating && p.rating.stars) || 0;
    this.prepare(card, p, stars);
    fill(card, {
      name: p.name,
      sub: p.subtitle,
      brand: p.brand && p.brand.name,
      promo: p.promotion_title,
      sale: p.is_on_sale,
      now: p.is_on_sale ? p.sale_price : p.price,
      was: p.regular_price,
      stars: stars && stars.toFixed(1),
      sold: soldLabel(p.sold_quantity),
      out: p.is_out_of_stock,
    }, p.url);
    this.replaceChildren(card);
    this.wire();
  }
}

/* ------------------------------------------------------- Product Hero card */
class PackCard extends ListCard {
  connectedCallback() {
    super.connectedCallback();
    if (!this.product || this.product.images) return;
    // what the pack holds is read from the description, and the list flattens that to plain text: when
    // the card asks for it, the product's own details bring the merchant's HTML
    const wants = this.querySelector('[data-qpack-inside]');
    Promise.all([
      photosOf(this.product.id),
      wants ? getDetails(String(this.product.id)).then(d => d.description, () => '') : '',
    ]).then(([images, html]) => {
      this.product.images = images;
      this.html = html;
      if (!(images.length > 1 || html) || !this.isConnected) return;
      const old = photoNow(this.querySelector('.qpack__slide img'));
      this.draw();
      keepPhoto(old, this.querySelector('.qpack__slide img'));
    });
  }

  prepare(card, p) {
    let images = (p.images || []).filter(im => im.url && !im.video_url && im.type !== 'video');
    if (!images.length) images = [{ url: (p.image && p.image.url) || p.thumbnail || '' }];
    if (images.length < 2) card.querySelectorAll('[data-many]').forEach(el => el.remove());
    card.querySelectorAll('[data-photo]').forEach((model) => {
      images.forEach((im, i) => {
        const el = model.cloneNode(true);
        const img = el.querySelector('img');
        if (img) img.src = im.url;
        if (el.hasAttribute('data-qpack-slide')) { el.dataset.qpackSlide = i; img.alt = im.alt || p.name; }
        else { el.dataset.qpackThumb = i; el.setAttribute('aria-label', `${el.getAttribute('aria-label')} ${i + 1}`); }
        model.before(el);
      });
      model.remove();
    });
    const off = card.querySelector('.qpack__price-off');
    if (off) { off.dataset.was = p.regular_price || ''; off.dataset.now = p.sale_price || ''; }
    const inside = card.querySelector('.qpack__inside');
    if (inside) {
      inside.setAttribute('aria-label', /بكج|باقة|مجموعة/.test(p.name) ? inside.dataset.pack : inside.dataset.box);
      if (inside.hasAttribute('data-qpack-inside')) inside.setAttribute('data-qpack-inside', String(this.html || '').slice(0, 5000));
    }
    const buy = card.querySelector('[data-qpack-buy]');
    if (buy) { buy.dataset.id = p.id; buy.dataset.url = p.url; }
  }

  wire() {
    const stats = this.querySelector('.qpack__stats');
    if (stats && !stats.children.length) stats.remove();   // no sold figure and no rating: no row
    initPackCards(this);
  }
}

/* ------------------------------------------------------------- offers card */
class OfferCard extends ListCard {
  prepare(card, p, stars) {
    card.querySelectorAll('.qoffer__star-ic').forEach((el, i) => {
      const on = i + 1 <= stars;
      el.classList.add(on ? 'is-on' : 'is-off');
      el.textContent = on ? '★' : '☆';
    });
    const rate = card.querySelector('.qoffer__star-num');
    if (rate) rate.textContent = `(${stars})`;
    // the countdown keeps its own end per card, by its place in the section
    card.querySelector('.qoffer__time').dataset.key += Array.prototype.indexOf.call(this.parentNode.children, this) + 1;
    const img = card.querySelector('.qoffer__img img');
    img.src = (p.image && p.image.url) || p.thumbnail || '';
    img.alt = p.name;
    if (!p.is_on_sale) card.querySelectorAll('[data-promo]').forEach(el => el.remove());
    const like = card.querySelector('.qoffer__like');
    like.dataset.id = p.id;
    like.setAttribute('onclick', `salla.wishlist.toggle('${p.id}')`);
    like.toggleAttribute('wishlisted', !salla.config.isGuest() && salla.storage.get('salla::wishlist', []).includes(Number(p.id)));
    const add = card.querySelector('.qoffer__add:not(.qoffer__add--oos)');
    add.setAttribute('onclick', `salla.cart.addItem({ id: '${p.id}', quantity: 1 })`);
  }

  // the section's own script (qissa-offers.twig) counts the cards for its arrows
  wire() { this.dispatchEvent(new CustomEvent('qoffer:drawn', { bubbles: true })); }
}

customElements.define('qissa-pack-card', PackCard);
customElements.define('qissa-offer-card', OfferCard);
