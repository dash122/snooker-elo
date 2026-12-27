"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Surface } from "../components/ui/Primitives";
import { useLocale, useT } from "../components/I18nProvider";
import type { Dashboard, SessionDto } from "../../lib/play/dashboard";
import { cityById } from "../../lib/play/geo";
import { timeUntil } from "../../lib/play/window";
import { AvatarStack } from "./Avatars";
import { range, sessionDay, venueName } from "./format";

/** The top of the board: the viewer's next game, or an invitation to arrange one. */
export default function PlayBanner({ next, board, onOpen, action }: { next?: SessionDto; board?: Dashboard; onOpen?: (id: string) => void; action?: ReactNode }) {
  const t = useT();
  if (next && board && onOpen) return <NextGame session={next} board={board} onOpen={onOpen} action={action} />;
  return (
    <Surface as="div" tone="featured" className="play-banner play-banner--plain">
      <h1>{t("尋找球友，約一場球。")}</h1>
      {action && <div className="play-banner-actions">{action}</div>}
    </Surface>
  );
}

function NextGame({ session, board, onOpen, action }: { session: SessionDto; board: Dashboard; onOpen: (id: string) => void; action?: ReactNode }) {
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
    <Surface as="div" tone="featured" className="play-banner play-banner--next">
      <h1 className="ds-sr-only">{t("約戰")}</h1>
      <div className="play-banner-head"><h2>{t("你的下一場")}</h2><span className="play-banner-countdown">{countdown}</span></div>
      <p className="play-banner-when"><small>{sessionDay(session.startAt, tz, locale)}</small> <b>{range(session, tz, t)}</b></p>
      <p className="play-banner-where">{where}</p>
      <div className="play-banner-people"><AvatarStack players={going} /><span>{going.map((p) => p.name).join("、")}</span></div>
      <div className="play-banner-actions"><Button type="button" variant="featured" onClick={() => onOpen(session.id)}>{t("查看你的約戰")}</Button>{action}</div>
    </Surface>
  );
}
