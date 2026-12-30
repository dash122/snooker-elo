import { PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { Button } from "../components/ui/Primitives";
import type { Player } from "./model";

/** `trend` is the member's rating over the last 30 days, oldest first; `swing` is the change across it. */
export type OwnStanding={player:Player;rank:number;move:number;swing:number;trend:number[]};

/** A bare trend line: the numbers beside it already say the values, so it is decoration to a screen reader. */
function Sparkline({values}:{values:number[]}){
  const low=Math.min(...values),span=Math.max(1,Math.max(...values)-low);
  const point=(value:number,index:number)=>`${(index/(values.length-1)*96+2).toFixed(1)},${(26-(value-low)/span*22).toFixed(1)}`;
  return <svg className="own-rank__trend" aria-hidden="true" viewBox="0 0 100 28" preserveAspectRatio="none"><polyline points={values.map(point).join(" ")}/></svg>;
}

/** The home header. A member sees their own standing; only visitors see the headline and the club's size.
 *  Phones record from the bottom bar, so the button is for wide screens. */
export function HomeBanner({own,playerCount,monthCount,onOwn,onRecord}:{own:OwnStanding|null;playerCount:number;monthCount:number;onOwn:(player:Player)=>void;onRecord:()=>void}){
  const t=useT(),change=own?Math.round(own.swing):0;
  return <section className={`home-banner${own?" is-own":""}`}>
    <h1 className={own?"ds-sr-only":undefined}>{t("讓每一局，")}<span>{t("都推動進步。")}</span></h1>
    {own?<button type="button" className="own-rank" onClick={()=>onOwn(own.player)}>
      <PlayerBadge player={own.player}/>
      <span className="own-rank__place"><b>{t("第 {rank} 名", {rank:own.rank})}</b>
        {own.move!==0&&<em className={own.move>0?"positive":"negative"} aria-label={t("較 {days} 天前{v} {v2} 位", {days:10,v:own.move>0?t("上升"):t("下跌"),v2:Math.abs(own.move)})}>{own.move>0?"▲":"▼"}{Math.abs(own.move)}</em>}</span>
      <span className="own-rank__change">{t("近30日")} <em className={change>0?"positive":change<0?"negative":undefined}>{change>0?"+":change<0?"−":""}{Math.abs(change)}</em></span>
      {own.trend.length>1&&<Sparkline values={own.trend}/>}
      <span className="own-rank__elo"><small>ELO</small><b>{Math.round(own.player.rating)}</b></span>
    </button>
    :<p className="home-banner__club"><span><b>{playerCount}</b> {t("活躍球員")}</span><span><b>{monthCount}</b> {t("本月比賽")}</span></p>}
    <Button className="home-banner__record" onClick={onRecord}>{t("記錄新賽果")}</Button>
  </section>;
}
