"use client";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Button, ChipGroup, FormField, InlineNotice, SegmentedControl, Skeleton } from "../components/ui/Primitives";
import { Sheet } from "../components/ui/Overlay";
import { useLocale, useT } from "../components/I18nProvider";
import type { Dashboard, SessionDto } from "../../lib/play/dashboard";
import { zonedInstant, zonedDate } from "../../lib/play/time";
import { GROUP_PRESETS, type Interval, type PlayConditions, type PlayIntent } from "../../lib/play/types";
import { composeWindow, isNarrow, minutesBetween } from "../../lib/play/window";
import { cityById } from "../../lib/play/geo";
import { clock, range as timeRange, sessionDay, venueName } from "./format";
import { Avatar } from "./Avatars";
import DayStrip from "./DayStrip";
import { sessionTermLabels } from "./session-terms";
import type { ActionResult } from "./usePlay";
import { HALF_HOUR_TIMES, initialTimes, timeLabel } from "../../lib/play/time-options";
import Requirements from "./Requirements";
import { Fold, Labelled, Step } from "./SheetParts";

import { trackEvent } from "../../lib/analytics-events";

const VenuePickerMap = lazy(() => import("./VenuePickerMap"));

/* One sheet to publish or edit either a game people can join, or a time you are free. The second covers
   three stored kinds (wants, likely, could), asked as a single "how sure are you?". */

export type ComposerMode = "want" | "around" | "table";
export type ComposerInit = { mode?: ComposerMode; inviteIds?: string[]; venueId?: string | null; date?: string; window?: Interval; edit?: ComposerEdit };
export type ComposerEdit = { kind: "intent"; intent: PlayIntent } | { kind: "session"; session: SessionDto };
export type Created = ({ kind: "intent"; window: Interval; venueId: string | null; date: string; quiet: boolean } | { kind: "session"; id: string; date: string }) & { edited: boolean };
/** A wall-clock time moved on by some minutes, wrapping past midnight. */
const shift = (time: string, by: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = (h * 60 + m + by) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
type Person = { id: string; name: string; rating: number };

export function InviteePicker({ people, value, onChange }: { people: Person[]; value: string[]; onChange: (ids: string[]) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const chosen = people.filter((p) => value.includes(p.id));
  const matches = query.trim() ? people.filter((p) => !value.includes(p.id) && p.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 5) : [];
  return (
    <div className="play-picker">
      {chosen.length > 0 && <div className="play-chips">{chosen.map((p) => (
        <button key={p.id} type="button" className="ds-chip ds-chip--accent play-chip-button" onClick={() => onChange(value.filter((id) => id !== p.id))} aria-label={t("移除 {name}", { name: p.name })}>{p.name} ×</button>
      ))}</div>}
      {value.length < 5 && (
        <FormField label={t("搜尋球員姓名")} hint={t("對方下次開啟應用程式時會看到邀請。")}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </FormField>
      )}
      {matches.length > 0 && <ul className="play-picker-list">{matches.map((p) => (
        <li key={p.id}><button type="button" onClick={() => { onChange([...value, p.id]); setQuery(""); }}><Avatar player={p} /><span>{p.name}</span><small>{Math.round(p.rating)}</small></button></li>
      ))}</ul>}
    </div>
  );
}

export default function Composer({ data, people, init, act, onClose, onCreated, onAddVenue }: {
  data: Dashboard; people: Person[]; init?: ComposerInit;
  act: (action: string, values?: Record<string, unknown>) => Promise<ActionResult>;
  onClose: () => void; onCreated: (created: Created) => void; onAddVenue: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const edit = init?.edit;
  const original = edit ? (edit.kind === "intent" ? edit.intent : edit.session) : null;
  const editedMode: ComposerMode | null = !edit ? null : edit.kind === "session" ? "table" : edit.intent.kind === "wants" ? "want" : "around";
  // Whoever has joined agreed to this time and place; the server holds both fixed from then on.
  const locked = edit?.kind === "session" && edit.session.members.some((m) => m.confidence !== "maybe" && m.player.id !== data.viewerId);
  const [entry] = useState(() => ({ mode: editedMode ?? init?.mode ?? "table", source: edit ? "edit" : init?.inviteIds?.length ? "invitation" : "board" }));
  useEffect(() => { trackEvent("play_composer_started", entry); }, [entry]);
  const today = data.dates[0]?.date ?? data.date;
  const [mode, setMode] = useState<ComposerMode>(editedMode ?? init?.mode ?? "table");
  const from = original ?? init?.window;
  const [date, setDate] = useState(from ? zonedDate(from.startAt, data.tz) : init?.date ?? data.date);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const [initial] = useState(() => initialTimes(init?.date ?? data.date, data.tz, Date.now()));
  const [start, setStart] = useState(from ? clock(from.startAt, data.tz) : initial.start);
  const [end, setEnd] = useState(from ? clock(from.endAt, data.tz) : initial.end);
  const [venueIds, setVenueIds] = useState<string[]>(edit?.kind === "intent" ? edit.intent.venueIds.filter((id) => data.venues.some((v) => v.id === id)) : edit?.kind === "session" ? (edit.session.venueId ? [edit.session.venueId] : []) : init?.venueId ? [init.venueId] : []);
  const [group, setGroup] = useState<"open" | "singles">(original?.maxPlayers === 2 ? "singles" : "open");
  const [strength, setStrength] = useState<"could" | "likely">(edit?.kind === "intent" ? edit.intent.strength : "likely");
  const [quiet, setQuiet] = useState(edit?.kind === "intent" && edit.intent.quiet);
  const [booked, setBooked] = useState(edit?.kind === "session" && edit.session.tableStatus === "booked");
  const [note, setNote] = useState(original?.note ?? "");
  const [invitees, setInvitees] = useState<string[]>(init?.inviteIds ?? []);
  const [conditions, setConditions] = useState<PlayConditions>(edit?.kind === "session" ? edit.session.terms : edit?.kind === "intent" ? edit.intent.conditions : {});
  const [showMap, setShowMap] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const window = useMemo<Interval | null>(() => {
    // Untouched times keep the exact stored instants, which need not fall on a whole minute.
    if (original && date === zonedDate(original.startAt, data.tz) && start === clock(original.startAt, data.tz) && end === clock(original.endAt, data.tz)) return { startAt: original.startAt, endAt: original.endAt };
    try {
      return start && end ? composeWindow(date, start, end, data.tz) : null;
    } catch { return null; }
  }, [date, start, end, data.tz, original]);

  const minutes = window ? minutesBetween(window) : 0;
  // An edited post may already have begun; only a newly chosen start has to be in the future.
  const startKept = !!window && !!original && Date.parse(window.startAt) === Date.parse(original.startAt);
  const inPast = !!window && Date.parse(startKept ? window.endAt : window.startAt) < now;
  const startTimes = start && !HALF_HOUR_TIMES.includes(start) ? [...HALF_HOUR_TIMES, start].sort() : HALF_HOUR_TIMES;
  const endTimes = (end && !HALF_HOUR_TIMES.includes(end) ? [...HALF_HOUR_TIMES, end] : [...HALF_HOUR_TIMES]).sort((a, b) => {
    const elapsed = (time: string) => { const [h, m] = time.split(":").map(Number); const [sh, sm] = (start || "00:00").split(":").map(Number); return (h * 60 + m - sh * 60 - sm + 1440) % 1440 || 1440; };
    return elapsed(a) - elapsed(b);
  });
  const tooShort = !!window && minutes < 60;
  const venueScoped = mode === "table" ? venueIds.slice(0, 1) : venueIds;
  const pins = data.venues.filter((v): v is typeof v & { lat: number; lng: number } => v.lat != null && v.lng != null).map((v) => ({ id: v.id, name: v.name, lat: v.lat, lng: v.lng }));
  const centre = cityById(data.city)?.center ?? { lat: 22.3193, lng: 114.1694 };

  const toggleVenue = (id: string) => setVenueIds((current) => (mode === "table" ? (current[0] === id ? [] : [id]) : current.includes(id) ? current.filter((v) => v !== id) : [...current, id].slice(0, 6)));

  async function submit() {
    if (!window || tooShort || (!startKept && Date.parse(window.startAt) < Date.now()) || pending) return;
    setPending(true);
    setError("");
    // Keep an unchanged group size exactly as stored: it need not be one of these two presets.
    const sameGroup = original && (original.maxPlayers === 2) === (group === "singles");
    const range = sameGroup ? { minPlayers: original.minPlayers, targetSize: original.targetSize, maxPlayers: original.maxPlayers } : group === "singles" ? GROUP_PRESETS.singles : GROUP_PRESETS.open;
    const common = { startAt: window.startAt, endAt: window.endAt, range, city: data.city };
    const result = mode === "table"
      ? await act(edit ? "session.update" : "session.create", { ...common, ...(edit?.kind === "session" && { id: edit.session.id }), venueId: venueScoped[0] ?? null, tableStatus: booked ? "booked" : "walkin", note, terms: conditions, invitees })
      : await act(edit ? "intent.update" : "intent.post", { ...common, ...(edit?.kind === "intent" && { id: edit.intent.id }), kind: mode === "want" ? "wants" : "open", strength: mode === "around" ? strength : "likely", venueIds: venueScoped, note, conditions, quiet: mode === "around" && quiet, minMinutes: edit?.kind === "intent" ? edit.intent.minMinutes : 60 });
    setPending(false);
    if (!result.ok) { setError(result.error ?? t("約戰暫時未能更新，請重新載入後再試。")); return; }
    onCreated(mode === "table" && result.id ? { kind: "session", id: result.id, date: zonedDate(window.startAt, data.tz), edited: !!edit } : { kind: "intent", window, venueId: venueScoped[0] ?? null, date: zonedDate(window.startAt, data.tz), quiet: mode === "around" && quiet, edited: !!edit });
    onClose();
  }

  const inviting = !!init?.inviteIds?.length;
  const title = edit ? (mode === "table" ? t("修改約戰") : t("修改有空時間")) : inviting ? t("邀請對方打球") : t("發佈約戰");
  const submitLabel = edit ? t("儲存修改") : mode === "around" && quiet ? t("儲存私人時間") : mode === "table" ? t("發佈約戰") : t("發佈有空時間");
  const place = venueScoped.length ? venueScoped.map((id) => venueName(data.venues, id, t)).join("、") : mode === "table" ? t("場地待定") : t("整個城市");
  const showPlace = !locked || (edit?.kind === "session" && !edit.session.venueId);
  const terms = sessionTermLabels(conditions, t);
  const details = [group === "singles" ? t("兩人對戰") : t("最多六人"), mode === "table" && (booked ? t("已訂檯") : t("現場排檯")), note.trim() && t("有備註"), mode === "around" && quiet && t("只限自己查看")].filter(Boolean).join(" · ");

  return (
    <Sheet open title={title} onClose={() => { if (!pending) onClose(); }} className="play-sheet play-composer">
      <div className="play-form">
        <fieldset className="play-composer-fields" disabled={pending}>
          {!inviting && !edit && (
            <div className="play-mode">
              <SegmentedControl label={t("你想怎樣約球？")} value={mode === "table" ? "table" : "time"} onChange={(v) => setMode(v === "table" ? "table" : "want")}
                items={[{ value: "table", label: t("開一場約戰") }, { value: "time", label: t("公開有空時間") }]} />
              <p className="play-hint">{mode === "table" ? t("球友可以直接加入，你會是第一位。") : t("球友會看到你的時間並邀請你，收到後再決定。")}</p>
            </div>
          )}
          {inviting && invitees.length > 0 && <Step icon="people" title={t("邀請球友（最多 5 位）")}><InviteePicker people={people} value={invitees} onChange={setInvitees} /></Step>}
          {locked && <InlineNotice tone="info" title={t("已有球友加入")}>{t("時間和已定的場地不可更改。如要改期，請取消後重新發佈。")}</InlineNotice>}

          {!locked && <Step icon="calendar" title={t("時間")}>
            <DayStrip dates={data.dates} value={date} today={today} onChange={setDate} />
            <div className="play-times">
              <FormField label={t("開始")}><select value={start} onChange={(e) => {
                const next = e.target.value;
                setStart(next);
                if (!end || minutesBetween(composeWindow(date, next, end, data.tz)) < 60) setEnd(shift(next, 60));
              }}>
                {!start && <option value="">{t("請選擇時間")}</option>}
                {startTimes.map((time) => <option key={time} value={time} disabled={Date.parse(zonedInstant(date, time, data.tz)) < now && !(original && time === clock(original.startAt, data.tz))}>{timeLabel(time)}</option>)}
              </select></FormField>
              <FormField label={t("結束")}><select value={end} disabled={!start} onChange={(e) => setEnd(e.target.value)}>
                {!end && <option value="">{t("請選擇時間")}</option>}
                {endTimes.map((time) => <option key={time} value={time} disabled={!start || minutesBetween(composeWindow(date, start, time, data.tz)) < 60}>{timeLabel(time)}{start && time <= start ? t(" · 次日") : ""}</option>)}
              </select></FormField>
            </div>
            {data.tz !== Intl.DateTimeFormat().resolvedOptions().timeZone && <p className="play-hint">{t("時間按場地時區顯示。")}</p>}
            {(!window || inPast) && <InlineNotice tone="warning" title={t("時段未有效")}>{t("請選擇一個尚未過去的時段。")}</InlineNotice>}
            {tooShort && <InlineNotice tone="warning" title={t("時段太短")}>{t("時段至少需要 60 分鐘才能配對。")}</InlineNotice>}
            {window && !inPast && !tooShort && isNarrow(window) && (
              <InlineNotice tone="info" title={t("時段偏短，較難配對")}>{t("可延長 30 分鐘以增加機會。")}
                <Button type="button" variant="secondary" onClick={() => setEnd(shift(end, 30))}>{t("延長 30 分鐘")}</Button>
              </InlineNotice>
            )}
          </Step>}

          {showPlace && <Step icon="pin" title={t("地點")}>
            <div className="play-chips">
              <button type="button" className="ds-filter-chip" aria-pressed={venueScoped.length === 0} onClick={() => setVenueIds([])}>{mode === "table" ? t("場地待定") : t("整個城市")}</button>
              {data.venues.map((v) => (
                <button key={v.id} type="button" className="ds-filter-chip" aria-pressed={venueScoped.includes(v.id)} onClick={() => toggleVenue(v.id)}>
                  {venueName(data.venues, v.id, t)}{v.status === "unverified" ? ` · ${t("未核實")}` : ""}
                </button>
              ))}
              <button type="button" className="ds-filter-chip play-add" onClick={onAddVenue}>＋ {t("新增場地")}</button>
            </div>
            {pins.length > 0 && <button type="button" className="play-link" onClick={() => setShowMap((v) => !v)} aria-expanded={showMap}>{showMap ? t("收起地圖") : t("查看地圖位置")}</button>}
            {showMap && pins.length > 0 && (
              <Suspense fallback={<Skeleton height="14rem" />}>
                <VenuePickerMap venues={pins} selected={venueScoped} onToggle={toggleVenue} center={centre} />
              </Suspense>
            )}
          </Step>}

          {mode !== "table" && <Step icon="heart" title={t("有多大機會？")}>
            <ChipGroup label={t("有多大機會？")} value={mode === "want" ? "want" : strength} onChange={(v) => { if (v === "want") setMode("want"); else { setMode("around"); setStrength(v as "could" | "likely"); } }}
              items={[{ value: "want", label: t("想打球") }, { value: "likely", label: t("很有機會") }, { value: "could", label: t("或許有空") }]} />
          </Step>}

          <div className="play-folds">
            {mode === "table" && !inviting && !edit && <Fold icon="people" title={t("邀請球友")} summary={invitees.length ? people.filter((p) => invitees.includes(p.id)).map((p) => p.name).join("、") : t("選填，最多 5 位")}>
              <InviteePicker people={people} value={invitees} onChange={setInvitees} />
            </Fold>}
            <Fold icon="options" title={t("更多選項")} summary={details}>
              <Labelled label={t("人數")}><ChipGroup label={t("人數")} value={group} onChange={(v) => setGroup(v as "open" | "singles")}
                items={[{ value: "open", label: t("多人局（推薦）") }, { value: "singles", label: t("只想 1 對 1") }]} /></Labelled>
              {mode === "table" && <Labelled label={t("檯")}><ChipGroup label={t("檯")} value={booked ? "booked" : "walkin"} onChange={(v) => setBooked(v === "booked")}
                items={[{ value: "walkin", label: t("現場排檯") }, { value: "booked", label: t("我已訂檯") }]} /></Labelled>}
              <FormField label={t("備註（選填）")} hint={t("例如「勝者留檯」、「新手友善」。")}><input value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} /></FormField>
              {mode === "around" && <label className="play-req-check"><input type="checkbox" checked={quiet} onChange={(e) => setQuiet(e.target.checked)} />{t("靜音模式：僅作建議，不顯示我的名字，也不會有人詢問我")}</label>}
            </Fold>
            <Fold icon="heart" title={t("對球友的要求")} summary={terms.length ? terms.join("、") : t("不限")}><Requirements value={conditions} onChange={setConditions} /></Fold>
          </div>
        </fieldset>
        {error && <InlineNotice tone="danger" title={t("未能儲存")}>{error}</InlineNotice>}
        <div className="play-composer-footer">
          <p>{window ? <><b>{sessionDay(window.startAt, data.tz, locale)} {timeRange(window, data.tz, t)}</b> · {place}</> : t("時段未有效")}</p>
          <Button type="button" loading={pending} disabled={!window || tooShort || inPast} onClick={() => void submit()}>{submitLabel}</Button>
        </div>
      </div>
    </Sheet>
  );
}
