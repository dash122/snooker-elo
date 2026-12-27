"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Chip, ChipGroup, EmptyState, InlineNotice, SectionLabel, Skeleton, Surface } from "../components/ui/Primitives";
import { useLocale, useT } from "../components/I18nProvider";
import { msg } from "../../lib/i18n/translate";
import type { Dashboard, LookingDto, PoolDto, QueueDto, SessionDto } from "../../lib/play/dashboard";
import type { WhyKey } from "../../lib/play/fit";
import type { HandicapSettings, PastMatch } from "../../lib/handicap";
import { marketplace } from "../../lib/play/marketplace";
import { isUrgent, touchesDay } from "../../lib/play/window";
import { Avatar, AvatarStack, BadgesProvider, type BadgePerson } from "./Avatars";
import PlayBanner from "./PlayBanner";
import { Icon } from "./SheetParts";
import Composer, { type ComposerInit, type Created } from "./Composer";
import ResultSheet from "./ResultSheet";
import SessionCard from "./SessionCard";
import SessionSheet from "./SessionSheet";
import VenueSheet from "./VenueSheet";
import DayStrip from "./DayStrip";
import { clock, dayLabel, range, sessionDay, venueName } from "./format";
import { boardShareText, whatsappUrl } from "./share";
import { usePlayBoard } from "./usePlay";

import { trackEvent } from "../../lib/analytics-events";

type Person = BadgePerson & { name: string; rating: number };
export type PlayBoardProps = {
  ownPlayerId: string | null | undefined;
  players: Person[];
  matches: PastMatch[];
  settings: HandicapSettings;
  /** A session id from a shared link (`?tab=play&session=…`); opened once the board has it. */
  focusSessionId?: string | null;
  onFocusConsumed?: () => void;
  /** A player the member tapped 約戰 on elsewhere: opens the composer with them invited. */
  target?: { playerId: string } | null;
  onTargetConsumed?: () => void;
  onActivity?: () => void;
  onResultRecorded?: () => void;
  onSignIn?: () => void;
};

const WHY: Record<WhyKey, string> = {
  similarLevel: msg("水平相近"), handicapBridge: msg("可以讓分對戰"), sharedVenue: msg("有共同場地"), timeOverlap: msg("時間重疊多"), bothNonSmoking: msg("同樣要求無煙"), sameVibe: msg("氣氛相近"),
};

function QueueItem({ item, board, onOpen }: { item: Exclude<QueueDto, { kind: "want" }>; board: Dashboard; onOpen: (id: string) => void }) {
  const t = useT();
  const locale = useLocale();
  const s = item.session;
  const others = s.members.map((m) => m.player).filter((p) => p.id !== board.viewerId);
  const host = others.find((p) => p.id === s.createdBy);
  const kicker = item.kind === "record" ? t("記錄賽果") : item.kind === "invite" ? (host ? t("{name} 邀請你", { name: host.name }) : t("有人邀請你")) : null;
  return (
    <li><button type="button" className="play-queue" onClick={() => onOpen(s.id)}>
      <AvatarStack players={others.slice(0, 2)} more={Math.max(0, others.length - 2)} />
      <span className="play-queue-body">{kicker && <small>{kicker}</small>}<b>{venueName(board.venues, s.venueId, t)}</b><span>{sessionDay(s.startAt, board.tz, locale)} {range(s, board.tz, t)}</span></span>
      <span className="play-session-open">{item.kind === "record" ? t("記錄") : item.kind === "invite" ? t("回覆") : t("查看")}<Icon name="chevron" /></span>
    </button></li>
  );
}

function LookingCard({ item, board, onPropose, onEdit, onCancel, busy }: { item: LookingDto & { own?: boolean; quiet?: boolean }; board: Dashboard; onPropose: (item: LookingDto) => void; onEdit: (id: string) => void; onCancel: (id: string) => void; busy: boolean }) {
  const t = useT();
  const where = item.venueScope === "city" ? t("整個城市") : item.venueIds.map((id) => venueName(board.venues, id, t)).join("、");
  return (
    <Surface as="li" tone="raised" className="play-card play-looking">
      <span className="play-avatar-lg" aria-hidden="true"><Avatar player={item.player} /></span>
      <span className="play-card-body">
        <span className="play-card-title">{item.player.name} <small>{Math.round(item.player.rating)}</small></span>
        <span className="play-looking-when"><b>{range(item, board.tz, t)}</b> · {item.kind === "wants" ? t("想打球") : item.strength === "likely" ? t("很可能有空") : t("或許有空")}</span>
        <span className="play-card-people">{where}{item.note ? ` · 「${item.note}」` : ""}</span>
        {(item.own || item.why.length > 0) && <span className="play-card-meta">{item.own && <Chip tone="accent">{item.quiet ? t("只限自己查看") : t("你發佈的時間")}</Chip>}{item.why.map((k) => <Chip key={k}>{t(WHY[k])}</Chip>)}</span>}
      </span>
      {item.own ? <span className="play-own-actions"><Button type="button" variant="secondary" disabled={busy} onClick={() => onEdit(item.id)}>{t("修改")}</Button><Button type="button" variant="quiet" className="play-danger" loading={busy} onClick={() => onCancel(item.id)}>{t("移除")}</Button></span> : <Button type="button" variant="secondary" aria-label={t("邀請 {name}", { name: item.player.name })} onClick={() => onPropose(item)}>{t("邀請對方")}</Button>}
    </Surface>
  );
}

function PoolCard({ pool, board, viewer, onStart }: { pool: PoolDto; board: Dashboard; viewer: { id: string; name: string }; onStart: (pool: PoolDto) => void }) {
  const t = useT();
  // The count includes the viewer when they are part of the group, but the server never names them.
  const includesViewer = pool.count > pool.named.length + pool.hiddenCount;
  return (
    <Surface as="li" className="play-card play-pool">
      <span className="play-card-body">
        <AvatarStack players={includesViewer ? [viewer, ...pool.named] : pool.named} more={pool.hiddenCount} />
        <span className="play-card-title">{t("{count} 位球友可以開打", { count: pool.count })}</span>
        <span className="play-card-people">{range(pool.window, board.tz, t)}{pool.named.length ? ` · ${pool.named.map((p) => p.name).join("、")}` : ""}{pool.hiddenCount > 0 ? t(" 另有 {n} 位未公開", { n: pool.hiddenCount }) : ""}</span>
      </span>
      <Button type="button" variant="featured" onClick={() => onStart(pool)}>{t("開檯")}</Button>
    </Surface>
  );
}

const ListSkeleton = () => <ul className="play-list play-list--cards" aria-hidden="true"><li><Skeleton height="10rem" /></li><li><Skeleton height="10rem" /></li></ul>;

export default function PlayBoard(props: PlayBoardProps) {
  const t = useT();
  const locale = useLocale();
  const { ownPlayerId, players } = props;
  const [focusId, setFocusId] = useState(props.focusSessionId ?? null);
  const { data, error, loading, busy, city, pickCity, pickDate, switching, date: chosenDate, refresh, act, results } = usePlayBoard(props.onActivity, focusId, ownPlayerId);
  useEffect(() => { trackEvent("play_board_view"); }, []);
  const exposedBoard = useRef("");
  useEffect(() => {
    if (!data?.signedIn) return;
    const key = `${data.city}:${data.date}`;
    if (exposedBoard.current === key) return;
    exposedBoard.current = key;
    trackEvent("play_board_ready", { city: data.city, date: data.date, joinable: data.sessions.filter((s) => !s.block && s.seatsOpen > 0 && s.mine !== "in").length });
  }, [data]);
  const [composer, setComposer] = useState<{ key: number | string; init?: ComposerInit } | null>(null);
  const [addVenue, setAddVenue] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [recording, setRecording] = useState<SessionDto | null>(null);
  const [notice, setNotice] = useState<ReactNode>(null);
  const [actionError, setActionError] = useState("");

  const badges = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const all = useMemo(() => {
    const map = new Map<string, SessionDto>();
    for (const s of data?.sessions ?? []) map.set(s.id, s);
    for (const q of data?.queue ?? []) if (q.kind !== "want") map.set(q.session.id, q.session);
    return map;
  }, [data]);
  // A session named by a shared link opens as soon as the board has it. Derived, not set in an
  // effect, so there is no frame where the board shows without it.
  const focused = focusId && all.has(focusId) ? focusId : null;
  const open = (openId ?? focused) ? all.get((openId ?? focused) as string) ?? null : null;
  // A player picked elsewhere ("約戰" on their profile) opens the composer with them invited.
  const targeted: { key: number | string; init: ComposerInit } | null = props.target && data?.signedIn
    ? { key: `target-${props.target.playerId}`, init: { mode: "table", inviteIds: [props.target.playerId] } } : null;
  const activeComposer = composer ?? targeted;
  const closeComposer = () => { setComposer(null); props.onTargetConsumed?.(); };
  const closeSession = () => { setOpenId(null); setFreshId(null); if (focusId) { setFocusId(null); props.onFocusConsumed?.(); } };
  const today = data?.dates[0]?.date ?? "";

  async function run(action: string, id: string, values: Record<string, unknown> = {}) {
    setActionError("");
    const result = await act(action, { id, ...values });
    if (!result.ok) setActionError(result.error ?? t("約戰暫時未能更新，請重新載入後再試。"));
  }

  function created(c: Created) {
    pickDate(c.date);
    if (c.kind === "session") { setOpenId(c.id); if (!c.edited) setFreshId(c.id); return; }
    if (c.edited) { setNotice(<InlineNotice tone="success" title={t("已儲存修改")}>{c.quiet ? t("只限自己查看") : t("球友會看到最新資料。")}</InlineNotice>); return; }
    const urgent = isUrgent(c.window);
    const when = `${dayLabel(c.date, data?.tz ?? "UTC", locale, today)} ${clock(c.window.startAt, data?.tz ?? "UTC")}–${clock(c.window.endAt, data?.tz ?? "UTC")}`;
    const venue = c.venueId ? venueName(data?.venues ?? [], c.venueId, t) : t("整個城市");
    setNotice(
      <InlineNotice tone="success" title={c.quiet ? t("已儲存") : t("已發佈")}>
        {c.quiet ? t("只限自己查看") : urgent ? t("即將開始，建議立即分享到 WhatsApp 群組。") : t("其他球友下次開啟應用程式時會看到。")}
        {!c.quiet && <a className="ds-button ds-button--featured" href={whatsappUrl(boardShareText({ when, venue, origin: window.location.origin, t }))} target="_blank" rel="noreferrer"><span>{t("分享到 WhatsApp")}</span></a>}
      </InlineNotice>,
    );
  }

  function propose(item: LookingDto) {
    setComposer({ key: Date.now(), init: { mode: "table", inviteIds: [item.player.id], venueId: item.venueScope === "listed" ? item.venueIds[0] ?? null : null, date: data?.date, window: item.overlap ?? { startAt: item.startAt, endAt: item.endAt } } });
  }
  function startPool(pool: PoolDto) {
    setComposer({ key: Date.now(), init: { mode: "table", inviteIds: pool.named.map((p) => p.id).filter((id) => id !== ownPlayerId).slice(0, 5), venueId: pool.venueIds[0] ?? null, date: data?.date, window: pool.window } });
  }

  if (!data) {
    return (
      <section className="play-page" aria-busy={loading}>
        <PlayBanner />
        {error
          ? <InlineNotice tone="danger" title={t("未能載入約戰")}>{error}<Button type="button" onClick={() => void refresh()}>{t("重試")}</Button></InlineNotice>
          : <><span className="play-muted" role="status">{t("正在載入約戰…")}</span><Skeleton height="4.5rem" /><ListSkeleton /></>}
      </section>
    );
  }

  const signedIn = data.signedIn && !!ownPlayerId;
  const shownDate = chosenDate ?? data.date;
  const dayRow = data.dates.find((d) => d.date === shownDate);
  const viewerName = players.find((p) => p.id === ownPlayerId)?.name ?? t("你");
  // The next game you are in is the banner, so no list below repeats it.
  const next = data.queue.flatMap((q) => (q.kind === "upcoming" && q.session.mine === "in" ? [q.session] : []))[0];
  const listed = marketplace(data, viewerName);
  const market = { ...listed, sessions: listed.sessions.filter((s) => s.id !== next?.id) };
  const nextIsHere = market.sessions.length < listed.sessions.length;
  const nextSteps = data.queue.filter((q) => q.kind === "record" || q.kind === "invite");
  // Your games on other days. One on the chosen day already heads that day's list. This sits below the
  // day strip, so choosing a day never moves the strip itself.
  const elsewhere = data.queue.filter((q) => q.kind === "upcoming" && q.session.id !== next?.id && !(q.session.city === data.city && touchesDay(q.session, shownDate, data.tz)));
  const queueList = (items: QueueDto[]) => (
    <Surface as="div" tone="raised" padded={false}><ul className="play-queue-list">{items.map((q) => q.kind !== "want" && <QueueItem key={`${q.kind}-${q.session.id}`} item={q} board={data} onOpen={setOpenId} />)}</ul></Surface>
  );
  const publish = (variant: "primary" | "featured") => <Button type="button" variant={variant} onClick={() => setComposer({ key: Date.now(), init: { date: shownDate } })}>{t("發佈約戰")}</Button>;
  const alternativeDay = data.dates.find((d) => d.date !== data.date && (d.sessions > 0 || d.wants > 0 || d.open > 0));
  const empty = market.sessions.length === 0 && market.looking.length === 0 && data.pools.length === 0;

  return (
    <BadgesProvider value={badges}><section className="play-page">
      <PlayBanner next={signedIn ? next : undefined} board={data} onOpen={setOpenId} action={signedIn && publish("featured")} />

      {error && <InlineNotice tone="danger" title={t("未能更新")}>{error}<Button type="button" variant="secondary" onClick={() => void refresh()}>{t("重試")}</Button></InlineNotice>}
      {actionError && <InlineNotice tone="danger" title={t("未能更新")}>{actionError}</InlineNotice>}
      {notice}

      {signedIn && nextSteps.length > 0 && (
        <div className="play-section">
          <SectionLabel className="play-heading" sticky={false} meta={nextSteps.length}>{t("下一步")}</SectionLabel>
          {queueList(nextSteps)}
        </div>
      )}

      <div className="play-when">
        <div className="play-when-row"><ChipGroup label={t("城市")} value={city ?? data.city} onChange={pickCity} items={data.cities.map((c) => ({ value: c.id, label: locale === "en" ? c.labelEn : c.label }))} />{signedIn && next && publish("primary")}</div>
        <DayStrip dates={data.dates} value={shownDate} today={today} onChange={pickDate} />
      </div>

      {signedIn && elsewhere.length > 0 && (
        <div className="play-section">
          <SectionLabel className="play-heading" sticky={false} meta={elsewhere.length}>{t("你的其他約戰")}</SectionLabel>
          {queueList(elsewhere)}
        </div>
      )}

      {/* Availability is never presented as a commitment: "possibly available", not "coming". */}
      <div className="play-dayhead">
        <h2>{dayLabel(shownDate, data.tz, locale, today)}</h2>
        {!(switching && city !== null && city !== data.city) && <p>{t("{n} 場約戰", { n: dayRow?.sessions ?? 0 })} · {t("{wants} 位想打球 · {open} 位可能有空", { wants: dayRow?.wants ?? 0, open: dayRow?.open ?? 0 })}</p>}
      </div>

      {!signedIn ? (
        <InlineNotice tone="info" title={t("登入後即可查看誰想打球")}>
          {t("所選日子有 {n} 個想打球或有空的發佈。登入後可查看球友並邀請他們。", { n: (dayRow?.wants ?? 0) + (dayRow?.open ?? 0) })}
          {props.onSignIn && <Button type="button" onClick={props.onSignIn}>{t("登入")}</Button>}
        </InlineNotice>
      ) : switching ? (
        // Never list one day's games under another day's heading while the new day loads.
        !error && <><span className="ds-sr-only" role="status">{t("正在載入約戰…")}</span><ListSkeleton /></>
      ) : (
        <>
          {market.sessions.length > 0 && (
            <div className="play-section">
              <SectionLabel className="play-heading" sticky={false} meta={market.sessions.length}><Icon name="calendar" />{nextIsHere ? t("其他約戰") : t("約戰")}</SectionLabel>
              <ul className="play-list play-list--cards">{market.sessions.map((card) => <SessionCard key={card.id} session={card} venues={data.venues} tz={data.tz} date={data.date} viewerId={ownPlayerId} onOpen={setOpenId} />)}</ul>
            </div>
          )}

          {data.pools.length > 0 && (
            <div className="play-section">
              <SectionLabel className="play-heading" sticky={false}><Icon name="table" />{t("可以開檯")}</SectionLabel>
              <ul className="play-list">{data.pools.map((p) => <PoolCard key={p.key} pool={p} board={data} viewer={{ id: ownPlayerId ?? "", name: viewerName }} onStart={startPool} />)}</ul>
            </div>
          )}

          {market.looking.length > 0 && (
            <div className="play-section">
              <SectionLabel className="play-heading" sticky={false} meta={market.looking.length}><Icon name="heart" />{t("想打球／有空")}</SectionLabel>
              <ul className="play-list play-list--cards">{market.looking.map((item) => <LookingCard key={item.id} item={item} board={data} onPropose={propose} onEdit={(id) => { const intent = data.mine.find((i) => i.id === id); if (intent) setComposer({ key: Date.now(), init: { edit: { kind: "intent", intent } } }); }} busy={busy} onCancel={(id) => void run("intent.cancel", id)} />)}</ul>
            </div>
          )}

          {/* 發佈約戰 stays at the top of the page, so the empty state offers only the lighter alternatives. */}
          {empty && <EmptyState title={nextIsHere ? t("這天暫時未有其他約戰") : t("這天暫時沒有人約球")} description={t("發佈一場約戰，或公開你的有空時間。")} action={<div className="play-actions">
            {alternativeDay && <Button type="button" variant="secondary" onClick={() => pickDate(alternativeDay.date)}>{t("查看 {day} 的活動", { day: dayLabel(alternativeDay.date, data.tz, locale, today) })}</Button>}
            <Button type="button" onClick={() => setComposer({ key: Date.now(), init: { mode: "want", date: data.date } })}>{t("我想打球")}</Button>
          </div>} />}
        </>
      )}

      {activeComposer && (
        <Composer key={activeComposer.key} data={data} people={players.filter((p) => p.id !== ownPlayerId)} init={activeComposer.init} act={act}
          onClose={closeComposer} onCreated={created} onAddVenue={() => setAddVenue(true)} />
      )}
      {addVenue && <VenueSheet data={data} act={act} onClose={() => setAddVenue(false)} onAdded={() => void refresh()} />}
      {open && !recording && (
        <SessionSheet session={open} data={data} people={players} ownPlayerId={ownPlayerId ?? null} act={act} justCreated={freshId === open.id}
          onClose={closeSession} onRecord={(s) => { setRecording(s); closeSession(); }} onEdit={(session) => { closeSession(); setComposer({ key: Date.now(), init: { edit: { kind: "session", session } } }); }} />
      )}
      {recording && ownPlayerId && (
        <ResultSheet session={recording} players={players} ownPlayerId={ownPlayerId} settings={props.settings} matches={props.matches} results={results}
          onClose={() => setRecording(null)} onRecorded={() => { props.onResultRecorded?.(); void refresh(); }}
          onRematch={(opponentId) => { setRecording(null); setComposer({ key: Date.now(), init: { mode: "table", inviteIds: [opponentId], date: data.date } }); }} />
      )}
    </section></BadgesProvider>
  );
}
