import BasePage from '../base-page';
import { enhanceCarousels } from './card-carousel';
import { bootQuickView, enhanceJsCard } from './qissa-quick-view';
import { initPackCards, priceNum } from './qissa-pack-card';
import { keepPhoto, photoNow, photosOf } from './qissa-list-cards';   // also defines the Product Hero and offers cards
import { bindGallery } from './image-viewer';
import { soldLabel } from './qissa-sold-count';
import { qword } from './qissa-words';
import { bootPromoCycle, promoFirst, promoBadgeAttr } from './promo-cycle';

// Card add → «✓ أُضيف» → stepper, and the quick-view ticket (every page loads
// this file). Waits for theme::ready itself — nothing touches salla.* here.
bootQuickView();

// A promotion title with commas turns its parts on every badge, two seconds each
// (partials/promo-cycle.js). Every page loads this file, so the product page and
// the home sections are covered too. DOM only — no wait.
bootPromoCycle();

// The product page gallery opens the zooming viewer. Bound here, where the
// viewer is already bundled for the quick view, so product.js does not carry a
// second copy of it (the theme's 1 MB limit). Document listeners only — no wait.
bindGallery('.image-slider');

// Product Hero cards (qissa-package / qissa-dual-hero): gallery, pack contents,
// «اشترِ الآن». They only need the DOM, so they don't wait for the SDK — nor do the cards' discounts below.
// The server-rendered cards' «خصم N%» (partials/qprod-card.twig): Twig on Salla can't do sums on prices, so the
// card prints both as text and N is worked out here (priceNum, from qissa-pack-card.js).
const fillCardDeals = () => document.querySelectorAll('.qprod__off[data-was][hidden]').forEach((off) => {
  const was = priceNum(off.dataset.was), now = priceNum(off.dataset.now);
  const n = was > now && now > 0 ? Math.round((was - now) / was * 100) : 0;
  if (n < 1) return;
  off.insertBefore(document.createTextNode(n), off.querySelector('.qprod__pct'));
  off.hidden = false;
});
const onDom = () => { initPackCards(); fillCardDeals(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onDom);
else onDom();

/* Plain text out of a product's HTML description — shared by the JS card here
   and the server-rendered cards (app.js hydrates [data-qdesc] with the same). */
const QissaCardText = {
  fromHtml(html, max = 220) {
    let text = '';
    try {
      const body = new DOMParser().parseFromString(String(html), 'text/html').body;
      // keep a gap between table cells and blocks («المقاس 36», not «المقاس36»)
      body.querySelectorAll('br').forEach(br => br.replaceWith(' '));
      body.querySelectorAll('td,th,tr,p,li,div,h1,h2,h3,h4,h5,h6').forEach(el => el.append(' '));
      text = body.textContent || '';
    }
    catch (e) { text = String(html).replace(/<[^>]*>/g, ' '); }
    text = text.replace(/\s+/g, ' ').trim();
    return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text;
  }
};
window.QissaCardText = QissaCardText;

class ProductCard extends HTMLElement {
  constructor(){
    super()
  }
  
  connectedCallback(){
    // Parse product data
    this.product = this.product || JSON.parse(this.getAttribute('product')); 

    if (window.app?.status === 'ready') {
      this.onReady();
    } else {
      document.addEventListener('theme::ready', () => this.onReady() )
    }
  }

  onReady(){
      this.fitImageHeight = salla.config.get('store.settings.product.fit_type');
      this.placeholder = salla.url.asset(salla.config.get('theme.settings.placeholder'));
      this.getProps()

	  this.source = salla.config.get("page.slug");
      // If the card is in the landing page, hide the add button and show the quantity
	  if (this.source == "landing-page") {
	  	this.hideAddBtn = true;
	  	this.showQuantity = window.showQuantity;
	  }

      salla.lang.onLoaded(() => {
        // Language
        this.remained = salla.lang.get('pages.products.remained');
        this.donationAmount = salla.lang.get('pages.products.donation_amount');
        this.startingPrice = salla.lang.get('pages.products.starting_price');
        this.addToCart = salla.lang.get('pages.cart.add_to_cart');
        this.outOfStock = salla.lang.get('pages.products.out_of_stock');

        // re-render to update translations
        this.render();
      })
      
      this.render()

      // The home sections (data-photos): the products list brings the main photo only, so the rest come
      // for the whole page in one request, and the photo turns into the swipe carousel. Only the photo:
      // drawing the card again would empty Salla's button for a moment and the card would jump.
      if (!this.product.images && this.closest('[data-photos]')) {
        photosOf(this.product.id).then((images) => {
          this.product.images = images;
          this.cardPhotos = this.getCardImages();
          const photo = this.querySelector('.qprod__img > a, .s-product-card-image > a');
          if (!photo || this.cardPhotos.length < 2) return;
          const old = photoNow(photo.querySelector('img'));
          photo.outerHTML = this.getCardMedia() + this.getCarouselDots();
          keepPhoto(old, this.querySelector('.qpc-slide img'));
          this.initCarousels();
        });
      }
  }

  initCircleBar() {
    let qty = this.product.quantity,
      total = this.product.quantity > 100 ? this.product.quantity * 2 : 100,
      roundPercent = (qty / total) * 100,
      bar = this.querySelector('.s-product-card-content-pie-svg-bar'),
      strokeDashOffsetValue = 100 - roundPercent;
    bar.style.strokeDashoffset = strokeDashOffsetValue;
  }

  formatDate(date) {
    let d = new Date(date);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  } 

  getProductBadge() {
    if (this.product?.preorder?.label) {
      return `<div class="s-product-card-promotion-title">${this.product.preorder.label}</div>`
    }

    if (this.product.promotion_title) {
      const promo = this.product.promotion_title;
      return `<div class="s-product-card-promotion-title"${promoBadgeAttr(promo, s => this.escapeHTML(s))}>${this.escapeHTML(promoFirst(promo))}</div>`
    }
    if (this.showQuantity && this.product?.quantity) {
      return `<div
        class="s-product-card-quantity">${this.remained} ${salla.helpers.number(this.product?.quantity)}</div>`
    }
    if (this.showQuantity && this.product?.is_out_of_stock) {
      return `<div class="s-product-card-out-badge">${this.outOfStock}</div>`
    }
    return '';
  }

  getPriceFormat(price) {
    if (!price || price == 0) {
      return salla.config.get('store.settings.product.show_price_as_dash')?'-':'';
    }

    return salla.money(price);
  }

  getProductPrice() {
    let price = '';
    if (this.product.is_on_sale) {
      price = `<div class="s-product-card-sale-price">
                <h4>${this.getPriceFormat(this.product.sale_price)}</h4>
                <span>${this.getPriceFormat(this.product?.regular_price)}</span>
              </div>`;
    }
    else if (this.product.starting_price) {
      price = `<div class="s-product-card-starting-price">
                  <p>${this.startingPrice}</p>
                  <h4> ${this.getPriceFormat(this.product?.starting_price)} </h4>
              </div>`
    }
    else{
      price = `<h4 class="s-product-card-price">${this.getPriceFormat(this.product?.price)}</h4>`
    }

    return price;
  }

  getAddButtonLabel() {
    if(this.product.has_preorder_campaign) {
        return salla.lang.get('pages.products.pre_order_now');
    }

    if (this.product.status === 'sale' && this.product.type === 'booking') {
      return salla.lang.get('pages.cart.book_now');
    }

    if (this.product.status === 'sale') {
      // the same words as the page-rendered card (partials/qprod-card.twig)
      return qword('add_to_cart') || salla.lang.get('pages.cart.add_to_cart');
    }

    if (this.product.type !== 'donating') {
      return salla.lang.get('pages.products.out_of_stock');
    }

    // donating
    return salla.lang.get('pages.products.donation_exceed');
  }

  getProps(){

    /**
     *  Horizontal card.
     */
    this.horizontal = this.hasAttribute('horizontal');
  
    /**
     *  Support shadow on hover.
     */
    this.shadowOnHover = this.hasAttribute('shadowOnHover');
  
    /**
     *  Hide add to cart button.
     */
    this.hideAddBtn = this.hasAttribute('hideAddBtn');
  
    /**
     *  Full image card.
     */
    this.fullImage = this.hasAttribute('fullImage');
  
    /**
     *  Minimal card.
     */
    // data-cards: a products list makes its own cards, so it names their look (featured-products-style3)
    this.minimal = this.hasAttribute('minimal') || !!this.closest('[data-cards="minimal"]');
  
    /**
     *  Special card.
     */
    this.isSpecial = this.hasAttribute('isSpecial');
  
    /**
     *  Show quantity.
     */
    this.showQuantity = this.hasAttribute('showQuantity');

    /**
     *  Plain (default) vertical card — the reusable Figma card. Excludes the
     *  special / minimal / full-image / horizontal variants.
     */
    this.isPlainVertical = !this.horizontal && !this.fullImage && !this.minimal && !this.isSpecial;
  }

  /**
   * Two-line plain-text excerpt of the product description (theme setting
   * card_show_description). The description arrives as HTML, so it is parsed
   * and only its text kept; the CSS clamps it to two lines.
   */
  descriptionText() {
    if (!window.card_show_description || !this.product?.description) return '';
    if (this._descText === undefined) this._descText = QissaCardText.fromHtml(this.product.description, 220);
    return this._descText;
  }

  escapeHTML(str = '') {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  }

  // ---- Image carousel -----------------------------------------------------
  // Collect the product photos shown in the card slider. Skips videos / 3D
  // models (a card can't play them) and always falls back to the primary image
  // so single-image products render exactly as before. Capped for page speed.
  getCardImages() {
    const MAX = 6;
    const primaryUrl = this.product?.image?.url;
    const list = Array.isArray(this.product?.images) ? this.product.images : [];

    let photos = list.filter(im =>
      im && im.url && !im.video_url && !im.three_d_image_url && im.type !== 'video');

    // Keep the primary image first so the LCP slide matches the old markup.
    if (primaryUrl && photos.length) {
      photos.sort((a, b) => (b.url === primaryUrl) - (a.url === primaryUrl));
    }

    if (!photos.length) {
      const primary = primaryUrl
        ? this.product.image
        : (this.product?.thumbnail ? { url: this.product.thumbnail, alt: this.product?.name } : null);
      photos = primary ? [primary] : [{ url: this.placeholder || '', alt: this.product?.name }];
    }

    // De-dupe by url, preserve order, cap the count.
    const seen = new Set();
    return photos.filter(p => !seen.has(p.url) && seen.add(p.url)).slice(0, MAX);
  }

  // deferred: the slide is off-axis in the carousel track, so it gets a
  // transparent 1x1 src and the real URL in data-src. card-carousel.js
  // hydrates it when the card nears the viewport. Without this, Chrome's
  // native lazy-load pulled every gallery photo of every card on a slow
  // connection while the hero (LCP) image was still downloading.
  buildCardImg(img, deferred = false) {
    const url = img?.url || this.placeholder || '';
    const fit = salla.url.is_placeholder(url)
      ? 'contain'
      : (this.fitImageHeight ? this.fitImageHeight : 'cover');
    const alt = this.escapeHTML(img?.alt || this.product?.name || '');
    if (deferred) {
      return `<img class="s-product-card-image-${fit}" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-src="${url}" alt="${alt}" loading="lazy" />`;
    }
    return `<img class="s-product-card-image-${fit}" src="${url}" alt="${alt}" loading="lazy" />`;
  }

  // Media inside .s-product-card-image: a single <a><img> as before, or a
  // native scroll-snap swipe carousel when the product has multiple photos.
  getCardMedia() {
    const photos = this.cardPhotos || (this.cardPhotos = this.getCardImages());
    const href = this.product?.url;
    const aria = this.escapeHTML(this.product?.image?.alt || this.product?.name || '');

    if (photos.length < 2) {
      return `<a href="${href}" aria-label="${aria}" class="qprod__img-link">${this.buildCardImg(photos[0] || this.product?.image)}</a>`;
    }

    const slides = photos
      .map((img, i) => `<a href="${href}" aria-label="${aria}" class="qpc-slide" draggable="false">${this.buildCardImg(img, i > 0)}</a>`)
      .join('');

    return `<div class="qpc-carousel" data-qpc>${slides}</div>`;
  }

  getCarouselDots() {
    const count = (this.cardPhotos || (this.cardPhotos = this.getCardImages())).length;
    if (count < 2) return '';
    let dots = '';
    for (let i = 0; i < count; i++) {
      dots += `<button type="button" class="qpc-dot${i === 0 ? ' is-active' : ''}" data-i="${i}" aria-label="${i + 1}" tabindex="-1"></button>`;
    }
    return `<div class="qpc-dots" aria-hidden="true">${dots}</div>`;
  }

  // Dot sync + tap-to-glide + desktop mouse drag (shared with the homepage grids).
  initCarousels() {
    enhanceCarousels(this);
  }

  // Donation progress + custom amount (donation products), shared by both templates.
  getDonationBlock() {
    return `<salla-progress-bar donation=${JSON.stringify(this.product?.donation)}></salla-progress-bar>
          <div class="s-product-card-donation-input">
            ${this.product?.donation?.can_donate && this.product?.donation?.custom_amount_enabled  ?
              `<label for="donation-amount-${this.product.id}">${this.donationAmount} <span>*</span></label>
              <input
                type="text"
                onInput="${e => {
                  salla.helpers.inputDigitsOnly(e.target);
                  this.addBtn.donatingAmount = (e.target).value;
                }}"
                id="donation-amount-${this.product.id}"
                name="donating_amount"
                class="s-form-control"
                placeholder="${this.donationAmount}" />`
              : ``}
          </div>`;
  }

  // ---- The Qussah card (plain vertical) -----------------------------------
  // Figma "Qusah Re-Vamp" 182:30936 / 290:7511. Same markup and classes as
  // components/partials/qprod-card.twig, so 04-components/qprod-card.scss draws
  // both. Hooks kept for other scripts: .qqv-slot + <salla-add-product-button>
  // (qissa-quick-view.js), .s-product-card-wishlist-btn[data-id] (wishlist.js
  // and the optimistic toggle in render()).

  qcardIcon(name) {
    return salla.url.asset(`images/qcard/${name}.svg`);
  }

  // Preorder label, else the merchant's promotion title — no «خصم» in its place (partials/qprod-card.twig).
  qcardBadge() {
    const p = this.product;
    // only the promotion title turns its comma parts (partials/promo-cycle.js); a preorder label stays put
    if (!p?.preorder?.label && p?.promotion_title) {
      const promo = p.promotion_title;
      return `<span class="qprod__badge"${promoBadgeAttr(promo, s => this.escapeHTML(s))}>${this.escapeHTML(promoFirst(promo))}</span>`;
    }
    const text = p?.preorder?.label;
    if (text) return `<span class="qprod__badge">${this.escapeHTML(text)}</span>`;
    return this.showQuantity ? this.getProductBadge() : '';
  }

  // Whole stars filled (Figma shows 4 of 5 for 4.5), the value beside them.
  qcardRating() {
    const stars = parseFloat(this.product?.rating?.stars) || 0;
    // no rating yet: the line keeps its place so every card measures the same
    if (!stars) return `<div class="qprod__rating is-empty" aria-hidden="true"><span class="qprod__stars"></span><span class="qprod__rate">(0.0)</span></div>`;
    const filled = Math.floor(stars);
    const imgs = [1, 2, 3, 4, 5]
      .map(i => `<img src="${this.qcardIcon(i <= filled ? 'star' : 'star-empty')}" alt="" width="12" height="12">`)
      .join('');
    return `<div class="qprod__rating">
        <span class="qprod__stars" role="img" aria-label="${stars} / 5">${imgs}</span>
        <span class="qprod__rate">(${stars.toFixed(1)})</span>
      </div>`;
  }

  // «مباع +300 مرة» — the rounded figure, not drawn under 10 (qissa-sold-count.js)
  qcardSold() {
    const sold = soldLabel(this.product?.sold_quantity);
    if (!sold) return '';
    return `<p class="qprod__sold">
        <img src="${this.qcardIcon('fire')}" alt="" width="20" height="20">
        <span>${qword('sold')} <bdi>${sold}</bdi> ${qword('times')}</span>
      </p>`;
  }

  // product_card_v2 (default on; switched off, master.twig puts body.qcard-v1): Figma «card variant» 706:1805 —
  // the price in the button, the struck price and «خصم N%» on a line over it. Same markup as partials/qprod-card.twig.
  get qcardV2() { return !document.body.classList.contains('qcard-v1'); }
  // card_price_in_button (default on; switched off, master.twig puts body.qcard-price-out): the price over the
  // button, large, with the struck price and «خصم N%» beside it; the button says «أضف للسلة»
  get qcardPriceIn() { return this.qcardV2 && !document.body.classList.contains('qcard-price-out'); }

  // v2, on sale: the struck regular price (right) and «خصم 20%»; a starting price: «يبدأ من» and the price
  qcardDeal() {
    const p = this.product;
    if (p?.donation?.can_donate) return '';
    if (!this.qcardPriceIn && !p.starting_price) {
      const sale = p.is_on_sale && Number(p.regular_price) > 0;
      const off = sale ? Math.round((p.regular_price - p.sale_price) / p.regular_price * 100) : 0;
      return `<div class="qprod__price qprod__deal qprod__deal--full">
          <b class="qprod__price-now">${this.getPriceFormat(sale ? p.sale_price : p.price)}</b>
          ${sale ? `<s class="qprod__price-old">${this.getPriceFormat(p.regular_price)}</s>` : ''}
          ${off >= 1 ? `<span class="qprod__off">${qword('sale') || 'خصم'} ${off}<span class="qprod__pct">%</span></span>` : ''}
        </div>`;
    }
    if (p.is_on_sale && Number(p.regular_price) > 0) {
      const off = Math.round((p.regular_price - p.sale_price) / p.regular_price * 100);
      return `<div class="qprod__price qprod__deal">
          <s class="qprod__price-old">${this.getPriceFormat(p.regular_price)}</s>
          ${off >= 1 ? `<span class="qprod__off">${qword('sale') || 'خصم'} ${off}<span class="qprod__pct">%</span></span>` : ''}
        </div>`;
    }
    if (p.starting_price) {
      return `<div class="qprod__price qprod__deal">
          <span class="qprod__price-from">${this.startingPrice}</span>
          <b class="qprod__price-now">${this.getPriceFormat(p.starting_price)}</b>
        </div>`;
    }
    return '';
  }

  // the button's words: «أضف للسلة بـ» and the price (v2, a plain priced product), else the usual label
  qcardAddLabel() {
    const p = this.product;
    const plain = p.add_to_cart_label ? p.add_to_cart_label : this.getAddButtonLabel();
    const priced = this.qcardPriceIn && !p.add_to_cart_label && !p.starting_price && !p?.donation
      && !p.has_preorder_campaign && p.type !== 'booking'
      && !p.is_out_of_stock && p.status === 'sale' && Number(p.is_on_sale ? p.sale_price : p.price) > 0;
    if (!priced) return `<span>${plain}</span>`;
    const words = qword('add_to_cart_for') || (document.documentElement.dir === 'ltr' ? 'Add to cart for' : 'أضف للسلة بـ');
    return `<span class="qprod__add-label">${words}</span>
      <b class="qprod__price-now">${this.getPriceFormat(p.is_on_sale ? p.sale_price : p.price)}</b>`;
  }

  qcardPrice() {
    const p = this.product;
    if (this.qcardV2) return this.qcardDeal();
    if (p?.donation?.can_donate) return '';
    let inner;
    if (p.is_on_sale) {
      inner = `<b class="qprod__price-now">${this.getPriceFormat(p.sale_price)}</b>
               <s class="qprod__price-old">${this.getPriceFormat(p?.regular_price)}</s>`;
    }
    else if (p.starting_price) {
      inner = `<span class="qprod__price-from">${this.startingPrice}</span>
               <b class="qprod__price-now">${this.getPriceFormat(p?.starting_price)}</b>`;
    }
    else {
      inner = `<b class="qprod__price-now">${this.getPriceFormat(p?.price)}</b>`;
    }
    return `<div class="qprod__price">${inner}</div>`;
  }

  qcardHTML() {
    const p = this.product;
    // one line under the name: the product subtitle, else the description excerpt
    const line = p?.subtitle ? String(p.subtitle) : this.descriptionText();
    return `
      <div class="qprod__img">
        ${this.getCardMedia()}
        ${this.getCarouselDots()}
        ${this.qcardBadge()}
        <button type="button"
          class="qprod__like s-product-card-wishlist-btn ${this.isInWishlist ? 's-product-card-wishlist-added' : 'not-added'}"
          data-id="${p.id}"
          onclick="salla.wishlist.toggle('${p.id}')"
          aria-label="${this.escapeHTML(qword('wishlist'))}">
          <span class="qprod__like-ic" style="--qprod-heart: url('${this.qcardIcon('heart')}'); --qprod-heart-v2: url('${this.qcardIcon('heart-v2')}'); --qprod-heart-on: url('${this.qcardIcon('heart-filled')}')" aria-hidden="true"></span>
        </button>
      </div>
      <div class="qprod__info">
        <div class="qprod__head">
          <a href="${p?.url}" class="qprod__name">${p?.name}</a>
          ${line ? `<p class="qprod__desc">${this.escapeHTML(line)}</p>` : ``}
        </div>
        ${this.qcardRating()}
        ${this.qcardSold()}
      </div>
      ${p?.donation && !this.minimal ? this.getDonationBlock() : ``}
      ${this.qcardPrice()}
      ${!this.hideAddBtn ?
        `<div class="qprod__btns">
          <div class="qqv-slot">
            <salla-add-product-button fill="solid" width="wide"
              product-id="${p.id}"
              product-status="${this.effectiveStatus}"
              product-type="${p.type}">
              ${this.qcardAddLabel()}
            </salla-add-product-button>
          </div>
        </div>`
        : ``}
    `;
  }

  render(){
    this.classList.add('s-product-card-entry'); 
    this.setAttribute('id', this.product.id);
    !this.horizontal && !this.fullImage && !this.minimal? this.classList.add('s-product-card-vertical') : '';
    this.horizontal && !this.fullImage && !this.minimal? this.classList.add('s-product-card-horizontal') : '';
    this.fitImageHeight && !this.isSpecial && !this.fullImage && !this.minimal? this.classList.add('s-product-card-fit-height') : '';
    this.isSpecial? this.classList.add('s-product-card-special') : '';
    this.fullImage? this.classList.add('s-product-card-full-image') : '';
    this.minimal? this.classList.add('s-product-card-minimal') : '';
    this.product?.donation?  this.classList.add('s-product-card-donation') : '';
    this.shadowOnHover?  this.classList.add('s-product-card-shadow') : '';
    this.product?.is_out_of_stock?  this.classList.add('s-product-card-out-of-stock') : '';
    this.isInWishlist = !salla.config.isGuest() && salla.storage.get('salla::wishlist', []).includes(Number(this.product.id));
    this.effectiveStatus = (this.product.is_out_of_stock && window.notify_when_available_in_card && !['donating', 'financial_support'].includes(this.product?.type))
      ? 'out-and-notify'
      : this.product.status;
    // The plain vertical card is the Qussah card (qcardHTML); the featured
    // special / minimal / full-image / horizontal variants keep Salla's layout.
    this.classList.toggle('qprod-js', this.isPlainVertical);
    this.classList.toggle('qprod--v2', this.isPlainVertical && this.qcardV2);
    // a list that came without rating and sold count (the offers page): app.js fetches them
    if (this.isPlainVertical && !this.product?.sold_quantity && !this.product?.rating?.stars && window.QissaCardMeta) window.QissaCardMeta();
    // Recompute the card photos for this render (translation reloads re-render).
    this.cardPhotos = this.getCardImages();
      this.innerHTML = this.isPlainVertical ? this.qcardHTML() : `
        <div class="${!this.fullImage ? 's-product-card-image' : 's-product-card-image-full'}">
          ${this.fullImage
            ? `<a href="${this.product?.url}" aria-label="${this.escapeHTML(this.product?.image?.alt || this.product.name)}">
                 <img
                    class="s-product-card-image-${salla.url.is_placeholder(this.product?.image?.url)
                      ? 'contain'
                      : this.fitImageHeight
                      ? this.fitImageHeight
                      : 'cover'}"
                    src="${this.product?.image?.url || this.product?.thumbnail || this.placeholder || ''}"
                    alt="${this.escapeHTML(this.product?.image?.alt || this.product.name)}"
                    loading="lazy"
                  />
               </a>`
            : `${this.getCardMedia()}
               ${!this.minimal ? this.getProductBadge() : ''}
               ${this.getCarouselDots()}`
          }
          ${this.fullImage ? `<a href="${this.product?.url}" aria-label=${this.product.name} class="s-product-card-overlay"></a>`:''}
          ${!this.horizontal && !this.fullImage ?
            `<button type="button"
              name="product-name-${this.product.id}"
              aria-label="Add or remove to wishlist"
              class="s-product-card-wishlist-btn animated ${this.isInWishlist ? 's-product-card-wishlist-added pulse-anime' : 'not-added un-favorited'}"
              onclick="salla.wishlist.toggle(${this.product.id})"
              data-id="${this.product.id}">
              <i class="sicon-heart"></i>
            </button>` : ``
          }
        </div>
        <div class="s-product-card-content">
          ${this.isSpecial && this.product?.quantity ?
            `<div class="s-product-card-content-pie">
              <span>
                <b>${salla.helpers.number(this.product?.quantity)}</b>
                ${this.remained}
              </span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -1 36 34" class="s-product-card-content-pie-svg">
                <circle cx="16" cy="16" r="15.9155" class="s-product-card-content-pie-svg-base" />
                <circle cx="16" cy="16" r="15.9155" class="s-product-card-content-pie-svg-bar" />
              </svg>
            </div>`
            : ``}

          <div class="s-product-card-content-main ${this.isSpecial ? 's-product-card-content-extra-padding' : ''}">
            <h3 class="s-product-card-content-title">
              <a href="${this.product?.url}">${this.product?.name}</a>
            </h3>
            ${this.descriptionText() ? `<p class="s-product-card-content-desc">${this.escapeHTML(this.descriptionText())}</p>` : ``}

            ${this.product?.subtitle && !this.minimal
              ? `<p class="s-product-card-content-subtitle opacity-80">${this.product?.subtitle}</p>`
              : ``}
          </div>
          ${this.product?.donation && !this.minimal && !this.fullImage ? this.getDonationBlock() : ''}
          <div class="s-product-card-content-sub ${this.isSpecial ? 's-product-card-content-extra-padding' : ''}">
            ${this.product?.donation?.can_donate ? '' : this.getProductPrice()}
            ${this.product?.rating?.stars ?
              `<div class="s-product-card-rating">
                <i class="sicon-star2 before:text-orange-300"></i>
                <span>${this.product.rating.stars}</span>
              </div>`
               : ``}
          </div>

          ${this.isSpecial && this.product.discount_ends
            ? `<salla-count-down date="${this.formatDate(this.product.discount_ends)}" end-of-day=${true} boxed=${true}
              labeled=${true} />`
            : ``}


          ${!this.hideAddBtn ?
            `<div class="s-product-card-content-footer gap-2">
              <salla-add-product-button fill="outline" width="wide"
                product-id="${this.product.id}"
                product-status="${this.effectiveStatus}"
                product-type="${this.product.type}">
                ${this.product.status == 'sale' ?
                    `<i class="text-base sicon-${ this.product.type == 'booking' ? 'calendar-time' : 'shopping-bag'}"></i>` : ``
                  }
                <span>${this.product.add_to_cart_label ? this.product.add_to_cart_label : this.getAddButtonLabel() }</span>
              </salla-add-product-button>

              ${this.horizontal || this.fullImage ?
                `<button type="button"
                  id="card-wishlist-btn-${this.product.id}-horizontal"
                  aria-label="Add or remove to wishlist"
                  class="s-product-card-wishlist-btn animated ${this.isInWishlist ? 's-product-card-wishlist-added pulse-anime' : 'not-added un-favorited'}"
                  onclick="salla.wishlist.toggle(${this.product.id})"
                  data-id="${this.product.id}">
                  <i class="sicon-heart"></i>
                </button>`
                : ``}
            </div>`
            : ``}
        </div>
      `

      this.querySelectorAll('[name="donating_amount"]').forEach((element)=>{
        element.addEventListener('input', (e) => {
          e.target
            .closest("custom-salla-product-card")
            .querySelector("salla-add-product-button")
            .setAttribute("donating-amount", e.target.value); 
        });
      })

      if (this.product?.quantity && this.isSpecial) {
        this.initCircleBar();
      }

      // Optimistic & Per-card wishlist toggle
      this.querySelectorAll('.s-product-card-wishlist-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const willBeAdded = !btn.classList.contains('s-product-card-wishlist-added');
          app.toggleElementClassIf(btn, 's-product-card-wishlist-added', 'not-added', () => willBeAdded);
          app.toggleElementClassIf(btn, 'pulse-anime', 'un-favorited', () => willBeAdded);
        });
      });

      // Wire the image swipe carousel + dot indicators (multi-image products).
      this.initCarousels();

      // Stepper + quick-view trigger in the add slot (plain vertical card only).
      enhanceJsCard(this);
    }
}

customElements.define('custom-salla-product-card', ProductCard);
