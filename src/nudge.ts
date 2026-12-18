// 쇼핑몰에 붙일 때 가져가는 부분은 이 파일 하나입니다. React·화면과 상관없는 순수 함수입니다.
// 1) 장바구니가 바뀔 때마다 takeSnapshot() 결과를 저장하고
// 2) 다시 방문했을 때 decideNudge(저장한 스냅숏, 지금 상품 정보, 표시 기록, 지금 시각) 를 부르면
//    띠를 띄울지, 띄운다면 무엇을 말할지 돌려줍니다.

export type Product = { id: string; name: string; price: number; stock: number };
export type CartLine = { id: string; qty: number };

export type Snapshot = {
  savedAt: number;
  lines: { id: string; name: string; qty: number; price: number; stock: number }[];
};

export type History = {
  /** 마지막으로 띠를 보여 준 시각 */
  lastShownAt?: number;
  /** 사용자가 닫은 뒤 이 시각까지는 띄우지 않는다 */
  mutedUntil?: number;
};

export type Change =
  | { kind: "price"; id: string; name: string; before: number; after: number }
  | { kind: "low"; id: string; name: string; stock: number }
  | { kind: "soldout"; id: string; name: string };

export type Decision =
  | { show: true; changes: Change[]; reason: string }
  | { show: false; reason: string };

export const DAY = 24 * 60 * 60 * 1000;
export const RULES = {
  /** 이만큼 지나야 '다시 방문'으로 본다. 같은 방문 안에서는 띄우지 않는다. */
  minAway: 30 * 60 * 1000,
  /** 하루에 한 번까지 */
  perDay: DAY,
  /** 닫으면 7일 동안 안 띄운다 */
  muteAfterClose: 7 * DAY,
  /** 남은 재고가 이 수 이하면 알린다 */
  lowStock: 3,
  /** 이 기간이 지난 스냅숏은 버린다 */
  maxAge: 14 * DAY,
};

export function takeSnapshot(cart: CartLine[], catalog: Product[], now: number): Snapshot {
  return {
    savedAt: now,
    lines: cart.flatMap((l) => {
      const p = catalog.find((x) => x.id === l.id);
      return p ? [{ id: p.id, name: p.name, qty: l.qty, price: p.price, stock: p.stock }] : [];
    }),
  };
}

export function diff(snap: Snapshot, catalog: Product[]): Change[] {
  const out: Change[] = [];
  for (const s of snap.lines) {
    const p = catalog.find((x) => x.id === s.id);
    if (!p || p.stock === 0) {
      out.push({ kind: "soldout", id: s.id, name: s.name });
      continue;
    }
    if (p.price < s.price) out.push({ kind: "price", id: s.id, name: s.name, before: s.price, after: p.price });
    if (p.stock <= RULES.lowStock && s.stock > RULES.lowStock)
      out.push({ kind: "low", id: s.id, name: s.name, stock: p.stock });
  }
  // 사용자에게 이로운 순서: 가격 내림 → 재고 적음 → 품절
  const order = { price: 0, low: 1, soldout: 2 } as const;
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

export function decideNudge(
  snap: Snapshot | null,
  catalog: Product[],
  history: History,
  now: number,
): Decision {
  if (!snap || snap.lines.length === 0) return { show: false, reason: "담아 둔 상품이 없음" };
  if (now - snap.savedAt > RULES.maxAge) return { show: false, reason: "14일이 지나 오래된 장바구니로 봄" };
  if (now - snap.savedAt < RULES.minAway) return { show: false, reason: "같은 방문 중 (30분 안)" };
  if (history.mutedUntil && now < history.mutedUntil)
    return { show: false, reason: "사용자가 닫아서 7일 동안 쉼" };
  if (history.lastShownAt && now - history.lastShownAt < RULES.perDay)
    return { show: false, reason: "오늘 이미 한 번 보여 줌" };
  const changes = diff(snap, catalog);
  if (changes.length === 0) return { show: false, reason: "떠난 뒤 바뀐 것이 없음 — 같은 말을 되풀이하지 않음" };
  return { show: true, changes, reason: `바뀐 것 ${changes.length}개` };
}

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export function describe(c: Change): string {
  if (c.kind === "price") return `${c.name} ${won(c.before - c.after)} 내렸어요 (${won(c.after)})`;
  if (c.kind === "low") return `${c.name} ${c.stock}개 남았어요`;
  return `${c.name} 품절됐어요 — 나머지만 결제할 수 있어요`;
}
