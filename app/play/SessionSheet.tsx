"use client";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button, Chip, InlineNotice, Skeleton, Surface } from "../components/ui/Primitives";
import { Sheet } from "../components/ui/Overlay";
import { useLocale, useT } from "../components/I18nProvider";
import type { Dashboard, SessionDto } from "../../lib/play/dashboard";
import type { JoinBlock } from "../../lib/play/session";
import { sessionTermLabels } from "./session-terms";
import { range, sessionDay, venueName } from "./format";
import { sessionShareText, whatsappUrl } from "./share";
import { ConfidenceChip, StatusChip } from "./SessionCard";
import { InviteePicker } from "./Composer";
import { Avatar } from "./Avatars";
import { Fold } from "./SheetParts";
import type { ActionResult } from "./usePlay";

import { trackEvent } from "../../lib/analytics-events";

const VenueMap = lazy(() => import("./VenueMap"));

type Person = { id: string; name: string; rating: number };

export default function SessionSheet({ session, data, people, ownPlayerId, act, onClose, onRecord, onEdit, justCreated }: {
  session: SessionDto; data: Dashboard; people: Person[]; ownPlayerId: string | null;
  act: (action: string, values?: Record<string, unknown>) => Promise<ActionResult>;
  onClose: () => void; onRecord: (session: SessionDto) => void; onEdit: (session: SessionDto) => void; justCreated?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [entry] = useState(() => ({ id: session.id, joinable: !session.block && session.seatsOpen > 0 && session.mine !== "in" }));
  useEffect(() => { trackEvent("play_session_view", entry); }, [entry]);
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [showMap, setShowMap] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [invitees, setInvitees] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const venue = data.venues.find((v) => v.id === session.venueId) ?? null;
  const isCreator = session.createdBy === ownPlayerId;
  const [now] = useState(() => Date.now());
  const started = Date.parse(session.startAt) <= now;
  const live = session.status === "forming" || session.status === "playable" || session.status === "full";
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const shareText = sessionShareText({ session, venues: data.venues, tz: data.tz, locale, origin, t });
  const terms = sessionTermLabels(session.terms, t);
  const memberIds = new Set(session.members.map((m) => m.player.id));
  const invitable = people.filter((p) => p.id !== ownPlayerId && !memberIds.has(p.id) && !session.invitees.some((i) => i.id === p.id));

  const BLOCKS: Record<JoinBlock, string> = {
    closed: t("此約戰已關閉。"), ended: t("此約戰已結束。"), full: t("此約戰已滿額。"),
    "already-in": t("你已在此約戰中。"), conflict: t("這段時間你已有其他安排。"), incompatible: t("此約戰暫時不適合你。"),
  };

  async function run(action: string, values: Record<string, unknown> = {}) {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      const result = await act(action, { id: session.id, ...values });
      if (!result.ok) setError(result.error ?? t("約戰暫時未能更新，請重新載入後再試。"));
      return result.ok;
    } catch {
      setError(t("網絡有問題，請稍後再試。"));
      return false;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError(t("未能複製，請手動選取連結。")); }
  }

  const respond = (response: "in" | "maybe" | "declined") => void run("session.respond", { response });
  const canAnswer = !!ownPlayerId && live && session.mine !== "in" && !session.block;
  const joined = !!ownPlayerId && live && session.mine === "in";
  // The board only knows the venues of the city it shows, so a game elsewhere is edited from its own city.
  const canEdit = isCreator && live && !started && session.city === data.city;
  const others = session.members.filter((m) => m.player.id !== ownPlayerId && m.confidence !== "maybe").length;

  return (
    <Sheet open title={venueName(data.venues, session.venueId, t)} onClose={() => { if (!pendingRef.current) onClose(); }} className="play-sheet play-session-sheet">
      <div className="play-form">
        <fieldset className="play-action-fields play-form" disabled={pending} aria-busy={pending}>
        <Surface as="div" tone="featured" className="play-ticket">
          <p className="play-ticket-when"><small>{sessionDay(session.startAt, data.tz, locale)}</small><b>{range(session, data.tz, t)}</b></p>
          <StatusChip session={session} />
          <p className="play-ticket-facts">{session.tableStatus === "booked" ? t("已訂檯") : t("現場排檯")} · {session.seatsOpen === 0 ? t("已滿員。") : t("尚有 {open} 個空位。", { open: session.seatsOpen })}</p>
        </Surface>
        {justCreated && <InlineNotice tone="success" title={t("已開局")}>{t("分享到 WhatsApp 群組，讓朋友選擇「加入」或「或許」。")}</InlineNotice>}

        <ul className="play-people" aria-label={t("已加入的球友")}>
          {session.members.map((m) => (
            <li key={m.player.id}><Avatar player={m.player} /><span className="play-person">{m.player.name}<small>ELO {Math.round(m.player.rating)}</small></span><ConfidenceChip value={m.confidence} /></li>
          ))}
          {session.members.length === 0 && <li className="play-muted">{t("暫時沒有人。")}</li>}
        </ul>
        {session.invitees.length > 0 && <p className="play-meta">{t("等待回覆：{names}", { names: session.invitees.map((p) => p.name).join("、") })}</p>}
        {(session.note || terms.length > 0) && <div className="play-extra">
          {session.note && <p className="play-note">「{session.note}」</p>}
          {terms.length > 0 && <div className="play-chips">{terms.map((x) => <Chip key={x}>{x}</Chip>)}</div>}
        </div>}

        {joined && session.seatsOpen > 0 && invitable.length > 0 && (
          <Fold icon="people" title={t("邀請球友")} summary={t("還可以多約幾位")}>
            <InviteePicker people={invitable} value={invitees} onChange={setInvitees} />
            {invitees.length > 0 && <Button type="button" onClick={async () => { if (await run("session.invite", { playerIds: invitees })) setInvitees([]); }}>{t("發出邀請")}</Button>}
          </Fold>
        )}
        {venue?.lat != null && venue.lng != null && (
          <Fold icon="pin" title={t("查看地圖位置")} onOpen={() => setShowMap(true)}>
            {showMap && <Suspense fallback={<Skeleton height="12rem" />}><VenueMap lat={venue.lat} lng={venue.lng} label={venue.name} /></Suspense>}
          </Fold>
        )}

        {live && session.seatsOpen > 0 && (
          <div className="play-share">
            <a className={`ds-button ds-button--${justCreated || session.mine === "in" ? "featured" : "secondary"}`} href={whatsappUrl(shareText)} target="_blank" rel="noreferrer"><span>{t("分享到 WhatsApp")}</span></a>
            <Button type="button" variant="secondary" onClick={() => void copy()}>{copied ? t("已複製") : t("複製連結")}</Button>
          </div>
        )}

        {session.mine === "in" && started && session.status !== "cancelled" && (
          session.played === null ? (
            <div className="play-played">
              <b>{t("有沒有打成？")}</b>
              <div className="play-actions">
                <Button type="button" variant="secondary" onClick={() => void run("session.played", { played: false })}>{t("沒有打成")}</Button>
                <Button type="button" onClick={async () => { if (await run("session.played", { played: true })) onRecord(session); }}>{t("已打")}</Button>
              </div>
            </div>
          ) : session.played ? (
            <div className="play-actions"><Button type="button" onClick={() => onRecord(session)}>{t("記錄賽果")}</Button></div>
          ) : <p className="play-meta">{t("你表示這次沒有打成。")}</p>
        )}

        {confirmCancel && isCreator && live ? (
          <InlineNotice tone="warning" title={t("取消此約戰？")}>{t("已加入的球友下次開啟應用程式時會看到約戰已取消。")}
            <span className="play-actions"><Button type="button" variant="secondary" onClick={() => setConfirmCancel(false)}>{t("返回")}</Button>
            <Button type="button" variant="danger" onClick={() => void run("session.cancel")}>{t("確定取消")}</Button></span></InlineNotice>
        ) : (isCreator && live) || (joined && !started) ? (
          <div className="play-manage">
            {canEdit && <Button type="button" variant="secondary" onClick={() => onEdit(session)}>{t("修改")}</Button>}
            {joined && !started && (!isCreator || others > 0) && <Button type="button" variant="quiet" onClick={() => void run("session.leave")}>{t("我無法出席")}</Button>}
            {isCreator && live && <Button type="button" variant="quiet" className="play-danger" onClick={() => setConfirmCancel(true)}>{t("取消此約戰")}</Button>}
          </div>
        ) : null}
        {ownPlayerId && live && !session.mine && session.block && <InlineNotice tone="info" title={t("暫時未能加入")}>{BLOCKS[session.block]}</InlineNotice>}

        {canAnswer && (
          <div className="play-composer-footer play-answer">
            {session.mine === "invited" && <Button type="button" variant="quiet" onClick={() => respond("declined")}>{t("今次不便")}</Button>}
            {session.mine === "maybe" ? <Button type="button" variant="quiet" onClick={() => void run("session.leave")}>{t("退出")}</Button>
              : <Button type="button" variant="secondary" onClick={() => respond("maybe")}>{t("或許")}</Button>}
            <Button type="button" onClick={() => respond("in")}>{t("確定加入")}</Button>
          </div>
        )}
        </fieldset>
        {pending && <p className="play-meta" role="status">{t("處理中…")}</p>}
        {error && <InlineNotice tone="danger" title={t("未能更新")}>{error}</InlineNotice>}
      </div>
    </Sheet>
  );
}
