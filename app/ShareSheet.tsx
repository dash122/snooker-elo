"use client";

import { useMemo, useState } from "react";
import { avatarHex } from "./avatar-colours";
import { shareStory, shareText, svgDataUrl } from "./story-image";
import { storySvg, type StoryCard } from "../lib/story-card";
import { storyCaption } from "../lib/match-share";
import { useT } from "./components/I18nProvider";
import type { Translator } from "../lib/i18n/translate";

/** The one place a member shares from.
 *
 *  Two destinations, because they are two different acts. WhatsApp is *telling* the group — it goes
 *  to people who already know you, it wants text, and the payoff is a link that opens the app.
 *  Instagram is *showing* everyone — it goes to people who have never heard of the club, it wants a
 *  picture, and the payoff is that the club's name and address sit inside the image where a story
 *  viewer cannot help but read them. Giving both the same button would serve neither.
 *
 *  The story card is shown, not described. It is the product here, and a member deciding whether to
 *  post something to their own Instagram is entitled to see exactly what it looks like first. */
/** The two headings ShareSheet's own kicker+h2 can read as. Shared so a wrapper that
 *  supplies its own heading (the `Sheet` primitive's `title` prop) can match it exactly
 *  instead of drifting into its own copy of this string. */
export function shareSheetTitle(t: Translator, kind: StoryCard["kind"]) {
  return kind === "result" ? t("分享今場賽果") : kind === "recap" ? t("分享回顧") : t("分享我嘅紀錄");
}

export default function ShareSheet({ card, message, url, title, heading = true }: { card: StoryCard; message: string; url: string; title: string; heading?: boolean }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const svg = useMemo(() => storySvg(t, card, avatarHex), [card, t]);

  const toStory = async () => {
    setBusy(true);
    setNote("");
    const outcome = await shareStory(svg, {
      filename: `snooker-elo-${card.kind}.png`,
      title,
      text: storyCaption(url),
    });
    setBusy(false);
    if (outcome === "downloaded") setNote(t("已儲存圖片。喺手機開 Instagram → 限時動態 → 揀呢張相就發到。"));
    else if (outcome === "failed") setNote(t("圖片整唔到，請再試一次。"));
  };

  const toWhatsApp = () => { void shareText(message, title); };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNote(t("已複製連結。"));
    } catch { setNote(t("複製唔到，請長按連結手動複製。")); }
  };

  return <div className="share-sheet">
    {heading && <p className="kicker">{t("分享")}</p>}
    {heading && <h2>{shareSheetTitle(t, card.kind)}</h2>}
    <p className="sub">{t("WhatsApp 分享連結，Instagram 分享限時動態圖。")}</p>

    <div className="story-preview">
      {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URI, no loader involved */}
      <img src={svgDataUrl(svg)} alt={t("Instagram 限時動態預覽")} width={1080} height={1920} />
    </div>

    <div className="share-actions">
      <button type="button" className="share-btn whatsapp" onClick={toWhatsApp}>
        <ShareGlyph kind="whatsapp" />
        <span><b>{t("WhatsApp 分享")}</b><small>{card.kind === "recap" ? t("傳送文字摘要及連結") : t("連結會顯示賽果預覽")}</small></span>
      </button>
      <button type="button" className="share-btn instagram" disabled={busy} onClick={() => void toStory()}>
        <ShareGlyph kind="instagram" />
        <span><b>{busy ? t("整緊圖…") : t("Instagram 限時動態")}</b><small>{t("1080×1920 · 直接出 Story")}</small></span>
      </button>
      <button type="button" className="share-btn plain" onClick={() => void copy()}>
        <ShareGlyph kind="link" />
        <span><b>{t("複製連結")}</b><small>{url.replace(/^https?:\/\//, "")}</small></span>
      </button>
    </div>

    {note && <p className="share-sheet-note" role="status">{note}</p>}
    {card.kind !== "recap" && <p className="share-sheet-foot">{t("連結唔使登入都睇到，收到嘅人一撳就見到賽果。")}</p>}
  </div>;
}

/* Drawn rather than lettered: the two brands' own marks are theirs, and a plain glyph in the app's
   own hand says "this goes to WhatsApp" without borrowing anyone's logo. */
export function ShareGlyph({ kind }: { kind: "whatsapp" | "instagram" | "link" | "share" }) {
  if (kind === "whatsapp") return <i className="share-glyph" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.7-5.2A8.5 8.5 0 1 1 21 11.5Z" />
      <path d="M8.6 8.4c.3-.6.6-.6 1-.6h.6c.2 0 .4.1.6.6l.6 1.4c.1.3 0 .5-.2.7l-.4.4c-.2.2-.2.4-.1.6a5.6 5.6 0 0 0 2.6 2.3c.3.1.5 0 .6-.1l.5-.6c.2-.2.4-.2.6-.1l1.4.7c.3.1.4.3.4.6a1.8 1.8 0 0 1-1.8 1.6c-1 0-2.9-.6-4.6-2.3s-2.4-3.6-2.4-4.6c0-.4.2-.9.6-1.6Z" />
    </svg>
  </i>;
  if (kind === "instagram") return <i className="share-glyph" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" /><circle cx="17.1" cy="6.9" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  </i>;
  if (kind === "share") return <i className="share-glyph" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 9.5v8A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5v-8" />
      <path d="M12 14V3.5" />
      <path d="m8.5 7 3.5-3.5L15.5 7" />
    </svg>
  </i>;
  return <i className="share-glyph" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.5 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.3 1.3" />
      <path d="M13.5 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.3-1.3" />
    </svg>
  </i>;
}
