import {createHash,randomBytes} from 'node:crypto';
import {database,type Connection} from './db';
import {fail,clean,amount,imageUrl} from './errors';
import {validPhone} from './contact-validation';
import {recordAudit} from './audit';
import {referenceCatalogImage} from './catalog-media';
import {
  voucherCustomerGroups,
  voucherCustomerGroupOrder,
  voucherDiscountKinds,
  normalizeDiscountKind,
  effectiveVoucherStatus,
  formatBenefitSummary,
  formatBudgetRange,
  formatOrderRange,
  findNearestBudgetTier,
  suggestVoucherTypes,
  matchesVoucherLookup,
  hasValidLookupQuery,
  normalizeSearchText,
  normalizeDigits,
  normalizeCode,
  normalizeVoucherEventConfig,
  type VoucherCustomerGroup,
  type VoucherDiscountKind,
  type VoucherEventConfig,
  type VoucherShowcaseTier,
  type VoucherType,
  type VoucherRawStatus
} from './shared/vouchers.cjs';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCodePart(length = 6) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function validateCustomerGroup(value: unknown): VoucherCustomerGroup {
  if (value == null || value === '') return 'individual';
  const v = clean(value, 'Nhóm khách hàng', 30) as VoucherCustomerGroup;
  if (!Object.prototype.hasOwnProperty.call(voucherCustomerGroups, v)) fail('Nhóm khách hàng chưa hợp lệ.');
  return v;
}

function safeVoucherImage(raw: unknown): string {
  const s = clean(raw ?? '', 'Ảnh minh họa', 2000, false);
  if (!s) return '';
  if (/^\/images\/[a-zA-Z0-9._/-]+$/.test(s) && !s.includes('..')) return s;
  return imageUrl(s);
}

function percentValue(raw: unknown, label: string): number {
  const n = Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 100) fail(label + ' cần nằm trong khoảng 0 đến 100%.');
  return Math.round(n * 100) / 100;
}

function validateVoucherTypeInput(input: Record<string, unknown>, existing?: VoucherType): VoucherType {
  const id = clean(input.id, 'Mã loại voucher', 60);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,59}$/.test(id)) fail('Mã loại voucher chỉ dùng chữ, số, dấu gạch ngang hoặc gạch dưới (2–60 ký tự).');
  const name = clean(input.name, 'Tên loại voucher', 150);
  const programName = clean(input.programName ?? '', 'Tên chương trình', 160, false);
  const rawPrefix = clean(input.codePrefix ?? 'VO', 'Tiền tố mã cấp', 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!rawPrefix || rawPrefix.length < 1 || rawPrefix.length > 10) fail('Tiền tố mã cấp cần từ 1 đến 10 ký tự chữ/số không dấu.');
  const groupsRaw = Array.isArray(input.customerGroups) ? input.customerGroups : [];
  const customerGroups = Array.from(new Set(groupsRaw.map(g => validateCustomerGroup(g))));
  if (!customerGroups.length) fail('Chọn ít nhất một nhóm khách hàng áp dụng.');
  const rawKind = String(input.discountKind ?? existing?.discountKind ?? 'fixed').trim();
  if (!Object.prototype.hasOwnProperty.call(voucherDiscountKinds, rawKind)) fail('Hình thức ưu đãi chưa hợp lệ.');
  const discountKind = rawKind as VoucherDiscountKind;
  const defaultLabel = discountKind === 'percent' ? 'Giảm' : discountKind === 'combo' ? 'Ưu đãi combo' : 'Giảm trực tiếp';
  const benefitLabel = clean(input.benefitLabel ?? defaultLabel, 'Nhãn ưu đãi', 80);

  let discountMin = 0;
  let discountMax = 0;
  let percentMin = 0;
  let percentMax = 0;
  let maxDiscountAmount: number | null = null;
  let comboBenefit = '';

  if (discountKind === 'percent') {
    percentMin = percentValue(input.percentMin ?? 0, 'Mức giảm % tối thiểu');
    percentMax = percentValue(input.percentMax ?? percentMin, 'Mức giảm % tối đa');
    if (percentMin <= 0) fail('Mức giảm theo phần trăm cần lớn hơn 0%.');
    if (percentMax < percentMin) fail('Mức giảm % tối đa phải lớn hơn hoặc bằng mức tối thiểu.');
    maxDiscountAmount = input.maxDiscountAmount === '' || input.maxDiscountAmount == null ? null : amount(input.maxDiscountAmount, 'Mức giảm tối đa (đ)', 1000000000);
    if (maxDiscountAmount != null && maxDiscountAmount <= 0) maxDiscountAmount = null;
  } else if (discountKind === 'combo') {
    comboBenefit = clean(input.comboBenefit ?? '', 'Nội dung ưu đãi combo / quà tặng', 300);
    discountMin = amount(input.discountMin ?? 0, 'Giảm tiền mặt đi kèm tối thiểu', 1000000000);
    discountMax = amount(input.discountMax ?? discountMin, 'Giảm tiền mặt đi kèm tối đa', 1000000000);
    if (discountMax < discountMin) fail('Mức giảm tối đa phải lớn hơn hoặc bằng mức tối thiểu.');
  } else {
    discountMin = amount(input.discountMin ?? 0, 'Mức ưu đãi tối thiểu', 1000000000);
    discountMax = amount(input.discountMax ?? discountMin, 'Mức ưu đãi tối đa', 1000000000);
    if (discountMax < discountMin) fail('Mức ưu đãi tối đa phải lớn hơn hoặc bằng mức tối thiểu.');
  }

  const minOrderAmount = amount(input.minOrderAmount ?? 0, 'Giá trị đơn tối thiểu', 10000000000);
  const maxOrderAmount = input.maxOrderAmount === '' || input.maxOrderAmount == null ? null : amount(input.maxOrderAmount, 'Giá trị đơn tối đa', 10000000000);
  if (maxOrderAmount != null && maxOrderAmount < minOrderAmount) fail('Giá trị đơn tối đa phải lớn hơn hoặc bằng giá trị đơn tối thiểu.');
  const validDays = input.validDays === '' || input.validDays == null ? null : amount(input.validDays, 'Số ngày hiệu lực mặc định', 3650);
  if (validDays != null && validDays < 1) fail('Số ngày hiệu lực mặc định cần lớn hơn 0 (hoặc để trống).');
  const sortOrder = input.sortOrder === '' || input.sortOrder == null ? (existing?.sortOrder ?? 10) : amount(input.sortOrder, 'Thứ tự hiển thị', 9999);
  return {
    id,
    name,
    programName,
    codePrefix: rawPrefix,
    customerGroups,
    discountKind,
    benefitLabel,
    discountMin,
    discountMax,
    percentMin,
    percentMax,
    maxDiscountAmount,
    comboBenefit,
    extraNote: clean(input.extraNote ?? '', 'Ghi chú ưu đãi phụ', 200, false),
    minOrderAmount,
    maxOrderAmount,
    validDays,
    description: clean(input.description ?? '', 'Mô tả điều kiện áp dụng', 1000, false),
    active: input.active !== false,
    sortOrder
  };
}

function parseOptionalExpiresAt(raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  const s = clean(raw, 'Hạn sử dụng', 40);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(s);
  const iso = dateOnly ? s + 'T23:59:59+07:00' : s;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) fail('Ngày hết hạn chưa hợp lệ.');
  return new Date(ts).toISOString();
}

function serializeIssued(row: Record<string, any>) {
  const snap = (row.snapshot || {}) as Partial<VoucherType>;
  const discountKind = normalizeDiscountKind(snap.discountKind);
  const expiresAt = row.expires_at ? new Date(row.expires_at).toISOString() : null;
  const issuedAt = row.issued_at ? new Date(row.issued_at).toISOString() : new Date().toISOString();
  const usedAt = row.used_at ? new Date(row.used_at).toISOString() : null;
  const effectiveStatus = effectiveVoucherStatus({ status: row.status, expiresAt });
  return {
    id: row.id as string,
    code: row.code as string,
    voucherTypeId: row.voucher_type_id as string,
    voucherTypeName: (snap.name || row.voucher_type_id) as string,
    programName: (snap.programName || '') as string,
    discountKind,
    discountKindLabel: voucherDiscountKinds[discountKind],
    discountMin: snap.discountMin == null ? 0 : Number(snap.discountMin),
    discountMax: snap.discountMax == null ? 0 : Number(snap.discountMax),
    percentMin: snap.percentMin == null ? 0 : Number(snap.percentMin),
    percentMax: snap.percentMax == null ? 0 : Number(snap.percentMax),
    maxDiscountAmount: snap.maxDiscountAmount == null ? null : Number(snap.maxDiscountAmount),
    comboBenefit: (snap.comboBenefit || '') as string,
    extraNote: (snap.extraNote || '') as string,
    description: (snap.description || '') as string,
    registrationId: (row.registration_id || null) as string | null,
    status: row.status as VoucherRawStatus,
    effectiveStatus,
    customerGroup: row.customer_group as VoucherCustomerGroup,
    customerName: row.customer_name as string,
    customerPhone: row.customer_phone as string,
    customerOrg: (row.customer_org || '') as string,
    customerEmail: (row.customer_email || '') as string,
    desiredAmount: row.desired_amount == null ? null : Number(row.desired_amount),
    benefitOverride: (row.benefit_override || '') as string,
    benefitSummary: formatBenefitSummary(snap, row.benefit_override),
    orderRangeText: formatOrderRange(snap.minOrderAmount, snap.maxOrderAmount),
    minOrderAmount: snap.minOrderAmount == null ? 0 : Number(snap.minOrderAmount),
    maxOrderAmount: snap.maxOrderAmount == null ? null : Number(snap.maxOrderAmount),
    snapshot: snap,
    adminNote: (row.admin_note || '') as string,
    usedOrderCode: (row.used_order_code || '') as string,
    issuedAt,
    expiresAt,
    usedAt,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : issuedAt
  };
}

function serializeRegistration(
  row: Record<string, any>,
  types: VoucherType[],
  tiers: VoucherShowcaseTier[],
  issuedMap: Map<string, ReturnType<typeof serializeIssued>>,
  issuedByPhone: Map<string, ReturnType<typeof serializeIssued>[]>,
  regCountByPhone: Map<string, number>
) {
  const desiredAmount = row.desired_amount == null ? null : Number(row.desired_amount);
  const desiredMinAmount = row.desired_min_amount == null ? null : Number(row.desired_min_amount);
  const desiredMaxAmount = row.desired_max_amount == null ? null : Number(row.desired_max_amount);
  const suggestInput = desiredMinAmount != null
    ? { desiredAmount, desiredMinAmount, desiredMaxAmount, customerGroup: row.customer_group, sourceVoucherTypeId: row.source_voucher_type_id }
    : { desiredAmount, customerGroup: row.customer_group, sourceVoucherTypeId: row.source_voucher_type_id };
  const suggestion = suggestVoucherTypes(types, suggestInput);
  const isSinglePrice = desiredAmount != null && desiredAmount > 0 && (desiredMinAmount == null || desiredMinAmount === desiredMaxAmount);
  const nearest = isSinglePrice ? findNearestBudgetTier(tiers, desiredAmount) : null;
  const desiredRangeText = desiredMinAmount != null
    ? formatBudgetRange(desiredMinAmount, desiredMaxAmount, desiredAmount)
    : (desiredAmount != null ? formatBudgetRange(desiredAmount, desiredAmount) : '');
  const issued = row.issued_voucher_id ? issuedMap.get(row.issued_voucher_id) || null : null;
  const phoneKey = normalizeDigits(row.phone);
  const priorIssued = phoneKey ? (issuedByPhone.get(phoneKey) || []).filter(v => v.id !== row.issued_voucher_id) : [];
  const totalRegsForPhone = phoneKey ? (regCountByPhone.get(phoneKey) || 1) : 1;
  const matchedTypes = (suggestion.matched.length ? suggestion.matched : suggestion.candidates.slice(0, 2)).slice(0, 4).map(m => ({
    id: m.type.id,
    name: m.type.name,
    benefitSummary: formatBenefitSummary(m.type),
    orderRangeText: formatOrderRange(m.type.minOrderAmount, m.type.maxOrderAmount),
    reason: m.reason
  }));
  return {
    id: row.id as string,
    code: row.code as string,
    status: row.status as 'pending' | 'approved' | 'rejected',
    customerGroup: row.customer_group as VoucherCustomerGroup,
    name: row.name as string,
    phone: row.phone as string,
    organization: (row.organization || '') as string,
    email: (row.email || '') as string,
    desiredAmount,
    desiredMinAmount,
    desiredMaxAmount,
    desiredRangeText,
    nearestTier: nearest ? { id: nearest.tier.id, title: nearest.tier.title, priceLabel: nearest.tier.priceLabel, exact: nearest.exact, distance: nearest.distance } : null,
    budgetLabel: (row.budget_label || '') as string,
    note: (row.note || '') as string,
    sourceChannel: (row.source_channel || 'direct') as string,
    sourceVoucherTypeId: (row.source_voucher_type_id || '') as string,
    issuedVoucherId: (row.issued_voucher_id || null) as string | null,
    issuedVoucher: issued ? { id: issued.id, code: issued.code, voucherTypeName: issued.voucherTypeName, programName: issued.programName, discountKind: issued.discountKind, benefitSummary: issued.benefitSummary, orderRangeText: issued.orderRangeText, description: issued.description, effectiveStatus: issued.effectiveStatus, expiresAt: issued.expiresAt } : null,
    adminNote: (row.admin_note || '') as string,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
    suggestedTypeId: suggestion.recommended?.type.id || '',
    suggestedTypeName: suggestion.recommended?.type.name || '',
    suggestedReason: suggestion.recommended?.reason || '',
    suggestedOptions: matchedTypes,
    phoneHistory: {
      priorRegistrations: Math.max(0, totalRegsForPhone - 1),
      priorVouchers: priorIssued.slice(0, 5).map(v => ({
        id: v.id,
        code: v.code,
        voucherTypeName: v.voucherTypeName,
        effectiveStatus: v.effectiveStatus
      }))
    }
  };
}

async function loadTypes(c: Connection, includeDeleted = false): Promise<VoucherType[]> {
  const rows = (await c.query<{ data: VoucherType }>(includeDeleted ? 'SELECT data FROM voucher_types ORDER BY id' : "SELECT data FROM voucher_types WHERE NOT (data ? 'deletedAt') ORDER BY id")).rows;
  return rows.map(r => r.data).sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.id.localeCompare(b.id));
}

export async function publicVoucherEvent(typeId?: string) {
  const db = await database();
  const [types, sRow] = await Promise.all([
    loadTypes(db, false),
    db.query<{ data: Record<string, any> }>('SELECT data FROM settings WHERE id=1')
  ]);
  const s = sRow.rows[0]?.data || {};
  const activeTypes = types.filter(t => t.active);
  const highlighted = typeId ? activeTypes.find(t => t.id === typeId) || null : null;
  const eventConfig = normalizeVoucherEventConfig(s.voucherEvent);
  return {
    shop: {
      shopName: s.shopName || 'Van Orchids',
      shopLogo: s.shopLogo || '',
      tagline: s.tagline || '',
      phone: s.phone || '',
      zaloPhone: s.zaloPhone || '',
      contactHours: s.contactHours || ''
    },
    eventConfig: {
      ...eventConfig,
      tiers: eventConfig.tiers.filter(t => t.active)
    },
    hasInviteCard: Boolean(highlighted),
    sourceVoucherTypeId: highlighted?.id || ''
  };
}

export async function saveVoucherEventConfig(input: Record<string, unknown>): Promise<VoucherEventConfig> {
  const rawTiers = Array.isArray(input.tiers) ? input.tiers : [];
  if (!rawTiers.length || rawTiers.length > 12) fail('Cần từ 1 đến 12 cấp độ chậu lan hiển thị cho khách.');
  const seen = new Set<string>();
  const tiers = rawTiers.map((item, idx) => {
    if (!item || typeof item !== 'object') fail('Dữ liệu cấp độ chậu lan không hợp lệ.');
    const t = item as Record<string, unknown>;
    const id = clean(t.id || ('tier_' + (idx + 1)), 'Mã cấp độ', 60);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,59}$/.test(id)) fail('Mã cấp độ chỉ dùng chữ, số, gạch ngang hoặc gạch dưới.');
    if (seen.has(id)) fail('Mã cấp độ "' + id + '" bị trùng.');
    seen.add(id);
    const minAmount = amount(t.minAmount ?? t.amount ?? 0, 'Mức tiền gợi ý tối thiểu', 10000000000);
    const hasExplicitMax = t.maxAmount !== undefined;
    const maxAmount = t.maxAmount === '' || t.maxAmount === null
      ? null
      : hasExplicitMax
        ? amount(t.maxAmount, 'Mức tiền gợi ý tối đa', 10000000000)
        : (t.minAmount === undefined ? minAmount : null);
    if (maxAmount != null && maxAmount < minAmount) fail('Mức tiền gợi ý tối đa phải lớn hơn hoặc bằng mức tối thiểu.');
    const derivedAmount = maxAmount != null ? Math.round((minAmount + maxAmount) / 2) : minAmount;
    return {
      id,
      title: clean(t.title, 'Tên cấp độ chậu lan', 120),
      priceLabel: clean(t.priceLabel, 'Khoảng ngân sách hiển thị', 80),
      minAmount,
      maxAmount,
      amount: derivedAmount,
      orchidSummary: clean(t.orchidSummary ?? '', 'Mô tả loại lan khách nhận được', 400, false),
      img: safeVoucherImage(t.img),
      active: t.active !== false
    };
  });
  if (!tiers.some(t => t.active)) fail('Cần bật hiển thị ít nhất một cấp độ chậu lan.');
  const next: VoucherEventConfig = {
    brandName: clean(input.brandName ?? 'Van Orchids', 'Tên thương hiệu sự kiện', 80),
    eyebrow: clean(input.eyebrow ?? '', 'Dòng mở đầu', 120, false),
    headline: clean(input.headline ?? '', 'Tiêu đề chính', 160),
    subtitle: clean(input.subtitle ?? '', 'Lời giới thiệu ngắn', 500, false),
    heroImage: safeVoucherImage(input.heroImage),
    tiers
  };
  const db = await database();
  return db.transaction(async c => {
    const row = (await c.query<{ data: Record<string, any> }>('SELECT data FROM settings WHERE id=1 FOR UPDATE')).rows[0];
    const oldSettings = row.data || {};
    const before = normalizeVoucherEventConfig(oldSettings.voucherEvent);
    const nextLogo = input.shopLogo !== undefined ? safeVoucherImage(input.shopLogo) : (oldSettings.shopLogo || '');
    await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1', [JSON.stringify({ ...oldSettings, shopLogo: nextLogo, voucherEvent: next })]);
    for (const img of [nextLogo, next.heroImage, ...next.tiers.map(t => t.img)]) {
      if (img) await referenceCatalogImage(c, img);
    }
    await recordAudit(c, {
      entity: 'settings',
      id: 'voucher-event',
      name: 'Trang sự kiện voucher',
      operation: 'update',
      action: 'Cập nhật nội dung và cấp độ chậu lan trang /event/voucher',
      before,
      after: next
    });
    return next;
  });
}

export async function createVoucherRegistration(input: Record<string, unknown>) {
  const key = clean(input.idempotencyKey, 'Mã gửi đăng ký', 100);
  const customerGroup = validateCustomerGroup(input.customerGroup);
  const name = clean(input.name, 'Họ tên người liên hệ', 150);
  const phone = clean(input.phone, 'Số điện thoại', 30);
  if (!validPhone(phone)) fail('Số điện thoại cần có từ 8 đến 15 chữ số.');
  const organization = clean(input.organization ?? '', 'Tên đơn vị / công ty / cửa hàng', 200, false);
  const email = clean(input.email ?? '', 'Email', 254, false).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Email chưa hợp lệ.');
  const rawDesired = input.desiredAmount === '' || input.desiredAmount == null ? null : amount(input.desiredAmount, 'Ngân sách dự kiến', 10000000000);
  const hasMinInput = input.desiredMinAmount !== undefined && input.desiredMinAmount !== '' && input.desiredMinAmount !== null;
  const hasMaxInput = input.desiredMaxAmount !== undefined;
  let desiredMinAmount: number | null = hasMinInput ? amount(input.desiredMinAmount, 'Ngân sách dự kiến tối thiểu', 10000000000) : null;
  let desiredMaxAmount: number | null = input.desiredMaxAmount === '' || input.desiredMaxAmount == null ? null : amount(input.desiredMaxAmount, 'Ngân sách dự kiến tối đa', 10000000000);
  if (desiredMinAmount != null && desiredMaxAmount != null && desiredMaxAmount < desiredMinAmount) {
    fail('Ngân sách dự kiến tối đa phải lớn hơn hoặc bằng mức tối thiểu.');
  }
  let desiredAmount = rawDesired;
  if (desiredMinAmount != null && desiredAmount == null) {
    desiredAmount = desiredMaxAmount != null ? Math.round((desiredMinAmount + desiredMaxAmount) / 2) : desiredMinAmount;
  } else if (desiredAmount != null && desiredMinAmount == null && !hasMaxInput) {
    desiredMinAmount = desiredAmount;
    desiredMaxAmount = desiredAmount;
  }
  const budgetLabel = clean(input.budgetLabel ?? '', 'Mức nhu cầu', 120, false);
  if (desiredAmount == null && desiredMinAmount == null && !budgetLabel) fail('Hãy chọn mức nhu cầu dự kiến hoặc nhập số tiền mong muốn.');
  const note = clean(input.note ?? '', 'Ghi chú nhu cầu', 1000, false);
  const sourceChannel = clean(input.sourceChannel ?? 'direct', 'Nguồn QR', 80, false) || 'direct';
  const sourceVoucherTypeId = clean(input.sourceVoucherTypeId ?? '', 'Loại voucher nguồn', 60, false);

  const fingerprint = hash(JSON.stringify({ customerGroup, name, phone, organization, email, desiredAmount, desiredMinAmount, desiredMaxAmount, budgetLabel, note, sourceChannel, sourceVoucherTypeId }));
  const db = await database();
  return db.transaction(async c => {
    if (process.env.DATABASE_URL) await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['vreg:' + key]);
    const prev = await c.query<{ id: string; code: string; request_hash: string }>('SELECT id,code,request_hash FROM voucher_registrations WHERE idempotency_key=$1', [key]);
    if (prev.rows.length) {
      if (prev.rows[0].request_hash !== fingerprint) fail('Mã gửi đăng ký đã được dùng cho nội dung khác.', 409);
      return { id: prev.rows[0].id, code: prev.rows[0].code };
    }
    const id = randomBytes(12).toString('hex');
    const code = 'DK-' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + '-' + id.slice(0, 5).toUpperCase();
    await c.query(
      'INSERT INTO voucher_registrations(id,code,idempotency_key,request_hash,customer_group,name,phone,organization,email,desired_amount,desired_min_amount,desired_max_amount,budget_label,note,source_channel,source_voucher_type_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)',
      [id, code, key, fingerprint, customerGroup, name, phone, organization, email, desiredAmount, desiredMinAmount, desiredMaxAmount, budgetLabel, note, sourceChannel, sourceVoucherTypeId]
    );
    await recordAudit(c, {
      entity: 'voucher_registration',
      id,
      name: code,
      operation: 'create',
      action: 'Khách đăng ký nhận voucher qua sự kiện QR',
      actor: 'Khách hàng',
      after: { customerGroup, name, phone, organization, desiredAmount, desiredMinAmount, desiredMaxAmount, budgetLabel, sourceChannel, sourceVoucherTypeId }
    });
    return { id, code };
  });
}

export async function adminVoucherOverview(query: Record<string, string> = {}) {
  const db = await database();
  const [types, regRows, issuedRows, sRow] = await Promise.all([
    loadTypes(db, false),
    db.query<Record<string, any>>('SELECT * FROM voucher_registrations ORDER BY created_at DESC'),
    db.query<Record<string, any>>('SELECT * FROM vouchers_issued ORDER BY issued_at DESC'),
    db.query<{ data: Record<string, any> }>('SELECT data FROM settings WHERE id=1')
  ]);
  const eventConfig = normalizeVoucherEventConfig(sRow.rows[0]?.data?.voucherEvent);
  const shopLogo = (sRow.rows[0]?.data?.shopLogo || '') as string;
  const issued = issuedRows.rows.map(serializeIssued);
  const issuedMap = new Map(issued.map(v => [v.id, v]));
  const issuedByPhone = new Map<string, ReturnType<typeof serializeIssued>[]>();
  for (const v of issued) {
    const key = normalizeDigits(v.customerPhone);
    if (!key) continue;
    const list = issuedByPhone.get(key) || [];
    list.push(v);
    issuedByPhone.set(key, list);
  }
  const regCountByPhone = new Map<string, number>();
  for (const r of regRows.rows) {
    const key = normalizeDigits(r.phone);
    if (key) regCountByPhone.set(key, (regCountByPhone.get(key) || 0) + 1);
  }
  const registrations = regRows.rows.map(r => serializeRegistration(r, types, eventConfig.tiers, issuedMap, issuedByPhone, regCountByPhone));

  const regSearch = normalizeSearchText(query.regSearch || '');
  const regDigits = normalizeDigits(query.regSearch || '');
  const regStatus = query.regStatus || '';
  const regGroup = query.regGroup || '';

  const filteredRegistrations = registrations.filter(r => {
    if (regStatus && regStatus !== 'all' && r.status !== regStatus) return false;
    if (regGroup && r.customerGroup !== regGroup) return false;
    if (!regSearch && !regDigits) return true;
    const textHit = regSearch && normalizeSearchText([r.code, r.name, r.organization, r.email, r.sourceChannel, r.budgetLabel, r.note].join(' ')).includes(regSearch);
    const phoneHit = regDigits.length >= 3 && normalizeDigits(r.phone).includes(regDigits);
    return !!(textHit || phoneHit);
  }).slice(0, 200);

  const issuedSearch = query.issuedSearch || '';
  const issuedStatus = query.issuedStatus || 'all';
  const filteredIssued = issued.filter(v => matchesVoucherLookup(v, issuedSearch, issuedStatus)).slice(0, 200);

  const counts = {
    types: types.length,
    activeTypes: types.filter(t => t.active).length,
    pendingRegistrations: registrations.filter(r => r.status === 'pending').length,
    approvedRegistrations: registrations.filter(r => r.status === 'approved').length,
    totalRegistrations: registrations.length,
    unusedVouchers: issued.filter(v => v.effectiveStatus === 'unused').length,
    usedVouchers: issued.filter(v => v.effectiveStatus === 'used').length,
    expiredVouchers: issued.filter(v => v.effectiveStatus === 'expired').length,
    totalIssued: issued.length
  };

  return {
    types,
    eventConfig,
    shopLogo,
    registrations: filteredRegistrations,
    issued: filteredIssued,
    counts
  };
}

export async function saveVoucherType(input: Record<string, unknown>) {
  const db = await database();
  return db.transaction(async c => {
    const id = clean(input.id, 'Mã loại voucher', 60);
    const prevRow = (await c.query<{ data: VoucherType }>('SELECT data FROM voucher_types WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (prevRow?.data?.deletedAt) fail('Mã loại voucher này đã bị xóa trước đó. Hãy chọn mã mới.');
    const next = validateVoucherTypeInput(input, prevRow?.data);
    await c.query(
      'INSERT INTO voucher_types(id,data,updated_at) VALUES($1,$2::jsonb,now()) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data,updated_at=now()',
      [next.id, JSON.stringify(next)]
    );
    await recordAudit(c, {
      entity: 'voucher_type',
      id: next.id,
      name: next.name,
      operation: prevRow ? 'update' : 'create',
      action: prevRow ? 'Cập nhật loại voucher' : 'Tạo loại voucher mới',
      before: prevRow?.data || {},
      after: next
    });
    return next;
  });
}

export async function deleteVoucherType(idInput: unknown) {
  const id = clean(idInput, 'Mã loại voucher', 60);
  const db = await database();
  return db.transaction(async c => {
    const prevRow = (await c.query<{ data: VoucherType }>('SELECT data FROM voucher_types WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!prevRow || prevRow.data.deletedAt) fail('Không tìm thấy loại voucher cần xóa.', 404);
    const usedCount = Number((await c.query<{ c: string }>('SELECT count(*)::text AS c FROM vouchers_issued WHERE voucher_type_id=$1', [id])).rows[0].c);
    if (usedCount > 0) {
      const archived = { ...prevRow.data, active: false, deletedAt: new Date().toISOString() };
      await c.query('UPDATE voucher_types SET data=$2::jsonb,updated_at=now() WHERE id=$1', [id, JSON.stringify(archived)]);
      await recordAudit(c, { entity: 'voucher_type', id, name: prevRow.data.name, operation: 'delete', action: 'Xóa loại voucher (đã có mã cấp, giữ lịch sử đối chiếu)', before: prevRow.data, after: {} });
    } else {
      await c.query('DELETE FROM voucher_types WHERE id=$1', [id]);
      await recordAudit(c, { entity: 'voucher_type', id, name: prevRow.data.name, operation: 'delete', action: 'Xóa loại voucher', before: prevRow.data, after: {} });
    }
    return { deleted: id };
  });
}

async function generateUniqueVoucherCode(c: Connection, prefix: string, customCode?: string) {
  if (customCode) {
    const normalized = customCode.trim().toUpperCase().replace(/\s+/g, '-');
    if (!/^[A-Z0-9-]{4,32}$/.test(normalized)) fail('Mã voucher tùy chỉnh chỉ dùng chữ in hoa, số và dấu gạch ngang (4–32 ký tự).');
    const exists = await c.query('SELECT id FROM vouchers_issued WHERE upper(code)=$1', [normalized]);
    if (exists.rows.length) fail('Mã voucher "' + normalized + '" đã tồn tại. Hãy nhập mã khác hoặc để trống để tự sinh.', 409);
    return normalized;
  }
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `VO-${prefix}-${randomCodePart(6)}`;
    const exists = await c.query('SELECT id FROM vouchers_issued WHERE upper(code)=$1', [candidate]);
    if (!exists.rows.length) return candidate;
  }
  fail('Không tạo được mã voucher duy nhất. Hãy thử lại.', 500);
}

export async function issueVoucher(input: Record<string, unknown>) {
  const voucherTypeId = clean(input.voucherTypeId, 'Loại voucher', 60);
  const registrationId = clean(input.registrationId ?? '', 'Mã đăng ký', 60, false) || null;
  const benefitOverride = clean(input.benefitOverride ?? '', 'Mức ưu đãi cụ thể', 160, false);
  const adminNote = clean(input.adminNote ?? '', 'Ghi chú quản trị', 1000, false);
  const customCode = clean(input.customCode ?? '', 'Mã voucher tùy chỉnh', 32, false);
  const explicitExpires = input.expiresAt !== undefined ? parseOptionalExpiresAt(input.expiresAt) : undefined;

  const db = await database();
  return db.transaction(async c => {
    const typeRow = (await c.query<{ data: VoucherType }>('SELECT data FROM voucher_types WHERE id=$1 FOR SHARE', [voucherTypeId])).rows[0];
    if (!typeRow || typeRow.data.deletedAt) fail('Loại voucher không tồn tại hoặc đã bị xóa.', 404);
    const vType = typeRow.data;

    let customerGroup: VoucherCustomerGroup;
    let customerName: string;
    let customerPhone: string;
    let customerOrg: string;
    let customerEmail: string;
    let desiredAmount: number | null;

    if (registrationId) {
      const regRow = (await c.query<Record<string, any>>('SELECT * FROM voucher_registrations WHERE id=$1 FOR UPDATE', [registrationId])).rows[0];
      if (!regRow) fail('Không tìm thấy đăng ký nhận voucher.', 404);
      if (regRow.status === 'approved' && regRow.issued_voucher_id) fail('Đăng ký này đã được cấp mã voucher trước đó.', 409);
      customerGroup = regRow.customer_group;
      customerName = regRow.name;
      customerPhone = regRow.phone;
      customerOrg = regRow.organization || '';
      customerEmail = regRow.email || '';
      desiredAmount = regRow.desired_amount == null ? null : Number(regRow.desired_amount);
    } else {
      customerGroup = validateCustomerGroup(input.customerGroup || 'individual');
      customerName = clean(input.customerName, 'Tên khách hàng', 150);
      customerPhone = clean(input.customerPhone, 'Số điện thoại', 30);
      if (!validPhone(customerPhone)) fail('Số điện thoại cần có từ 8 đến 15 chữ số.');
      customerOrg = clean(input.customerOrg ?? '', 'Đơn vị / công ty', 200, false);
      customerEmail = clean(input.customerEmail ?? '', 'Email', 254, false).toLowerCase();
      if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) fail('Email chưa hợp lệ.');
      desiredAmount = input.desiredAmount === '' || input.desiredAmount == null ? null : amount(input.desiredAmount, 'Ngân sách dự kiến', 10000000000);
    }

    const expiresAt = explicitExpires !== undefined
      ? explicitExpires
      : vType.validDays
        ? new Date(Date.now() + vType.validDays * 86400000).toISOString()
        : null;

    const id = randomBytes(12).toString('hex');
    const code = await generateUniqueVoucherCode(c, vType.codePrefix || 'VO', customCode);
    const snapshot = {
      id: vType.id,
      name: vType.name,
      programName: vType.programName || '',
      codePrefix: vType.codePrefix,
      discountKind: normalizeDiscountKind(vType.discountKind),
      benefitLabel: vType.benefitLabel,
      discountMin: vType.discountMin,
      discountMax: vType.discountMax,
      percentMin: vType.percentMin ?? 0,
      percentMax: vType.percentMax ?? 0,
      maxDiscountAmount: vType.maxDiscountAmount ?? null,
      comboBenefit: vType.comboBenefit || '',
      extraNote: vType.extraNote,
      minOrderAmount: vType.minOrderAmount,
      maxOrderAmount: vType.maxOrderAmount,
      description: vType.description
    };

    const inserted = (await c.query<Record<string, any>>(
      'INSERT INTO vouchers_issued(id,code,voucher_type_id,registration_id,status,customer_group,customer_name,customer_phone,customer_org,customer_email,desired_amount,benefit_override,snapshot,admin_note,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15) RETURNING *',
      [id, code, vType.id, registrationId, 'unused', customerGroup, customerName, customerPhone, customerOrg, customerEmail, desiredAmount, benefitOverride, JSON.stringify(snapshot), adminNote, expiresAt]
    )).rows[0];

    if (registrationId) {
      await c.query("UPDATE voucher_registrations SET status='approved',issued_voucher_id=$2,admin_note=$3,updated_at=now() WHERE id=$1", [registrationId, id, adminNote]);
    }

    await recordAudit(c, {
      entity: 'voucher_issued',
      id,
      name: code,
      operation: 'create',
      action: registrationId ? 'Duyệt đăng ký và cấp mã voucher cho khách' : 'Cấp trực tiếp mã voucher cho khách',
      after: { code, voucherTypeId: vType.id, voucherTypeName: vType.name, customerName, customerPhone, customerOrg, benefitOverride, expiresAt, registrationId }
    });

    return serializeIssued(inserted);
  });
}

export async function rejectVoucherRegistration(idInput: string, input: Record<string, unknown>) {
  const id = clean(idInput, 'Mã đăng ký', 60);
  const adminNote = clean(input.adminNote ?? '', 'Ghi chú từ chối', 1000, false);
  const db = await database();
  return db.transaction(async c => {
    const prev = (await c.query<Record<string, any>>('SELECT * FROM voucher_registrations WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!prev) fail('Không tìm thấy đăng ký nhận voucher.', 404);
    if (prev.status === 'approved') fail('Đăng ký đã được cấp mã voucher, không thể chuyển sang từ chối.', 409);
    await c.query("UPDATE voucher_registrations SET status='rejected',admin_note=$2,updated_at=now() WHERE id=$1", [id, adminNote]);
    await recordAudit(c, {
      entity: 'voucher_registration',
      id,
      name: prev.code,
      operation: 'update',
      action: 'Từ chối đăng ký nhận voucher',
      before: { status: prev.status, adminNote: prev.admin_note },
      after: { status: 'rejected', adminNote }
    });
    return { id, status: 'rejected' as const };
  });
}

export async function updateIssuedVoucher(idInput: string, input: Record<string, unknown>) {
  const id = clean(idInput, 'Mã voucher đã cấp', 60);
  const db = await database();
  return db.transaction(async c => {
    const prev = (await c.query<Record<string, any>>('SELECT * FROM vouchers_issued WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!prev) fail('Không tìm thấy mã voucher đã cấp.', 404);
    const nextStatus = input.status ? (clean(input.status, 'Trạng thái voucher', 20) as VoucherRawStatus) : (prev.status as VoucherRawStatus);
    if (!['unused', 'used', 'revoked'].includes(nextStatus)) fail('Trạng thái voucher không hợp lệ.');
    const customerName = input.customerName !== undefined ? clean(input.customerName, 'Tên khách hàng', 150) : prev.customer_name;
    const customerPhone = input.customerPhone !== undefined ? clean(input.customerPhone, 'Số điện thoại', 30) : prev.customer_phone;
    if (!validPhone(customerPhone)) fail('Số điện thoại cần có từ 8 đến 15 chữ số.');
    const customerOrg = input.customerOrg !== undefined ? clean(input.customerOrg ?? '', 'Đơn vị / công ty', 200, false) : prev.customer_org;
    const customerEmail = input.customerEmail !== undefined ? clean(input.customerEmail ?? '', 'Email', 254, false).toLowerCase() : prev.customer_email;
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) fail('Email chưa hợp lệ.');
    const adminNote = input.adminNote !== undefined ? clean(input.adminNote ?? '', 'Ghi chú quản trị', 1000, false) : prev.admin_note;
    const usedOrderCode = input.usedOrderCode !== undefined ? clean(input.usedOrderCode ?? '', 'Mã đơn áp dụng', 80, false) : prev.used_order_code;
    const benefitOverride = input.benefitOverride !== undefined ? clean(input.benefitOverride ?? '', 'Mức ưu đãi cụ thể', 160, false) : prev.benefit_override;
    const expiresAt = input.expiresAt !== undefined ? parseOptionalExpiresAt(input.expiresAt) : (prev.expires_at ? new Date(prev.expires_at).toISOString() : null);
    const usedAt = nextStatus === 'used' ? (prev.used_at ? new Date(prev.used_at).toISOString() : new Date().toISOString()) : null;

    const updated = (await c.query<Record<string, any>>(
      'UPDATE vouchers_issued SET status=$2,customer_name=$3,customer_phone=$4,customer_org=$5,customer_email=$6,admin_note=$7,used_order_code=$8,benefit_override=$9,expires_at=$10,used_at=$11,updated_at=now() WHERE id=$1 RETURNING *',
      [id, nextStatus, customerName, customerPhone, customerOrg, customerEmail, adminNote, usedOrderCode, benefitOverride, expiresAt, usedAt]
    )).rows[0];

    await recordAudit(c, {
      entity: 'voucher_issued',
      id,
      name: prev.code,
      operation: 'update',
      action: nextStatus === 'used' ? 'Đánh dấu voucher đã sử dụng' : nextStatus === 'revoked' ? 'Thu hồi hiệu lực voucher' : 'Cập nhật thông tin voucher đã cấp',
      before: { status: prev.status, customerName: prev.customer_name, customerPhone: prev.customer_phone, customerOrg: prev.customer_org, customerEmail: prev.customer_email, usedOrderCode: prev.used_order_code, expiresAt: prev.expires_at, adminNote: prev.admin_note, benefitOverride: prev.benefit_override },
      after: { status: nextStatus, customerName, customerPhone, customerOrg, customerEmail, usedOrderCode, expiresAt, adminNote, benefitOverride }
    });
    return serializeIssued(updated);
  });
}

export async function lookupVouchers(query: Record<string, string> = {}) {
  const db = await database();
  const rows = (await db.query<Record<string, any>>('SELECT * FROM vouchers_issued ORDER BY issued_at DESC')).rows;
  const all = rows.map(serializeIssued);
  const q = query.q || '';
  const status = query.status || 'all';
  const counts = {
    all: all.length,
    unused: all.filter(v => v.effectiveStatus === 'unused').length,
    used: all.filter(v => v.effectiveStatus === 'used').length,
    expired: all.filter(v => v.effectiveStatus === 'expired').length
  };
  if (!hasValidLookupQuery(q)) {
    return { items: [], total: 0, queryRequired: true, minQueryLength: 3, counts };
  }
  const matched = all.filter(v => matchesVoucherLookup(v, q, status));
  const items = matched.slice(0, 25).map(v => ({
    code: v.code,
    voucherTypeId: v.voucherTypeId,
    voucherTypeName: v.voucherTypeName,
    programName: v.programName,
    discountKind: v.discountKind,
    discountKindLabel: v.discountKindLabel,
    discountMin: v.discountMin,
    discountMax: v.discountMax,
    percentMin: v.percentMin,
    percentMax: v.percentMax,
    maxDiscountAmount: v.maxDiscountAmount,
    comboBenefit: v.comboBenefit,
    extraNote: v.extraNote,
    description: v.description,
    benefitSummary: v.benefitSummary,
    orderRangeText: v.orderRangeText,
    minOrderAmount: v.minOrderAmount,
    maxOrderAmount: v.maxOrderAmount,
    customerName: v.customerName,
    customerPhone: v.customerPhone,
    customerOrg: v.customerOrg,
    effectiveStatus: v.effectiveStatus,
    issuedAt: v.issuedAt,
    expiresAt: v.expiresAt,
    usedAt: v.usedAt,
    usedOrderCode: v.usedOrderCode
  }));
  return {
    items,
    total: matched.length,
    truncated: matched.length > items.length,
    queryRequired: false,
    minQueryLength: 3,
    counts
  };
}

export { voucherCustomerGroups, voucherCustomerGroupOrder, normalizeCode };
