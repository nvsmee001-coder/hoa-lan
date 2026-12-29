'use strict';
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LanVouchers = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function(){
  const voucherCustomerGroups = {
    individual: 'Cá nhân',
    organization: 'Tập thể – Doanh nghiệp',
    partner: 'Đối tác / đại lý nhỏ'
  };
  const voucherCustomerGroupOrder = ['individual', 'organization', 'partner'];

  const voucherRegistrationStatuses = {
    pending: 'Chờ duyệt cấp mã',
    approved: 'Đã cấp mã',
    rejected: 'Không duyệt'
  };

  const voucherIssuedStatuses = {
    unused: 'Chưa sử dụng',
    used: 'Đã sử dụng',
    expired: 'Hết hiệu lực'
  };

  const voucherDiscountKinds = {
    fixed: 'Giảm trực tiếp (VNĐ)',
    percent: 'Giảm theo phần trăm (%)',
    combo: 'Ưu đãi combo / quà tặng'
  };
  const voucherDiscountKindOrder = ['fixed', 'percent', 'combo'];

  const defaultVoucherEventConfig = {
    brandName: 'Van Orchids',
    eyebrow: '',
    headline: 'Voucher dành cho bạn',
    subtitle: '',
    heroImage: '/images/white.webp',
    tiers: [
      {
        id: 'tier_compact',
        title: 'Chậu tinh gọn để bàn',
        priceLabel: '1 – 1,8 triệu',
        minAmount: 1000000,
        maxAmount: 1800000,
        amount: 1400000,
        orchidSummary: 'Hồ điệp 3–5 cành chậu gốm',
        img: '/images/voucher/tier-compact.jpg',
        active: true
      },
      {
        id: 'tier_family',
        title: 'Chậu tặng & khai trương',
        priceLabel: '1,8 – 5 triệu',
        minAmount: 1800000,
        maxAmount: 5000000,
        amount: 3400000,
        orchidSummary: 'Hồ điệp 7–12 cành phối lá phụ',
        img: '/images/voucher/tier-family.jpg',
        active: true
      },
      {
        id: 'tier_vip',
        title: 'Chậu nghệ thuật VIP',
        priceLabel: '5 – 15 triệu',
        minAmount: 5000000,
        maxAmount: 15000000,
        amount: 10000000,
        orchidSummary: 'Hồ điệp 15–30 cành ghép lũa',
        img: '/images/voucher/tier-vip.jpg',
        active: true
      },
      {
        id: 'tier_corporate',
        title: 'Quà tặng doanh nghiệp',
        priceLabel: 'Từ 15 triệu trở lên',
        minAmount: 15000000,
        maxAmount: null,
        amount: 15000000,
        orchidSummary: 'Thiết kế đồng bộ & đặt số lượng',
        img: '/images/voucher/tier-corporate.jpg',
        active: true
      }
    ]
  };

  const voucherBudgetPresets = defaultVoucherEventConfig.tiers.map(t => ({
    id: t.id,
    label: t.priceLabel,
    minAmount: t.minAmount,
    maxAmount: t.maxAmount,
    amount: t.amount
  }));

  function parsePriceLabelRange(label) {
    const s = String(label || '').toLowerCase().trim();
    if (!s) return null;
    const isOpenAbove = /(từ|trên|trở lên|\+)/.test(s) && !/[–—-]/.test(s);
    const matches = [];
    const re = /(\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k|đ|d)?/g;
    let m;
    while ((m = re.exec(s)) !== null) {
      const rawNum = m[1];
      const unit = m[2] || '';
      matches.push({ rawNum, unit });
    }
    if (!matches.length) return null;
    const defaultUnit = matches.map(x => x.unit).reverse().find(Boolean) || '';
    const values = matches.map(x => {
      const u = x.unit || defaultUnit;
      let num;
      if (u === 'tỷ' || u === 'ty' || u === 'triệu' || u === 'trieu' || u === 'tr' || u === 'k' || u === 'nghìn' || u === 'nghin' || u === 'ngàn' || u === 'ngan') {
        num = Number(x.rawNum.replace(',', '.'));
      } else {
        num = Number(x.rawNum.replace(/[.,]/g, ''));
      }
      if (!Number.isFinite(num)) return null;
      if (u === 'tỷ' || u === 'ty') return Math.round(num * 1000000000);
      if (u === 'triệu' || u === 'trieu' || u === 'tr') return Math.round(num * 1000000);
      if (u === 'k' || u === 'nghìn' || u === 'nghin' || u === 'ngàn' || u === 'ngan') return Math.round(num * 1000);
      return Math.round(num);
    }).filter(v => v != null && v >= 0);
    if (!values.length) return null;
    if (values.length >= 2) {
      const lo = Math.min(values[0], values[1]);
      const hi = Math.max(values[0], values[1]);
      return { minAmount: lo, maxAmount: hi };
    }
    if (isOpenAbove) return { minAmount: values[0], maxAmount: null };
    return { minAmount: values[0], maxAmount: values[0] };
  }

  function resolveTierRange(t) {
    const hasExplicitMin = t.minAmount !== undefined && t.minAmount !== null && t.minAmount !== '';
    const hasExplicitMax = t.maxAmount !== undefined;
    if (hasExplicitMin || hasExplicitMax) {
      const minAmount = Math.max(0, Math.round(Number(hasExplicitMin ? t.minAmount : t.amount) || 0));
      const maxAmount = t.maxAmount === '' || t.maxAmount == null ? null : Math.max(minAmount, Math.round(Number(t.maxAmount) || 0));
      const amount = maxAmount != null ? Math.round((minAmount + maxAmount) / 2) : minAmount;
      return { minAmount, maxAmount, amount };
    }
    const defMatch = defaultVoucherEventConfig.tiers.find(d => d.id === String(t.id || '').trim() && d.priceLabel === String(t.priceLabel || '').trim());
    if (defMatch) {
      return { minAmount: defMatch.minAmount, maxAmount: defMatch.maxAmount, amount: defMatch.amount };
    }
    const parsed = parsePriceLabelRange(t.priceLabel);
    if (parsed) {
      const amount = parsed.maxAmount != null ? Math.round((parsed.minAmount + parsed.maxAmount) / 2) : parsed.minAmount;
      return { minAmount: parsed.minAmount, maxAmount: parsed.maxAmount, amount };
    }
    const fallback = Math.max(0, Math.round(Number(t.amount) || 0));
    return { minAmount: fallback, maxAmount: fallback, amount: fallback };
  }

  function normalizeVoucherEventConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const tiersRaw = Array.isArray(src.tiers) ? src.tiers : defaultVoucherEventConfig.tiers;
    const tiers = tiersRaw
      .filter(t => t && typeof t === 'object')
      .map((t, idx) => {
        const range = resolveTierRange(t);
        return {
          id: String(t.id || ('tier_' + (idx + 1))).trim(),
          title: String(t.title || '').trim(),
          priceLabel: String(t.priceLabel || '').trim(),
          minAmount: range.minAmount,
          maxAmount: range.maxAmount,
          amount: range.amount,
          orchidSummary: String(t.orchidSummary || '').trim(),
          img: String(t.img || '').trim(),
          active: t.active !== false
        };
      })
      .filter(t => t.id && (t.title || t.priceLabel));

    return {
      brandName: String(src.brandName || defaultVoucherEventConfig.brandName).trim() || defaultVoucherEventConfig.brandName,
      eyebrow: src.eyebrow !== undefined ? String(src.eyebrow || '').trim() : defaultVoucherEventConfig.eyebrow,
      headline: String(src.headline || defaultVoucherEventConfig.headline).trim() || defaultVoucherEventConfig.headline,
      subtitle: src.subtitle !== undefined ? String(src.subtitle || '').trim() : defaultVoucherEventConfig.subtitle,
      heroImage: src.heroImage !== undefined ? String(src.heroImage || '').trim() : defaultVoucherEventConfig.heroImage,
      tiers: tiers.length ? tiers : defaultVoucherEventConfig.tiers.map(t => ({ ...t }))
    };
  }

  const defaultVoucherTypes = [
    {
      id: 'vc_khoi_dong',
      name: 'Voucher Khởi động',
      programName: 'Ưu đãi đơn đầu tiên',
      codePrefix: 'KD',
      customerGroups: ['individual'],
      discountKind: 'fixed',
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 80000,
      discountMax: 100000,
      percentMin: 0,
      percentMax: 0,
      maxDiscountAmount: null,
      comboBenefit: '',
      extraNote: 'Hoặc hỗ trợ phí giao hàng tối đa 50.000 đ',
      minOrderAmount: 1000000,
      maxOrderAmount: 1800000,
      validDays: 30,
      description: 'Ưu đãi dành cho đơn hàng chậu hoa lan đầu tiên từ 1.000.000 đến 1.800.000 đ.',
      active: true,
      sortOrder: 1
    },
    {
      id: 'vc_khach_le',
      name: 'Voucher Khách lẻ và gia đình',
      programName: 'Ưu đãi khách lẻ & gia đình',
      codePrefix: 'KL',
      customerGroups: ['individual'],
      discountKind: 'fixed',
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 150000,
      discountMax: 300000,
      percentMin: 0,
      percentMax: 0,
      maxDiscountAmount: null,
      comboBenefit: '',
      extraNote: '',
      minOrderAmount: 1500000,
      maxOrderAmount: 3000000,
      validDays: 30,
      description: 'Ưu đãi dành cho khách đặt chậu lan từ 1.500.000 đến 3.000.000 đ.',
      active: true,
      sortOrder: 2
    },
    {
      id: 'vc_ctv_dai_ly',
      name: 'Voucher Cộng tác viên và đại lý nhỏ',
      programName: 'Chiết khấu đối tác theo đợt',
      codePrefix: 'CTV',
      customerGroups: ['partner'],
      discountKind: 'fixed',
      benefitLabel: 'Chiết khấu mỗi đợt',
      discountMin: 300000,
      discountMax: 1500000,
      percentMin: 0,
      percentMax: 0,
      maxDiscountAmount: null,
      comboBenefit: '',
      extraNote: 'Áp dụng cho mỗi đợt đặt hàng',
      minOrderAmount: 3000000,
      maxOrderAmount: 15000000,
      validDays: 60,
      description: 'Chiết khấu dành cho đơn từ 3.000.000 đến 15.000.000 đ mỗi đợt.',
      active: true,
      sortOrder: 3
    },
    {
      id: 'vc_vip',
      name: 'Voucher Khách hàng VIP',
      programName: 'Đặc quyền khách hàng VIP',
      codePrefix: 'VIP',
      customerGroups: ['individual', 'organization'],
      discountKind: 'fixed',
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 500000,
      discountMax: 1500000,
      percentMin: 0,
      percentMax: 0,
      maxDiscountAmount: null,
      comboBenefit: '',
      extraNote: '',
      minOrderAmount: 5000000,
      maxOrderAmount: 15000000,
      validDays: 60,
      description: 'Ưu đãi cao cấp dành cho đơn từ 5.000.000 đến 15.000.000 đ.',
      active: true,
      sortOrder: 4
    },
    {
      id: 'vc_doanh_nghiep',
      name: 'Voucher Quà tặng doanh nghiệp',
      programName: 'Ưu đãi quà tặng doanh nghiệp',
      codePrefix: 'DN',
      customerGroups: ['organization'],
      discountKind: 'fixed',
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 500000,
      discountMax: 10000000,
      percentMin: 0,
      percentMax: 0,
      maxDiscountAmount: null,
      comboBenefit: '',
      extraNote: '',
      minOrderAmount: 10000000,
      maxOrderAmount: 100000000,
      validDays: 60,
      description: 'Ưu đãi dành cho đơn hàng giá trị từ 10.000.000 đến 100.000.000 đ.',
      active: true,
      sortOrder: 5
    }
  ];

  function fmtVnd(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN');
  }

  function formatMoneyRange(min, max) {
    const a = min == null ? max : min;
    const b = max == null ? min : max;
    if (a == null && b == null) return 'Theo tư vấn';
    if (a === b) return fmtVnd(a) + ' đ';
    return fmtVnd(a) + ' – ' + fmtVnd(b) + ' đ';
  }

  function fmtPercent(n) {
    const v = Number(n) || 0;
    return v.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + '%';
  }

  function normalizeDiscountKind(raw) {
    const k = String(raw || 'fixed').trim();
    return Object.prototype.hasOwnProperty.call(voucherDiscountKinds, k) ? k : 'fixed';
  }

  function formatBenefitSummary(type, override) {
    if (override && String(override).trim()) return String(override).trim();
    const kind = normalizeDiscountKind(type && type.discountKind);
    const label = (type && type.benefitLabel) || (kind === 'percent' ? 'Giảm' : kind === 'combo' ? 'Ưu đãi combo' : 'Giảm trực tiếp');
    const extra = type && type.extraNote ? ' (' + type.extraNote + ')' : '';

    if (kind === 'percent') {
      const pMin = Number(type && type.percentMin != null ? type.percentMin : 0);
      const pMax = Number(type && type.percentMax != null ? type.percentMax : pMin);
      const pctText = pMin === pMax ? fmtPercent(pMin) : (fmtPercent(pMin) + ' – ' + fmtPercent(pMax));
      const cap = type && type.maxDiscountAmount != null && Number(type.maxDiscountAmount) > 0
        ? ' (tối đa ' + fmtVnd(type.maxDiscountAmount) + ' đ)'
        : '';
      return label + ' ' + pctText + cap + extra;
    }

    if (kind === 'combo') {
      const comboText = type && type.comboBenefit ? String(type.comboBenefit).trim() : '';
      const dMin = Number(type && type.discountMin != null ? type.discountMin : 0);
      const dMax = Number(type && type.discountMax != null ? type.discountMax : dMin);
      const cashPart = (dMin > 0 || dMax > 0) ? (' · Giảm thêm ' + formatMoneyRange(dMin, dMax)) : '';
      if (comboText) return comboText + cashPart + extra;
      if (dMin > 0 || dMax > 0) return label + ' ' + formatMoneyRange(dMin, dMax) + extra;
      return label + extra;
    }

    const range = formatMoneyRange(type ? type.discountMin : null, type ? type.discountMax : null);
    return label + ' ' + range + extra;
  }

  function calculateVoucherDiscount(voucher, orderAmount, options) {
    const v = voucher || {};
    const opt = options && typeof options === 'object' ? options : {};
    const status = v.effectiveStatus || effectiveVoucherStatus(v);
    const assigned = !!(String(v.customerName || '').trim() && String(v.customerPhone || '').trim());
    const isRangeOrder = orderAmount && typeof orderAmount === 'object';
    const orderMin = Math.max(0, Math.round(Number(isRangeOrder ? orderAmount.min : orderAmount) || 0));
    const orderMax = Math.max(orderMin, Math.round(Number(isRangeOrder ? (orderAmount.max ?? orderAmount.min) : orderAmount) || 0));
    const minOrder = Math.max(0, Number(v.minOrderAmount || 0));
    const maxOrder = v.maxOrderAmount == null ? null : Number(v.maxOrderAmount);
    const kind = normalizeDiscountKind(v.discountKind);

    const baseOut = {
      eligible: false,
      reason: '',
      kind,
      assigned,
      status,
      orderMin,
      orderMax,
      discountMin: 0,
      discountMax: 0,
      isRangeDiscount: false,
      isGiftOnly: kind === 'combo' && !(Number(v.discountMin || 0) > 0 || Number(v.discountMax || 0) > 0),
      finalMin: orderMin,
      finalMax: orderMax
    };

    if (!assigned) {
      return { ...baseOut, reason: 'Voucher chưa được gán thông tin người mua, không thể áp dụng.' };
    }
    if (status === 'used') {
      return { ...baseOut, reason: 'Mã voucher này đã được sử dụng.' };
    }
    if (status !== 'unused') {
      return { ...baseOut, reason: 'Mã voucher này đã hết hiệu lực.' };
    }
    if (orderMax <= 0) {
      return { ...baseOut, reason: 'Chọn sản phẩm để tính mức giảm theo voucher.' };
    }
    if (minOrder > 0 && orderMax < minOrder) {
      return {
        ...baseOut,
        reason: 'Chưa đạt đơn tối thiểu ' + fmtVnd(minOrder) + ' đ (còn thiếu ' + fmtVnd(minOrder - orderMax) + ' đ).'
      };
    }
    if (maxOrder != null && maxOrder > 0 && orderMin > maxOrder) {
      return {
        ...baseOut,
        reason: 'Giá trị đơn vượt khung tối đa ' + fmtVnd(maxOrder) + ' đ của hạng voucher này.'
      };
    }

    let discMin = 0;
    let discMax = 0;
    const cap = v.maxDiscountAmount != null && Number(v.maxDiscountAmount) > 0 ? Number(v.maxDiscountAmount) : null;
    const chosenDiscount = opt.chosenDiscount != null && opt.chosenDiscount !== '' && Number.isFinite(Number(opt.chosenDiscount))
      ? Math.max(0, Math.round(Number(opt.chosenDiscount)))
      : null;
    const chosenPercent = opt.chosenPercent != null && opt.chosenPercent !== '' && Number.isFinite(Number(opt.chosenPercent))
      ? Math.max(0, Math.min(100, Number(opt.chosenPercent)))
      : null;

    if (chosenDiscount != null) {
      discMin = Math.min(chosenDiscount, orderMax);
      discMax = discMin;
    } else if (kind === 'percent') {
      const pMin = chosenPercent != null ? chosenPercent : Math.max(0, Math.min(100, Number(v.percentMin || 0)));
      const pMax = chosenPercent != null ? chosenPercent : Math.max(pMin, Math.min(100, Number(v.percentMax != null ? v.percentMax : pMin)));
      let rMin = Math.round((orderMin * pMin) / 100);
      let rMax = Math.round((orderMax * pMax) / 100);
      if (cap != null) {
        rMin = Math.min(rMin, cap);
        rMax = Math.min(rMax, cap);
      }
      discMin = Math.min(rMin, orderMin);
      discMax = Math.min(rMax, orderMax);
      if (discMax < discMin) discMax = discMin;
    } else {
      const vMin = Math.max(0, Math.round(Number(v.discountMin || 0)));
      const vMax = Math.max(vMin, Math.round(Number(v.discountMax != null ? v.discountMax : vMin)));
      discMin = Math.min(vMin, orderMax);
      discMax = Math.min(vMax, orderMax);
    }

    const finalMin = Math.max(0, orderMin - discMax);
    const finalMax = Math.max(0, orderMax - discMin);
    const isGiftOnly = kind === 'combo' && discMin === 0 && discMax === 0;

    return {
      ...baseOut,
      eligible: true,
      reason: isGiftOnly ? ('Áp dụng ưu đãi combo / quà tặng: ' + (v.comboBenefit || v.benefitSummary || '')) : '',
      discountMin: discMin,
      discountMax: discMax,
      isRangeDiscount: discMin !== discMax,
      isGiftOnly,
      finalMin: Math.min(finalMin, finalMax),
      finalMax: Math.max(finalMin, finalMax)
    };
  }

  function formatOrderRange(minOrderAmount, maxOrderAmount) {
    const min = minOrderAmount == null ? 0 : Number(minOrderAmount);
    const max = maxOrderAmount == null ? null : Number(maxOrderAmount);
    if (min > 0 && max != null && max > 0) {
      return 'Đơn từ ' + fmtVnd(min) + ' đến ' + fmtVnd(max) + ' đ';
    }
    if (min > 0) return 'Đơn từ ' + fmtVnd(min) + ' đ trở lên';
    if (max != null && max > 0) return 'Đơn đến ' + fmtVnd(max) + ' đ';
    return 'Áp dụng theo tư vấn cửa hàng';
  }

  function effectiveVoucherStatus(voucher, nowMs) {
    const now = nowMs == null ? Date.now() : nowMs;
    if (!voucher) return 'expired';
    if (voucher.status === 'used') return 'used';
    if (voucher.status === 'revoked') return 'expired';
    if (voucher.expiresAt) {
      const ts = new Date(voucher.expiresAt).getTime();
      if (!Number.isNaN(ts) && ts <= now) return 'expired';
    }
    return 'unused';
  }

  function normalizeSearchText(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeDigits(s) {
    return String(s || '').replace(/\D+/g, '');
  }

  function normalizeCode(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function hasValidLookupQuery(query) {
    const raw = String(query || '').trim();
    if (!raw) return false;
    const textQ = normalizeSearchText(raw).replace(/\s+/g, '');
    const codeQ = normalizeCode(raw);
    const digitsQ = normalizeDigits(raw);
    return textQ.length >= 3 || codeQ.length >= 3 || digitsQ.length >= 3;
  }

  function matchesVoucherLookup(item, query, statusFilter, nowMs) {
    const eff = item.effectiveStatus || effectiveVoucherStatus(item, nowMs);
    if (statusFilter && statusFilter !== 'all' && eff !== statusFilter) return false;
    const raw = String(query || '').trim();
    if (!raw) return true;
    const textQ = normalizeSearchText(raw);
    const codeQ = normalizeCode(raw);
    const digitsQ = normalizeDigits(raw);
    if (codeQ && normalizeCode(item.code).includes(codeQ)) return true;
    if (textQ && normalizeSearchText((item.customerName || '') + ' ' + (item.customerOrg || '')).includes(textQ)) return true;
    if (digitsQ && digitsQ.length >= 3 && normalizeDigits(item.customerPhone).includes(digitsQ)) return true;
    return false;
  }

  function formatBudgetRange(minAmount, maxAmount, fallbackAmount) {
    const min = minAmount == null || minAmount === '' ? null : Number(minAmount);
    const max = maxAmount == null || maxAmount === '' ? null : Number(maxAmount);
    if (min != null && Number.isFinite(min) && max != null && Number.isFinite(max)) {
      if (min === max) return fmtVnd(min) + ' đ';
      return fmtVnd(min) + ' – ' + fmtVnd(max) + ' đ';
    }
    if (min != null && Number.isFinite(min) && max == null) {
      return 'Từ ' + fmtVnd(min) + ' đ trở lên';
    }
    if (fallbackAmount != null && Number.isFinite(Number(fallbackAmount))) {
      return fmtVnd(fallbackAmount) + ' đ';
    }
    return '';
  }

  function findNearestBudgetTier(tiers, amount) {
    const x = amount == null ? null : Number(amount);
    if (x == null || !Number.isFinite(x) || x <= 0) return null;
    const list = (Array.isArray(tiers) ? tiers : []).filter(t => t && t.active !== false);
    if (!list.length) return null;

    const ranked = list.map(tier => {
      const range = resolveTierRange(tier);
      const min = range.minAmount;
      const max = range.maxAmount;
      const exact = x >= min && (max == null || x <= max);
      const distance = exact ? 0 : (x < min ? (min - x) : (x - max));
      const mid = max != null ? (min + max) / 2 : min;
      const midDiff = Math.abs(x - mid);
      const span = max != null ? Math.max(0, max - min) : Number.MAX_SAFE_INTEGER;
      return { tier, distance, exact, midDiff, span };
    }).sort((a, b) => {
      if (a.distance !== b.distance) return a.distance - b.distance;
      if (a.midDiff !== b.midDiff) return a.midDiff - b.midDiff;
      return a.span - b.span;
    });

    const best = ranked[0];
    return best ? { tier: best.tier, distance: best.distance, exact: best.exact } : null;
  }

  // Recommendation driven by budget range (from showcase tier) or exact typed price (nearest-match fallback),
  // with optional QR source tie-breaker — never forcing customers to classify themselves.
  function suggestVoucherTypes(types, input) {
    const active = (Array.isArray(types) ? types : []).filter(t => t && t.active && !t.deletedAt);
    if (!active.length) return { recommended: null, matched: [], candidates: [] };

    const src = input && typeof input === 'object' ? input : {};
    const hasMin = src.desiredMinAmount != null && src.desiredMinAmount !== '' && Number.isFinite(Number(src.desiredMinAmount));
    const hasMax = src.desiredMaxAmount != null && src.desiredMaxAmount !== '' && Number.isFinite(Number(src.desiredMaxAmount));
    const hasExplicitMax = Object.prototype.hasOwnProperty.call(src, 'desiredMaxAmount');
    const desired = src.desiredAmount != null && src.desiredAmount !== '' && Number.isFinite(Number(src.desiredAmount)) ? Number(src.desiredAmount) : null;
    const sourceId = src.sourceVoucherTypeId ? String(src.sourceVoucherTypeId) : '';

    const reqMin = hasMin ? Math.max(0, Number(src.desiredMinAmount)) : null;
    const reqMax = hasMax ? Math.max(0, Number(src.desiredMaxAmount)) : null;
    const isRange = reqMin != null && ((reqMax != null && reqMax > reqMin) || (hasExplicitMax && src.desiredMaxAmount == null));
    const point = !isRange ? (desired != null && desired > 0 ? desired : (reqMin != null && reqMin > 0 ? reqMin : null)) : null;
    const hasBudget = isRange || (point != null && point > 0);

    const finiteUpper = Math.max(
      reqMin || 0,
      reqMax || 0,
      point || 0,
      ...active.map(t => Math.max(Number(t.minOrderAmount || 0), Number(t.maxOrderAmount || 0))),
      100000000
    );
    const openUpper = Math.max(Math.round(finiteUpper * 1.5), (reqMin || 0) * 2, 150000000);
    const reqRangeLabel = isRange ? formatBudgetRange(reqMin, reqMax, desired) : '';

    const scored = active.map(type => {
      let score = 0;
      let distance = 0;
      let matchedAmount = false;
      const reasons = [];
      const vMin = Number(type.minOrderAmount || 0);
      const vMax = type.maxOrderAmount == null ? null : Number(type.maxOrderAmount);

      if (isRange) {
        const rLo = reqMin;
        const rHi = reqMax == null ? openUpper : reqMax;
        const vLo = vMin;
        const vHi = vMax == null ? openUpper : vMax;
        const ovLo = Math.max(rLo, vLo);
        const ovHi = Math.min(rHi, vHi);

        if (ovHi > ovLo) {
          const overlapLen = ovHi - ovLo;
          const unionLen = Math.max(rHi, vHi) - Math.min(rLo, vLo);
          const iou = unionLen > 0 ? overlapLen / unionLen : 1;
          const reqSpan = Math.max(rHi - rLo, 1);
          const reqCoverage = overlapLen / reqSpan;
          score += 1000 + Math.round(iou * 400) + Math.round(reqCoverage * 100);
          matchedAmount = true;
          distance = 0;
          if (iou >= 0.95) reasons.push('Khớp sát khoảng ngân sách ' + reqRangeLabel);
          else reasons.push('Khớp khoảng ngân sách ' + reqRangeLabel);
        } else if (ovHi === ovLo) {
          score += 750;
          distance = 0;
          reasons.push('Chạm ranh giới khoảng ' + reqRangeLabel);
        } else {
          distance = ovLo - ovHi;
          const scale = Math.max(rHi, vLo, 1);
          score += Math.max(1, 650 - Math.round((distance / scale) * 450));
          reasons.push('Gần nhất với khoảng ' + reqRangeLabel + ' (cách ' + fmtVnd(distance) + ' đ)');
        }
      } else if (point != null && point > 0) {
        if (point >= vMin && (vMax == null || point <= vMax)) {
          matchedAmount = true;
          distance = 0;
          const specificity = Math.min(1, vMin / Math.max(point, 1));
          if (vMax != null) {
            const span = Math.max(vMax - vMin, 1);
            const mid = (vMin + vMax) / 2;
            const centerProximity = 1 - Math.min(1, Math.abs(point - mid) / (span / 2 || 1));
            const tightness = 1 / (1 + span / Math.max(point, 1));
            score += 1000 + Math.round(specificity * 180) + Math.round(tightness * 140) + Math.round(centerProximity * 80);
          } else {
            score += 1000 + Math.round(specificity * 220);
          }
          reasons.push('Khớp mức ngân sách ' + fmtVnd(point) + ' đ');
        } else if (point < vMin) {
          distance = vMin - point;
          score += Math.max(1, Math.round((point / Math.max(vMin, 1)) * 500));
          reasons.push('Gần nhất với mức ' + fmtVnd(point) + ' đ (thấp hơn mốc tối thiểu ' + fmtVnd(distance) + ' đ)');
        } else {
          distance = point - vMax;
          score += Math.max(1, Math.round((vMax / Math.max(point, 1)) * 500));
          reasons.push('Gần nhất với mức ' + fmtVnd(point) + ' đ (vượt mốc tối đa ' + fmtVnd(distance) + ' đ)');
        }
      }

      const matchedSource = !!(sourceId && type.id === sourceId);
      if (matchedSource) {
        score += 40;
        reasons.push('Khách quét từ QR loại này');
      }

      return {
        type,
        score,
        distance,
        matchedAmount,
        matchedGroup: false,
        matchedSource,
        reason: reasons.join(' · ') || 'Hạng voucher đang áp dụng'
      };
    }).sort((a, b) => {
      if (hasBudget) {
        if (a.matchedAmount !== b.matchedAmount) return a.matchedAmount ? -1 : 1;
        if (a.matchedAmount) {
          if (b.score !== a.score) return b.score - a.score;
          return (b.type.minOrderAmount || 0) - (a.type.minOrderAmount || 0);
        }
        if (a.distance !== b.distance) return a.distance - b.distance;
        if (a.matchedSource !== b.matchedSource) return a.matchedSource ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        return (a.type.minOrderAmount || 0) - (b.type.minOrderAmount || 0);
      }
      if (a.matchedSource !== b.matchedSource) return a.matchedSource ? -1 : 1;
      return (a.type.sortOrder || 99) - (b.type.sortOrder || 99);
    });

    return {
      recommended: scored[0] || null,
      matched: scored.filter(s => s.matchedAmount || s.matchedSource),
      candidates: scored
    };
  }

  return {
    voucherCustomerGroups,
    voucherCustomerGroupOrder,
    voucherRegistrationStatuses,
    voucherIssuedStatuses,
    voucherDiscountKinds,
    voucherDiscountKindOrder,
    defaultVoucherEventConfig,
    normalizeVoucherEventConfig,
    voucherBudgetPresets,
    defaultVoucherTypes,
    normalizeDiscountKind,
    formatMoneyRange,
    formatBudgetRange,
    formatBenefitSummary,
    formatOrderRange,
    calculateVoucherDiscount,
    effectiveVoucherStatus,
    normalizeSearchText,
    normalizeDigits,
    normalizeCode,
    hasValidLookupQuery,
    matchesVoucherLookup,
    findNearestBudgetTier,
    suggestVoucherTypes
  };
});
