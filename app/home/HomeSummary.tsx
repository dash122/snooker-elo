import { PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { Button } from "../components/ui/Primitives";
import type { Player } from "./model";

export type OwnStanding={player:Player;rank:number;move:number;swing:number};

/** The home header: the headline, then the member's own standing in one line. Visitors see the
 *  club's size there instead. Phones record from the bottom bar, so the button is for wide screens. */
export function HomeBanner({own,playerCount,monthCount,onOwn,onRecord}:{own:OwnStanding|null;playerCount:number;monthCount:number;onOwn:(player:Player)=>void;onRecord:()=>void}){
  const t=useT(),change=own?Math.round(own.swing):0;
  return <section className="home-banner">
    <h1>{t("讓每一局，")}<span>{t("都推動進步。")}</span></h1>
    <Button className="home-banner__record" onClick={onRecord}>{t("記錄新賽果")}</Button>
    {own?<button type="button" className="own-rank" onClick={()=>onOwn(own.player)}>
      <PlayerBadge player={own.player}/>
      <span className="own-rank__place"><b>{t("第 {rank} 名", {rank:own.rank})}</b>
        {own.move!==0&&<em className={own.move>0?"positive":"negative"} aria-label={t("較 {days} 天前{v} {v2} 位", {days:10,v:own.move>0?t("上升"):t("下跌"),v2:Math.abs(own.move)})}>{own.move>0?"▲":"▼"}{Math.abs(own.move)}</em>}</span>
      <span className="own-rank__elo"><small>ELO</small><b>{Math.round(own.player.rating)}</b>
        {change!==0&&<em className={change>0?"positive":"negative"} title={t("近10天ELO變化")}>{change>0?"+":"−"}{Math.abs(change)}</em>}</span>
      <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg>
    </button>
    :<p className="home-banner__club"><span><b>{playerCount}</b> {t("活躍球員")}</span><span><b>{monthCount}</b> {t("本月比賽")}</span></p>}
  </section>;
}
