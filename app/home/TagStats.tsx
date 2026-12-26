"use client";
import { useMemo,useState } from "react";
import { Empty,PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { ChipGroup,SegmentedControl } from "../components/ui/Primitives";
import { TAG_TONE_TITLES,countTagLabels,rankTaggedPlayers,type TagTone } from "../../lib/match-tags";
import { useMatchTags } from "./MatchTags";
import type { Player } from "./model";

const TOP_LABELS=8,ROW_LIMIT=10,CHIPS_PER_ROW=4;

/** 標籤統計: how often each player has been tagged, and with what. Narrow by kind, then by one tag, to
 *  answer "who is always on time?" as easily as "who gets tagged most?". Hidden from guests, like tags. */
export function TagStats({players,onPlayer}:{players:Player[];onPlayer:(player:Player)=>void}){
  const t=useT();
  const {enabled,all}=useMatchTags();
  const [tone,setTone]=useState<TagTone|"">("");
  const [label,setLabel]=useState("");
  const [expanded,setExpanded]=useState(false);
  const byId=useMemo(()=>new Map(players.map(player=>[player.id,player])),[players]);
  const inTone=useMemo(()=>rankTaggedPlayers(all,players.map(player=>player.id),{tone:tone||undefined}),[all,players,tone]);
  const labels=useMemo(()=>countTagLabels(inTone).slice(0,TOP_LABELS),[inTone]);
  // An edited or removed tag can take the chosen filter away; fall back to all tags instead of an empty list.
  const active=labels.some(item=>item.label===label)?label:"";
  const rows=useMemo(()=>active?rankTaggedPlayers(all,players.map(player=>player.id),{tone:tone||undefined,label:active}):inTone,[active,all,players,tone,inTone]);
  if(!enabled)return null;
  const shown=expanded?rows:rows.slice(0,ROW_LIMIT),max=rows[0]?.total??1;
  return <section className="home-view-panel tag-stats" aria-labelledby="tag-stats-title">
    <div className="home-panel-head"><div><h2 id="tag-stats-title">{t("標籤統計")}</h2><p>{t("每位球員被加標籤的次數；同一場的相同標籤只計一次。")}</p></div></div>
    <SegmentedControl label={t("標籤類別")} value={tone} onChange={value=>{setTone(value as TagTone|"");setLabel("");setExpanded(false)}} items={[{value:"",label:t("全部")},...TAG_TONE_TITLES.map(([value,title])=>({value,label:t(title)}))]}/>
    {labels.length>1&&<ChipGroup className="tag-stats__labels" label={t("按標籤篩選")} value={active} onChange={value=>{setLabel(value);setExpanded(false)}} items={[{value:"",label:t("全部標籤")},...labels.map(item=>({value:item.label,label:<>{t(item.label)} {item.total}</>}))]}/>}
    {rows.length===0?<Empty text={t("尚未有標籤")} sub={t("在比賽詳情為球員加標籤後，統計會顯示在這裡。")}/>:<ol className="tag-stats__list">{shown.map(row=>{
      const player=byId.get(row.playerId)!,rank=rows.findIndex(item=>item.total===row.total)+1;
      return <li key={row.playerId}><button type="button" onClick={()=>onPlayer(player)}>
        <span className="tag-stats__rank">{rank}</span>
        <PlayerBadge player={player}/>
        <span className="tag-stats__body">
          <span className="tag-stats__name"><b>{player.name}</b><strong>{t("{n} 次", {n: row.total})}</strong></span>
          <span className="tag-stats__bar" aria-hidden="true"><i style={{width:`${row.total/max*100}%`}}/></span>
          {!active&&<span className="tag-stats__tags">{row.tags.slice(0,CHIPS_PER_ROW).map(item=><span key={item.label} className={`match-tag tone-${item.tone}`}>{t(item.label)}<b>×{item.matches}</b></span>)}{row.tags.length>CHIPS_PER_ROW&&<span className="match-tag is-more">+{row.tags.length-CHIPS_PER_ROW}</span>}</span>}
        </span>
      </button></li>;
    })}</ol>}
    {rows.length>ROW_LIMIT&&<button type="button" className="ds-button ds-button--secondary tag-stats__more" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}><span>{expanded?t("收起"):t("顯示全部 {n} 位球員", {n: rows.length})}</span></button>}
  </section>;
}
