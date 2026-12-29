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

  const defaultVoucherEventConfig = {
    brandName: 'Van Orchids',
    eyebrow: 'Ưu đãi dành riêng từ Van Orchids',
    headline: 'Chọn tầm chậu lan ưng ý, nhận mã ưu đãi cá nhân',
    subtitle: 'Chia sẻ tầm ngân sách và phong cách chậu bạn đang hướng tới. Chuyên viên của chúng tôi sẽ gửi riêng mã ưu đãi phù hợp nhất qua Zalo hoặc điện thoại.',
    heroImage: '/images/voucher/hero-orchid.jpg',
    tiers: [
      {
        id: 'tier_compact',
        title: 'Chậu tinh gọn để bàn',
        priceLabel: '1 – 1,8 triệu',
        amount: 1500000,
        orchidSummary: 'Hồ điệp 3–5 cành tuyển chọn, chậu sứ dáng gọn thanh lịch cho bàn làm việc hoặc quà tặng tinh tế.',
        img: '/images/voucher/tier-compact.jpg',
        active: true
      },
      {
        id: 'tier_family',
        title: 'Chậu thanh lịch & khai trương',
        priceLabel: '1,8 – 5 triệu',
        amount: 3000000,
        orchidSummary: 'Hồ điệp 7–12 cành phối màu hài hòa cùng cây lá phụ và chậu gốm nghệ thuật, nổi bật phòng khách và sảnh đón.',
        img: '/images/voucher/tier-family.jpg',
        active: true
      },
      {
        id: 'tier_vip',
        title: 'Chậu nghệ thuật VIP',
        priceLabel: '5 – 15 triệu',
        amount: 10000000,
        orchidSummary: 'Hồ điệp cao cấp 15–30 cành ghép lũa tự nhiên hoặc chậu lớn thiết kế riêng, sang trọng cho biệt thự và đối tác quan trọng.',
        img: '/images/voucher/tier-vip.jpg',
        active: true
      },
      {
        id: 'tier_corporate',
        title: 'Quà tặng doanh nghiệp & đặt số lượng',
        priceLabel: 'Từ 15 triệu trở lên',
        amount: 30000000,
        orchidSummary: 'Bộ chậu quà tặng thiết kế đồng bộ theo nhận diện doanh nghiệp, sự kiện lớn hoặc đặt định kỳ theo đợt.',
        img: '/images/voucher/tier-corporate.jpg',
        active: true
      }
    ]
  };

  const voucherBudgetPresets = defaultVoucherEventConfig.tiers.map(t => ({
    id: t.id,
    label: t.priceLabel,
    amount: t.amount
  }));

  function normalizeVoucherEventConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const tiersRaw = Array.isArray(src.tiers) ? src.tiers : defaultVoucherEventConfig.tiers;
    const tiers = tiersRaw
      .filter(t => t && typeof t === 'object')
      .map((t, idx) => ({
        id: String(t.id || ('tier_' + (idx + 1))).trim(),
        title: String(t.title || '').trim(),
        priceLabel: String(t.priceLabel || '').trim(),
        amount: Math.max(0, Math.round(Number(t.amount) || 0)),
        orchidSummary: String(t.orchidSummary || '').trim(),
        img: String(t.img || '').trim(),
        active: t.active !== false
      }))
      .filter(t => t.id && (t.title || t.priceLabel));

    return {
      brandName: String(src.brandName || defaultVoucherEventConfig.brandName).trim() || defaultVoucherEventConfig.brandName,
      eyebrow: String(src.eyebrow || defaultVoucherEventConfig.eyebrow).trim() || defaultVoucherEventConfig.eyebrow,
      headline: String(src.headline || defaultVoucherEventConfig.headline).trim() || defaultVoucherEventConfig.headline,
      subtitle: String(src.subtitle || defaultVoucherEventConfig.subtitle).trim() || defaultVoucherEventConfig.subtitle,
      heroImage: src.heroImage !== undefined ? String(src.heroImage || '').trim() : defaultVoucherEventConfig.heroImage,
      tiers: tiers.length ? tiers : defaultVoucherEventConfig.tiers.map(t => ({ ...t }))
    };
  }

  const defaultVoucherTypes = [
    {
      id: 'vc_khoi_dong',
      name: 'Voucher Khởi động',
      codePrefix: 'KD',
      customerGroups: ['individual'],
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 80000,
      discountMax: 100000,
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
      codePrefix: 'KL',
      customerGroups: ['individual'],
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 150000,
      discountMax: 300000,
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
      codePrefix: 'CTV',
      customerGroups: ['partner'],
      benefitLabel: 'Chiết khấu mỗi đợt',
      discountMin: 300000,
      discountMax: 1500000,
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
      codePrefix: 'VIP',
      customerGroups: ['individual', 'organization'],
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 500000,
      discountMax: 1500000,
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
      codePrefix: 'DN',
      customerGroups: ['organization'],
      benefitLabel: 'Giảm trực tiếp',
      discountMin: 500000,
      discountMax: 10000000,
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

  function formatBenefitSummary(type, override) {
    if (override && String(override).trim()) return String(override).trim();
    const label = (type && type.benefitLabel) || 'Giảm trực tiếp';
    const range = formatMoneyRange(type ? type.discountMin : null, type ? type.discountMax : null);
    const extra = type && type.extraNote ? ' (' + type.extraNote + ')' : '';
    return label + ' ' + range + extra;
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

  // Recommendation driven by desired order budget (and optional QR source tie-breaker),
  // never forcing customers to classify themselves.
  function suggestVoucherTypes(types, input) {
    const active = (Array.isArray(types) ? types : []).filter(t => t && t.active && !t.deletedAt);
    if (!active.length) return { recommended: null, candidates: [] };
    const desired = input && input.desiredAmount != null && Number.isFinite(Number(input.desiredAmount)) ? Number(input.desiredAmount) : null;
    const sourceId = input && input.sourceVoucherTypeId ? String(input.sourceVoucherTypeId) : '';

    const scored = active.map(type => {
      let score = 0;
      const reasons = [];
      const min = Number(type.minOrderAmount || 0);
      const max = type.maxOrderAmount == null ? null : Number(type.maxOrderAmount);
      let matchedAmount = false;

      if (desired != null && desired > 0) {
        if (desired >= min && (max == null || desired <= max)) {
          // Prefer the highest-tier range whose minimum matches the customer's budget
          score += 100 + Math.min(25, Math.round((min / Math.max(desired, 1)) * 25));
          matchedAmount = true;
          reasons.push('Khớp mức ngân sách ' + fmtVnd(desired) + ' đ');
        } else if (desired >= min && max != null && desired > max) {
          score += 55 + Math.min(20, Math.round((max / desired) * 20));
          reasons.push('Ngân sách vượt trần của hạng này');
        } else if (desired < min) {
          const ratio = min > 0 ? desired / min : 0;
          score += Math.round(ratio * 35);
          reasons.push('Cần đơn tối thiểu ' + fmtVnd(min) + ' đ');
        }
      }

      const matchedSource = !!(sourceId && type.id === sourceId);
      if (matchedSource) {
        score += 18;
        reasons.push('Khách quét từ QR loại này');
      }

      return {
        type,
        score,
        matchedAmount,
        matchedGroup: false,
        matchedSource,
        reason: reasons.join(' · ') || 'Hạng voucher đang áp dụng'
      };
    }).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.type.minOrderAmount || 0) - (a.type.minOrderAmount || 0);
    });

    return {
      recommended: scored[0] || null,
      candidates: scored
    };
  }

  return {
    voucherCustomerGroups,
    voucherCustomerGroupOrder,
    voucherRegistrationStatuses,
    voucherIssuedStatuses,
    defaultVoucherEventConfig,
    normalizeVoucherEventConfig,
    voucherBudgetPresets,
    defaultVoucherTypes,
    formatMoneyRange,
    formatBenefitSummary,
    formatOrderRange,
    effectiveVoucherStatus,
    normalizeSearchText,
    normalizeDigits,
    normalizeCode,
    matchesVoucherLookup,
    suggestVoucherTypes
  };
});
