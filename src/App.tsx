import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DAY,
  RULES,
  type CartLine,
  type Decision,
  type History,
  type Product,
  type Snapshot,
  decideNudge,
  describe,
  takeSnapshot,
  won,
} from "./nudge";

const START: Product[] = [
  { id: "sweat", name: "기본 맨투맨", price: 39000, stock: 12 },
  { id: "shoes", name: "러닝화", price: 89000, stock: 8 },
  { id: "bag", name: "에코백", price: 15000, stock: 20 },
];

type EventId = "drop" | "low" | "soldout";
const EVENTS: { id: EventId; label: string }[] = [
  { id: "drop", label: "맨투맨 3,000원 할인" },
  { id: "low", label: "러닝화 재고 2개로 줄어듦" },
  { id: "soldout", label: "에코백 품절" },
];
const AWAY: { label: string; ms: number }[] = [
  { label: "10분 뒤", ms: 10 * 60 * 1000 },
  { label: "하루 뒤", ms: DAY },
  { label: "3일 뒤", ms: 3 * DAY },
  { label: "20일 뒤", ms: 20 * DAY },
];

type Phase = "shop" | "away" | "paid";
type LogItem = { day: string; decision: Decision };

const T0 = Date.UTC(2026, 11, 1, 1); // 시연용 가상 시계의 시작

function dayLabel(now: number) {
  const d = (now - T0) / DAY;
  if (d < 1) return `첫날 +${Math.round(d * 24 * 60)}분`;
  return `${Math.floor(d) + 1}일째`;
}

export default function App() {
  const [catalog, setCatalog] = useState<Product[]>(START);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [history, setHistory] = useState<History>({});
  const [now, setNow] = useState(T0);
  const [phase, setPhase] = useState<Phase>("shop");
  const [events, setEvents] = useState<EventId[]>(["drop"]);
  const [awayMs, setAwayMs] = useState(DAY);
  const [nudge, setNudge] = useState<Decision | null>(null);
  const [log, setLog] = useState<LogItem[]>([]);
  const [paidTotal, setPaidTotal] = useState(0);

  const price = (id: string) => catalog.find((p) => p.id === id);
  const buyable = cart.filter((l) => (price(l.id)?.stock ?? 0) > 0);
  const total = buyable.reduce((s, l) => s + (price(l.id)?.price ?? 0) * l.qty, 0);
  const count = buyable.reduce((s, l) => s + l.qty, 0);

  const setQty = (id: string, d: number) => {
    const next = cart
      .map((l) => (l.id === id ? { ...l, qty: l.qty + d } : l))
      .filter((l) => l.qty > 0);
    if (d > 0 && !cart.some((l) => l.id === id)) next.push({ id, qty: 1 });
    setCart(next);
    // 장바구니가 바뀔 때마다 스냅숏을 저장한다 (실제로는 localStorage 나 회원 DB)
    setSnap(next.length ? takeSnapshot(next, catalog, now) : null);
  };

  const leave = () => {
    setNudge(null);
    setPhase("away");
  };

  const comeBack = () => {
    const nextCatalog = catalog.map((p) => {
      if (p.id === "sweat" && events.includes("drop")) return { ...p, price: Math.max(0, p.price - 3000) };
      if (p.id === "shoes" && events.includes("low")) return { ...p, stock: Math.min(p.stock, 2) };
      if (p.id === "bag" && events.includes("soldout")) return { ...p, stock: 0 };
      return p;
    });
    const t = now + awayMs;
    const d = decideNudge(snap, nextCatalog, history, t);
    setCatalog(nextCatalog);
    setNow(t);
    setNudge(d.show ? d : null);
    if (d.show) setHistory((h) => ({ ...h, lastShownAt: t }));
    setLog((l) => [{ day: dayLabel(t), decision: d }, ...l].slice(0, 6));
    // 알린 소식을 다음 방문에 되풀이하지 않도록, 보여 준 상태를 새 기준으로 삼는다
    if (d.show) setSnap(takeSnapshot(cart, nextCatalog, t));
    setEvents([]);
    setPhase("shop");
  };

  const close = () => {
    setNudge(null);
    setHistory((h) => ({ ...h, mutedUntil: now + RULES.muteAfterClose }));
  };

  const pay = () => {
    setPaidTotal(total);
    setCart([]);
    setSnap(null);
    setNudge(null);
    setPhase("paid");
  };

  const reset = () => {
    setCatalog(START);
    setCart([]);
    setSnap(null);
    setHistory({});
    setNow(T0);
    setNudge(null);
    setLog([]);
    setEvents(["drop"]);
    setPhase("shop");
  };

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <p className="text-sm font-medium text-muted-foreground">장바구니 리마인더 · 시연용 예시 쇼핑몰</p>
        <h1 className="text-2xl font-bold leading-tight sm:text-3xl">바뀐 게 있을 때만 말하는 장바구니</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          떠날 때 붙잡지 않습니다. 다시 왔을 때 그 사이 <strong className="text-foreground">가격이 내렸거나, 재고가 줄었거나, 품절된 것</strong>이
          있을 때만 한 줄로 알리고, 바로 결제로 이어 줍니다.
        </p>
      </header>

      <Tabs defaultValue="try" className="gap-4">
        <TabsList className="w-full">
          <TabsTrigger value="try">써 보기</TabsTrigger>
          <TabsTrigger value="attach">쇼핑몰에 붙이는 법</TabsTrigger>
        </TabsList>

        <TabsContent value="try" className="flex flex-col gap-4">
          <div className="flex items-center justify-between text-sm">
            <Badge variant="outline">가상 시계: {dayLabel(now)}</Badge>
            <Button variant="ghost" size="sm" onClick={reset}>
              처음부터
            </Button>
          </div>

          {phase === "shop" && nudge?.show && (
            <Alert className="border-primary">
              <AlertTitle>
                지난번 담아 둔 {snap?.lines.length ?? 0}개, 그 사이 바뀐 게 있어요
              </AlertTitle>
              <AlertDescription className="flex flex-col gap-3">
                <ul className="list-disc pl-4">
                  {nudge.changes.map((c) => (
                    <li key={c.kind + c.id}>{describe(c)}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={pay} disabled={count === 0}>
                    바로 결제 · {count}개 {won(total)}
                  </Button>
                  <Button variant="outline" onClick={close}>
                    닫기 (7일 동안 안 보기)
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {phase === "shop" && (
            <>
              <section className="grid gap-3 sm:grid-cols-3" aria-label="상품 (예시)">
                {catalog.map((p) => {
                  const inCart = cart.find((l) => l.id === p.id)?.qty ?? 0;
                  const soldout = p.stock === 0;
                  return (
                    <Card key={p.id} className="gap-2 py-4">
                      <CardHeader className="px-4">
                        <CardTitle className="text-base">{p.name}</CardTitle>
                        <CardDescription>
                          {won(p.price)} · {soldout ? "품절" : `재고 ${p.stock}개`}
                        </CardDescription>
                      </CardHeader>
                      <CardFooter className="gap-2 px-4">
                        {inCart > 0 ? (
                          <>
                            <Button size="sm" variant="outline" onClick={() => setQty(p.id, -1)} aria-label={`${p.name} 하나 빼기`}>
                              −
                            </Button>
                            <span className="min-w-6 text-center text-sm tabular-nums">{inCart}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setQty(p.id, 1)}
                              disabled={soldout || inCart >= p.stock}
                              aria-label={`${p.name} 하나 더`}
                            >
                              +
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" className="w-full" onClick={() => setQty(p.id, 1)} disabled={soldout}>
                            {soldout ? "품절" : "담기"}
                          </Button>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </section>

              <Card className="gap-3 py-4">
                <CardHeader className="px-4">
                  <CardTitle className="text-lg">장바구니</CardTitle>
                  <CardDescription>
                    {cart.length === 0 ? "비어 있어요. 상품을 담아 보세요." : `결제할 수 있는 ${count}개 · ${won(total)}`}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="flex flex-col gap-2 px-4 sm:flex-row">
                  <Button className="w-full sm:flex-1" onClick={pay} disabled={count === 0}>
                    결제하기
                  </Button>
                  <Button variant="outline" className="w-full sm:flex-1" onClick={leave} disabled={cart.length === 0}>
                    결제 안 하고 떠나기
                  </Button>
                </CardFooter>
              </Card>
            </>
          )}

          {phase === "away" && (
            <Card className="gap-4 py-5">
              <CardHeader className="px-5">
                <CardTitle className="text-lg">떠났습니다. 팝업은 띄우지 않았어요.</CardTitle>
                <CardDescription>
                  장바구니만 기억해 뒀습니다. 그동안 쇼핑몰에서 일어난 일과 다시 올 때를 고르세요 (시연용).
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 px-5">
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold">떠나 있는 동안 일어난 일</p>
                  <div className="flex flex-wrap gap-2">
                    {EVENTS.map((e) => {
                      const on = events.includes(e.id);
                      return (
                        <Button
                          key={e.id}
                          size="sm"
                          variant={on ? "default" : "outline"}
                          aria-pressed={on}
                          onClick={() => setEvents(on ? events.filter((x) => x !== e.id) : [...events, e.id])}
                        >
                          {on ? "✓ " : ""}
                          {e.label}
                        </Button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">아무것도 고르지 않으면 '바뀐 것 없음'이라 띠가 뜨지 않습니다.</p>
                </div>
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold">언제 다시 오나요</p>
                  <div className="flex flex-wrap gap-2">
                    {AWAY.map((a) => (
                      <Button
                        key={a.label}
                        size="sm"
                        variant={awayMs === a.ms ? "default" : "outline"}
                        aria-pressed={awayMs === a.ms}
                        onClick={() => setAwayMs(a.ms)}
                      >
                        {a.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardContent>
              <CardFooter className="px-5">
                <Button size="lg" className="w-full" onClick={comeBack}>
                  다시 방문하기
                </Button>
              </CardFooter>
            </Card>
          )}

          {phase === "paid" && (
            <Card className="gap-3 py-5">
              <CardHeader className="px-5">
                <CardTitle className="text-lg">결제 완료 (예시)</CardTitle>
                <CardDescription>{won(paidTotal)} · 실제 결제는 일어나지 않습니다. 품절 상품은 빼고 결제했습니다.</CardDescription>
              </CardHeader>
              <CardFooter className="px-5">
                <Button variant="outline" onClick={reset}>
                  처음부터 다시
                </Button>
              </CardFooter>
            </Card>
          )}

          <section className="flex flex-col gap-2" aria-labelledby="log-label">
            <h2 id="log-label" className="text-base font-semibold">
              방문할 때마다 띠를 띄울지 판단한 기록
            </h2>
            {log.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                상품을 담고 '결제 안 하고 떠나기' → '다시 방문하기'를 눌러 보세요. 같은 날 또 오거나, 닫은 뒤 7일 안에 오면 띄우지 않는 것도 확인할 수 있습니다.
              </p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {log.map((l, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <Badge variant={l.decision.show ? "default" : "secondary"}>{l.decision.show ? "띄움" : "안 띄움"}</Badge>
                    <span className="tabular-nums text-muted-foreground">{l.day}</span>
                    <span>{l.decision.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </TabsContent>

        <TabsContent value="attach" className="flex flex-col gap-4">
          <Card className="gap-3 py-5">
            <CardHeader className="px-5">
              <CardTitle className="text-lg">붙이는 데 필요한 것: 함수 두 개</CardTitle>
              <CardDescription>
                판단 로직은 화면과 떨어진 순수 함수(src/nudge.ts, 의존성 없음)라 어떤 쇼핑몰 프레임워크에도 옮길 수 있습니다. 띠 화면은 쇼핑몰의 기존 알림 영역을
                쓰면 됩니다.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
{`// 1. 장바구니가 바뀔 때
localStorage.cartSnap = JSON.stringify(
  takeSnapshot(cart, catalog, Date.now()));

// 2. 페이지를 열 때
const d = decideNudge(
  JSON.parse(localStorage.cartSnap ?? "null"),
  await fetchProducts(ids),   // 쇼핑몰의 상품 API
  JSON.parse(localStorage.cartNudge ?? "{}"),
  Date.now());
if (d.show) showBar(d.changes.map(describe));`}
              </pre>
            </CardContent>
          </Card>

          <Card className="gap-3 py-5">
            <CardHeader className="px-5">
              <CardTitle className="text-lg">귀찮게 하지 않는 규칙</CardTitle>
            </CardHeader>
            <CardContent className="px-5">
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">
                <li>떠나는 순간에는 팝업·확인창을 띄우지 않는다. 장바구니만 저장한다.</li>
                <li>떠난 뒤 바뀐 것(가격 내림 · 재고 {RULES.lowStock}개 이하 · 품절)이 없으면 아무것도 띄우지 않는다.</li>
                <li>같은 방문(30분 안)에는 띄우지 않고, 하루에 한 번까지만 띄운다.</li>
                <li>닫으면 7일 동안 쉰다. 14일이 지난 장바구니는 잊는다.</li>
                <li>한 번 알린 변화는 다시 알리지 않는다 (본 상태를 새 기준으로 저장).</li>
              </ul>
            </CardContent>
          </Card>

          <Card className="gap-3 py-5">
            <CardHeader className="px-5">
              <CardTitle className="text-lg">하지 않은 것</CardTitle>
            </CardHeader>
            <CardContent className="px-5 text-sm leading-relaxed">
              이메일·문자·앱 푸시 발송, 할인 쿠폰 발급, 로그인 사용자 간 기기 동기화는 만들지 않았습니다. 상품·가격·재고는 모두 예시 데이터이고, 시간은 가상
              시계로 흘려 보냅니다.
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Separator />
      <footer className="text-xs leading-relaxed text-muted-foreground">
        예시 쇼핑몰입니다. 결제·주문은 일어나지 않고, 입력한 내용은 어디에도 보내지 않습니다. 코드 MIT · 글 CC BY.
      </footer>
    </main>
  );
}
