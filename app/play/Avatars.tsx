"use client";
import { createContext, useContext } from "react";
import { PlayerBadge } from "../UiBits";

export type BadgePerson = { id: string; short?: string | null; colour?: string | null; avatar?: string | null };

/** The club roster's badges by player id. The board's own payload carries only id, name and rating. */
const Badges = createContext<Map<string, BadgePerson>>(new Map());
export const BadgesProvider = Badges.Provider;

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return words.length > 1 ? words.slice(0, 2).map((w) => [...w][0]).join("") : [...name.trim()].slice(0, 2).join("");
};

/** One player's badge. Decorative: the name is always written next to it. */
export function Avatar({ player }: { player: { id: string; name: string } }) {
  const person = useContext(Badges).get(player.id);
  return <PlayerBadge player={{ ...person, short: person?.short || initials(player.name) }} />;
}

/** Overlapping badges, then a "+" for each open seat or a count for people who are not named. */
export function AvatarStack({ players, seatsOpen = 0, more = 0 }: { players: { id: string; name: string; tentative?: boolean }[]; seatsOpen?: number; more?: number }) {
  return (
    <span className="play-avatars" aria-hidden="true">
      {players.map((p) => <span key={p.id} className={p.tentative ? "tentative" : undefined}><Avatar player={p} /></span>)}
      {more > 0 && <span><i className="play-avatar-more">+{more}</i></span>}
      {Array.from({ length: seatsOpen }, (_, i) => <span key={`seat-${i}`}><i className="play-avatar-seat">+</i></span>)}
    </span>
  );
}
