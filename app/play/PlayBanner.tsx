"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Surface } from "../components/ui/Primitives";
import { useLocale, useT } from "../components/I18nProvider";
import type { Dashboard, SessionDto } from "../../lib/play/dashboard";
import { cityById } from "../../lib/play/geo";
import { timeUntil } from "../../lib/play/window";
import { AvatarStack } from "./Avatars";
import { Icon } from "./SheetParts";
import { range, sessionDay, venueName } from "./format";

/** The top of the board: the viewer's next game, or an invitation to arrange one. */
export default function PlayBanner({ next, board, onOpen, action }: { next?: SessionDto; board?: Dashboard; onOpen?: (id: string) => void; action?: ReactNode }) {
  const t = useT();
  if (next && board && onOpen) return <NextGame session={next} board={board} onOpen={onOpen} />;
  return (
    <Surface as="div" tone="featured" className="play-banner play-banner--plain">
      <h1>{t("尋找球友，約一場球。")}</h1>
      {action && <div className="play-banner-actions">{action}</div>}
    </Surface>
  );
}

function NextGame({ session, board, onOpen }: { session: SessionDto; board: Dashboard; onOpen: (id: string) => void }) {
  const t = useT();
  const locale = useLocale();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  // The next game can be in another city, whose zone and venues are not the ones on the board.
  const city = cityById(session.city);
  const tz = session.city === board.city ? board.tz : city?.tz ?? board.tz;
  const where = session.city === board.city ? venueName(board.venues, session.venueId, t) : (locale === "en" ? city?.labelEn : city?.label) ?? session.city;
  const left = timeUntil(session.startAt, now);
  const countdown = { now: t("進行中"), minutes: t("{n} 分鐘後開始", { n: left.n }), hours: t("{n} 小時後開始", { n: left.n }), days: t("{n} 天後開始", { n: left.n }) }[left.unit];
  const going = session.members.filter((m) => m.confidence !== "maybe").map((m) => m.player);
  return (
    <>
      <h1 className="ds-sr-only">{t("約戰")}</h1>
      <button type="button" className="ds-surface ds-surface--featured play-banner play-banner--next" onClick={() => onOpen(session.id)}>
        <span className="play-banner-text">
          <small>{t("你的下一場")} · {countdown}</small>
          <b>{sessionDay(session.startAt, tz, locale)} {range(session, tz, t)}</b>
          <span>{where}</span>
        </span>
        <span className="ds-sr-only">{going.map((p) => p.name).join("、")}</span>
        <AvatarStack players={going.slice(0, 3)} more={Math.max(0, going.length - 3)} />
        <Icon name="chevron" />
      </button>
    </>
  );
}
