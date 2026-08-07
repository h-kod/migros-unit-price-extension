(() => {
  'use strict';

  if (window.__migrosUnitPriceExtensionLoaded) {
    try { window.__migrosUnitPriceExtensionCleanup?.(); } catch (_) {}
  }
  window.__migrosUnitPriceExtensionLoaded = true;

  const BADGE_CLASS = 'mup-unit-price-badge';
  const SORT_BUTTON_ID = 'mup-unit-price-sort-button';
  const SORT_BUTTON_CLASS = 'mup-unit-price-sort-button';
  const SORT_WRAPPER_CLASS = 'mup-unit-price-sort-wrapper';
  const FLOATING_CLASS = 'mup-floating';
  const TOOLBAR_CLASS = 'mup-toolbar-inline';
  const CARD_DONE_ATTR = 'data-mup-unit-last';
  const CARD_VALUE_ATTR = 'data-mup-unit-value';

  let sortActive = false;
  let observer = null;
  let timer = null;

  function removeExtensionDom() {
    document.querySelectorAll(`.${BADGE_CLASS}, #${SORT_BUTTON_ID}, .${SORT_BUTTON_CLASS}, .${SORT_WRAPPER_CLASS}`).forEach(el => el.remove());
  }

  function removeOldButtons() {
    document.querySelectorAll(`#${SORT_BUTTON_ID}, .${SORT_BUTTON_CLASS}, .${SORT_WRAPPER_CLASS}`).forEach(el => el.remove());
  }

  window.__migrosUnitPriceExtensionCleanup = function () {
    if (observer) observer.disconnect();
    clearTimeout(timer);
    removeExtensionDom();
  };

  const style = document.createElement('style');
  style.id = 'mup-unit-price-style';
  style.textContent = `
    .${BADGE_CLASS} {
      margin-top: 6px;
      padding: 5px 7px;
      border-radius: 8px;
      background: #f0fdf4;
      color: #087a34;
      font-size: 11px;
      line-height: 1.18;
      font-weight: 700;
      border: 1px solid #86efac;
      display: inline-block;
      width: auto;
      max-width: calc(100% - 8px);
      box-sizing: border-box;
    }
    .${BADGE_CLASS} .mup-unit-title {
      display: block;
      color: #16803f;
      font-size: 9px;
      font-weight: 800;
      margin-bottom: 2px;
      text-transform: uppercase;
      letter-spacing: .25px;
    }
    .${BADGE_CLASS} .mup-unit-price {
      display: block;
      color: #047130;
      font-size: 13px;
      font-weight: 900;
      white-space: normal;
    }
    .${BADGE_CLASS} .mup-unit-detail {
      display: block;
      color: #52715d;
      font-size: 10px;
      font-weight: 600;
      margin-top: 2px;
    }
    .${SORT_WRAPPER_CLASS} {
      display: flex;
      justify-content: flex-end;
      width: 100%;
      margin: 6px 0 12px;
    }
    #${SORT_BUTTON_ID}, .${SORT_BUTTON_CLASS} {
      background: #087a34;
      color: white;
      border: 0;
      border-radius: 999px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 3px 10px rgba(0,0,0,.15);
    }
    #${SORT_BUTTON_ID}.${FLOATING_CLASS}, .${SORT_BUTTON_CLASS}.${FLOATING_CLASS} {
      position: fixed;
      right: 18px;
      top: 118px;
      z-index: 2147483647;
      box-shadow: 0 5px 18px rgba(0,0,0,.22);
    }
    #${SORT_BUTTON_ID}.${TOOLBAR_CLASS}, .${SORT_BUTTON_CLASS}.${TOOLBAR_CLASS} {
      margin-left: 10px;
      vertical-align: middle;
    }
    #${SORT_BUTTON_ID}:hover, .${SORT_BUTTON_CLASS}:hover { background: #06662b; }
    #${SORT_BUTTON_ID}.active, .${SORT_BUTTON_CLASS}.active { background: #005f29; }
  `;
  document.documentElement.appendChild(style);

  function parseTrPrice(text) {
    if (!text) return null;
    const cleaned = String(text).replace(/\s+/g, ' ').replace(/[^\d.,]/g, '').trim();
    if (!cleaned) return null;
    const value = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(value) ? value : null;
  }

  function formatTrPrice(num) {
    return num.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function getText(el) { return el ? el.innerText || el.textContent || '' : ''; }
  function normalizeText(text) { return String(text || '').replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR').trim(); }

  function cleanCardText(card) {
    const clone = card.cloneNode(true);
    clone.querySelectorAll(`.${BADGE_CLASS}`).forEach(el => el.remove());
    return getText(clone);
  }

  function getCardFromAnyElement(el) {
    return el.closest?.('fe-product-card') || el.closest?.('mat-card') || el.closest?.('.product-card') || el;
  }

  function getAllProductCards() {
    const set = new Set();
    document.querySelectorAll('fe-product-card').forEach(card => set.add(card));
    document.querySelectorAll('.product-info, mat-card').forEach(el => {
      const card = getCardFromAnyElement(el);
      if (card) set.add(card);
    });
    return [...set].filter(card => /\d+(?:,\d{1,2})?\s*TL/i.test(cleanCardText(card)));
  }

  function extractAllTLPricesFromText(text) {
    const matches = String(text || '').match(/[\d.]*\d+(?:,\d{1,2})?\s*TL/g) || [];
    return matches.map(parseTrPrice).filter(value => value && value > 0);
  }

  function extractProductPrices(card) {
    const prices = [];
    const selectors = ['fe-product-price', '.price-container', '.price-no-discount', '.price'];
    card.querySelectorAll(selectors.join(',')).forEach(node => {
      if (node.closest(`.${BADGE_CLASS}`)) return;
      if (node.closest('.unit-price')) return;
      extractAllTLPricesFromText(getText(node)).forEach(value => prices.push(value));
    });

    if (!prices.length) {
      const lines = cleanCardText(card).split('\n').map(x => x.trim()).filter(Boolean)
        .filter(line => !/TL\s*\//i.test(line))
        .filter(line => !/SEPETTE|MONEY|AL\s*\d+\s*[ÖO]DE|\d+\s*AL\s*\d+\s*[ÖO]DE/i.test(line));
      lines.forEach(line => extractAllTLPricesFromText(line).forEach(value => prices.push(value)));
    }
    return [...new Set(prices)].sort((a, b) => a - b);
  }

  function extractMigrosUnitPrice(card) {
    const unitEl = card.querySelector('.unit-price');
    if (!unitEl) return null;
    const match = getText(unitEl).trim().match(/([\d.,]+)\s*TL\s*\/\s*([^)]+)/i);
    if (!match) return null;
    const value = parseTrPrice(match[1]);
    const unit = match[2].trim();
    if (!value || !unit) return null;
    return { value, unit, element: unitEl };
  }

  function convertAmount(size, rawUnit) {
    const unit = normalizeText(rawUnit);
    if (['ML', 'MİLİLİTRE', 'MILILITRE'].includes(unit)) return { amount: size / 1000, unit: 'Litre' };
    if (['L', 'LT', 'LİTRE', 'LITRE'].includes(unit)) return { amount: size, unit: 'Litre' };
    if (['G', 'GR', 'GRAM'].includes(unit)) return { amount: size / 1000, unit: 'Kg' };
    if (['KG', 'KİLOGRAM', 'KILOGRAM'].includes(unit)) return { amount: size, unit: 'Kg' };
    return null;
  }

  function parseAmountFromName(card) {
    const name = card.querySelector('h1')?.innerText || card.querySelector('.text-decoration-ellipsis')?.innerText || cleanCardText(card);
    const text = normalizeText(name).replace(/×/g, 'X').replace(/\s+/g, ' ');

    let match = text.match(/(\d+)\s*X\s*([\d.,]+)\s*(ML|MİLİLİTRE|MILILITRE|L|LT|LİTRE|LITRE|G|GR|GRAM|KG|KİLOGRAM|KILOGRAM)\b/i);
    if (match) {
      const count = Number(match[1]);
      const size = parseTrPrice(match[2]);
      if (count && size) return convertAmount(count * size, match[3]);
    }

    match = text.match(/([\d.,]+)\s*(ML|MİLİLİTRE|MILILITRE|L|LT|LİTRE|LITRE|G|GR|GRAM|KG|KİLOGRAM|KILOGRAM)\b/i);
    if (match) {
      const size = parseTrPrice(match[1]);
      if (size) return convertAmount(size, match[2]);
    }

    if (/\bKG\b|\bKİLOGRAM\b|\bKILOGRAM\b/i.test(text)) return { amount: 1, unit: 'Kg' };
    if (/\bADET\b/i.test(text)) return { amount: 1, unit: 'Adet' };
    return null;
  }

  function extractCartDiscountPrice(cardText) {
    const text = normalizeText(cardText);
    const patterns = [
      /(?:\d+(?:,\d{1,2})?)\s*TL\s*SEPETTE\s*([\d.]*\d+(?:,\d{1,2})?)\s*TL/i,
      /SEPETTE\s*([\d.]*\d+(?:,\d{1,2})?)\s*TL/i,
      /MONEY(?:\s*İLE)?\s*([\d.]*\d+(?:,\d{1,2})?)\s*TL/i,
      /MONEY['’]L[İI]YE\s*([\d.]*\d+(?:,\d{1,2})?)\s*TL/i
    ];
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        const value = parseTrPrice(match[1]);
        if (value) return value;
      }
    }
    return null;
  }

  function extractBuyPayCampaign(cardText) {
    const text = normalizeText(cardText);
    const match = text.match(/(\d+)\s*AL\s*(\d+)\s*[ÖO]DE/i);
    if (match) {
      const buy = Number(match[1]);
      const pay = Number(match[2]);
      if (buy > 0 && pay > 0 && pay < buy) return { factor: pay / buy, label: `${buy} al ${pay} öde` };
    }
    if (text.includes('2. ÜRÜN BEDAVA') || text.includes('2. URUN BEDAVA') || text.includes('İKİNCİ ÜRÜN BEDAVA') || text.includes('IKINCI URUN BEDAVA')) {
      return { factor: 1 / 2, label: '2. ürün bedava' };
    }
    return null;
  }

  function extractPercentDiscount(cardText) {
    const text = normalizeText(cardText);
    const match = text.match(/%[\s]*([1-9]\d?)\s*(?:İNDİRİM|INDIRIM|SEPETTE|MONEY|FIRSAT)?/i);
    if (!match) return null;
    const percent = Number(match[1]);
    if (!percent || percent <= 0 || percent >= 100) return null;
    return { factor: (100 - percent) / 100, label: `%${percent} indirim` };
  }

  function calculateRealUnit(card) {
    const cardText = cleanCardText(card);
    const prices = extractProductPrices(card);
    if (!prices.length) return null;

    const normalProductPrice = Math.max(...prices);
    let effectiveProductPrice = normalProductPrice;
    let reason = '';

    if (prices.length > 1) {
      effectiveProductPrice = Math.min(...prices);
      reason = 'İndirimli fiyat';
    }

    const cartDiscountPrice = extractCartDiscountPrice(cardText);
    if (cartDiscountPrice && cartDiscountPrice > 0) {
      if (cartDiscountPrice < effectiveProductPrice) effectiveProductPrice = cartDiscountPrice;
      reason = `Sepette: ${formatTrPrice(cartDiscountPrice)} TL`;
    }

    const buyPayCampaign = extractBuyPayCampaign(cardText);
    if (buyPayCampaign) {
      const campaignPrice = normalProductPrice * buyPayCampaign.factor;
      if (campaignPrice < effectiveProductPrice) effectiveProductPrice = campaignPrice;
      reason = buyPayCampaign.label;
    }

    const percentDiscount = extractPercentDiscount(cardText);
    if (percentDiscount) {
      const percentPrice = normalProductPrice * percentDiscount.factor;
      if (percentPrice < effectiveProductPrice) {
        effectiveProductPrice = percentPrice;
        reason = percentDiscount.label;
      }
    }

    const migrosUnit = extractMigrosUnitPrice(card);
    const parsedAmount = parseAmountFromName(card);

    let amount = null;
    let unitName = null;
    let targetElement = null;

    if (migrosUnit) {
      amount = normalProductPrice / migrosUnit.value;
      unitName = migrosUnit.unit;
      targetElement = migrosUnit.element;
    } else if (parsedAmount) {
      amount = parsedAmount.amount;
      unitName = parsedAmount.unit;
      targetElement = card.querySelector('.price-container') || card.querySelector('.product-info') || card;
    }

    if (!amount || !Number.isFinite(amount) || amount <= 0 || !unitName) return null;

    const realUnitPrice = effectiveProductPrice / amount;
    if (!realUnitPrice || !Number.isFinite(realUnitPrice)) return null;

    return {
      realUnitPrice,
      unitName,
      effectiveProductPrice,
      normalProductPrice,
      isDiscounted: effectiveProductPrice < normalProductPrice || !!reason,
      reason,
      targetElement
    };
  }

  function upsertBadge(card, result) {
    const title = result.isDiscounted ? 'İndirim sonrası' : 'Birim fiyat';
    const detail = result.isDiscounted ? `<span class="mup-unit-detail">${result.reason || `Baz: ${formatTrPrice(result.effectiveProductPrice)} TL`}</span>` : '';
    const html = `
      <span class="mup-unit-title">${title}</span>
      <span class="mup-unit-price">${formatTrPrice(result.realUnitPrice)} TL/${result.unitName}</span>
      ${detail}
    `;

    const signature = [
      result.realUnitPrice.toFixed(4),
      result.effectiveProductPrice.toFixed(2),
      result.normalProductPrice.toFixed(2),
      result.unitName,
      result.reason
    ].join('|');

    card.setAttribute(CARD_VALUE_ATTR, String(result.realUnitPrice));
    const matCard = card.querySelector('mat-card');
    if (matCard) matCard.setAttribute(CARD_VALUE_ATTR, String(result.realUnitPrice));

    if (card.getAttribute(CARD_DONE_ATTR) === signature) return;

    let badge = card.querySelector(`.${BADGE_CLASS}`);
    if (!badge) {
      badge = document.createElement('div');
      badge.className = BADGE_CLASS;
    }

    badge.innerHTML = html;
    card.setAttribute(CARD_DONE_ATTR, signature);

    const priceContainer = card.querySelector('.price-container');
    if (priceContainer) {
      priceContainer.insertAdjacentElement('afterend', badge);
    } else {
      const parent = result.targetElement?.parentElement || card.querySelector('.bottom-row') || card.querySelector('.product-info') || card;
      parent.appendChild(badge);
    }
  }

  function processCard(card) {
    try {
      const result = calculateRealUnit(card);
      if (!result) return false;
      upsertBadge(card, result);
      return true;
    } catch (err) {
      console.warn('[Migros birim fiyat] Kart işlenemedi:', err);
      return false;
    }
  }

  function processAllCards() {
    const cards = getAllProductCards();
    cards.forEach(card => processCard(card));
    return cards.length;
  }

  function getSortableValue(card) {
    const direct = Number(card.getAttribute(CARD_VALUE_ATTR));
    if (Number.isFinite(direct) && direct > 0) return direct;

    const badge = card.querySelector(`.${BADGE_CLASS}`);
    if (badge) {
      const match = getText(badge).match(/([\d.,]+)\s*TL\s*\//i);
      if (match) {
        const value = parseTrPrice(match[1]);
        if (value) return value;
      }
    }

    const result = calculateRealUnit(card);
    if (result) {
      upsertBadge(card, result);
      return result.realUnitPrice;
    }
    return null;
  }

  function clearSort() {
    getAllProductCards().forEach(card => {
      card.style.order = '';
      const matCard = card.querySelector('mat-card');
      if (matCard) matCard.style.order = '';
    });
    sortActive = false;
    const button = document.getElementById(SORT_BUTTON_ID);
    if (button) {
      button.classList.remove('active');
      button.textContent = 'Birim fiyata göre sırala';
    }
  }

  function applySort() {
    processAllCards();
    const cardsWithValues = getAllProductCards()
      .map(card => ({ card, value: getSortableValue(card) }))
      .filter(item => Number.isFinite(item.value) && item.value > 0);

    if (!cardsWithValues.length) {
      console.info('[Migros birim fiyat] Hesaplanan birim fiyat bulunamadı.');
      return;
    }

    cardsWithValues.sort((a, b) => a.value - b.value);
    cardsWithValues.forEach((item, index) => {
      const orderValue = index + 1;
      item.card.style.order = String(orderValue);
      item.card.setAttribute(CARD_VALUE_ATTR, String(item.value));
      const matCard = item.card.querySelector('mat-card');
      if (matCard) {
        matCard.style.order = String(orderValue);
        matCard.setAttribute(CARD_VALUE_ATTR, String(item.value));
      }
    });

    getAllProductCards().forEach(card => {
      const value = Number(card.getAttribute(CARD_VALUE_ATTR));
      if (!Number.isFinite(value) || value <= 0) {
        card.style.order = '999999';
        const matCard = card.querySelector('mat-card');
        if (matCard) matCard.style.order = '999999';
      }
    });

    sortActive = true;
    const button = document.getElementById(SORT_BUTTON_ID);
    if (button) {
      button.classList.add('active');
      button.textContent = `Sıralandı: ${cardsWithValues.length} ürün`;
    }
  }

  function toggleSort() { sortActive ? clearSort() : applySort(); }

  function findAnchorContainer() {
    const card = getAllProductCards()[0];
    const grid = card?.closest?.('.product-cards') || document.querySelector('.product-cards');
    if (grid?.parentElement) return grid;
    const listContent = document.querySelector('sm-product-list-content');
    if (listContent?.parentElement) return listContent;
    return null;
  }

  function createSortButton() {
    removeOldButtons();
    const button = document.createElement('button');
    button.id = SORT_BUTTON_ID;
    button.className = SORT_BUTTON_CLASS;
    button.type = 'button';
    button.textContent = sortActive ? 'Sıralandı' : 'Birim fiyata göre sırala';
    button.addEventListener('click', toggleSort);

    const toolbar = document.querySelector('sm-filter-sort-control-bar');
    if (toolbar) {
      button.classList.add(TOOLBAR_CLASS);
      toolbar.appendChild(button);
      return;
    }

    const anchor = findAnchorContainer();
    if (anchor) {
      const wrapper = document.createElement('div');
      wrapper.className = SORT_WRAPPER_CLASS;
      wrapper.appendChild(button);
      anchor.parentElement.insertBefore(wrapper, anchor);
    } else {
      button.classList.add(FLOATING_CLASS);
      document.body.appendChild(button);
    }
  }

  function updateButtonVisibility(hasCards) {
    if (hasCards) {
      if (!document.getElementById(SORT_BUTTON_ID)) createSortButton();
    } else if (document.getElementById(SORT_BUTTON_ID)) {
      removeOldButtons();
      sortActive = false;
    }
  }

  function scheduleProcess() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const cardCount = processAllCards();
      updateButtonVisibility(cardCount > 0);
      if (sortActive) applySort();
    }, 500);
  }

  function isOwnElement(node) {
    if (!(node instanceof Element)) return true;
    return node.classList.contains(BADGE_CLASS) ||
      node.id === SORT_BUTTON_ID ||
      node.classList.contains(SORT_BUTTON_CLASS) ||
      node.classList.contains(SORT_WRAPPER_CLASS) ||
      !!node.closest?.(`.${BADGE_CLASS}, .${SORT_WRAPPER_CLASS}`);
  }

  observer = new MutationObserver(mutations => {
    const onlyOwnChanges = mutations.every(mutation => {
      const target = mutation.target;
      if (target && target.closest && target.closest(`.${BADGE_CLASS}, .${SORT_WRAPPER_CLASS}`)) return true;
      if (target && (target.id === SORT_BUTTON_ID || target.classList?.contains(SORT_BUTTON_CLASS))) return true;

      const added = [...mutation.addedNodes].every(isOwnElement);
      const removed = [...mutation.removedNodes].every(isOwnElement);
      return added && removed;
    });
    if (onlyOwnChanges) return;
    scheduleProcess();
  });

  observer.observe(document.body, { childList: true, subtree: true, characterData: true });

  const initialCardCount = processAllCards();
  updateButtonVisibility(initialCardCount > 0);

  window.addEventListener('load', scheduleProcess);
  window.addEventListener('popstate', scheduleProcess);
})();
