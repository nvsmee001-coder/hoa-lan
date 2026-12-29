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

  const voucherBudgetPresets = [
    { id: '1m_1_8m', label: '1 – 1,8 triệu', amount: 1500000 },
    { id: '1_5m_3m', label: '1,5 – 3 triệu', amount: 2500000 },
    { id: '3m_5m', label: '3 – 5 triệu', amount: 4000000 },
    { id: '5m_15m', label: '5 – 15 triệu', amount: 10000000 },
    { id: '10m_100m', label: '10 – 100 triệu', amount: 30000000 },
    { id: 'over_100m', label: 'Trên 100 triệu', amount: 120000000 }
  ];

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
      description: 'Ưu đãi dành cho khách cá nhân, gia đình đặt chậu lan từ 1.500.000 đến 3.000.000 đ.',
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
      description: 'Chiết khấu dành cho cộng tác viên, đối tác và đại lý nhỏ nhập đơn từ 3.000.000 đến 15.000.000 đ mỗi đợt.',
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
      description: 'Ưu đãi cao cấp dành cho khách hàng VIP đặt đơn từ 5.000.000 đến 15.000.000 đ.',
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
      description: 'Ưu đãi dành cho tập thể và doanh nghiệp đặt quà tặng từ 10.000.000 đến 100.000.000 đ.',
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

  function suggestVoucherTypes(types, input) {
    const active = (Array.isArray(types) ? types : []).filter(t => t && t.active && !t.deletedAt);
    if (!active.length) return { recommended: null, candidates: [] };
    const desired = input && input.desiredAmount != null && Number.isFinite(Number(input.desiredAmount)) ? Number(input.desiredAmount) : null;
    const group = input && input.customerGroup ? String(input.customerGroup) : '';
    const sourceId = input && input.sourceVoucherTypeId ? String(input.sourceVoucherTypeId) : '';

    const scored = active.map(type => {
      let score = 0;
      const reasons = [];
      const min = Number(type.minOrderAmount || 0);
      const max = type.maxOrderAmount == null ? null : Number(type.maxOrderAmount);
      let matchedAmount = false;

      if (desired != null && desired > 0) {
        if (desired >= min && (max == null || desired <= max)) {
          score += 100;
          matchedAmount = true;
          reasons.push('Khớp mức ngân sách ' + fmtVnd(desired) + ' đ');
        } else if (desired >= min && max != null && desired > max) {
          // Higher than max of this tier; prefer tiers with higher max
          score += 55 + Math.min(20, Math.round((max / desired) * 20));
          reasons.push('Ngân sách vượt trần của hạng này');
        } else if (desired < min) {
          const ratio = min > 0 ? desired / min : 0;
          score += Math.round(ratio * 35);
          reasons.push('Cần đơn tối thiểu ' + fmtVnd(min) + ' đ');
        }
      }

      const groups = Array.isArray(type.customerGroups) ? type.customerGroups : [];
      const matchedGroup = !!(group && groups.includes(group));
      if (matchedGroup) {
        score += 30;
        reasons.push('Đúng nhóm ' + (voucherCustomerGroups[group] || group));
      }

      const matchedSource = !!(sourceId && type.id === sourceId);
      if (matchedSource) {
        score += 12;
        reasons.push('Khách quét từ QR loại này');
      }

      return {
        type,
        score,
        matchedAmount,
        matchedGroup,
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
