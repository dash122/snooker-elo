import { createPortal } from "react-dom";
import { Fragment,useEffect,useRef,useState,type CSSProperties } from "react";
import { AVATAR_COLOURS,CountUp,CupMark,DEFAULT_AVATAR,PlayerBadge,avatarHex } from "../UiBits";
import { ShareGlyph } from "../ShareSheet";
import { useT } from "../components/I18nProvider";
import { Sheet } from "../components/ui/Overlay";
import { Button,IconButton } from "../components/ui/Primitives";
import { boardColours } from "../../lib/board-colours";
import { groupBreaks } from "../../lib/breaks";
import { isEntertainmentMode } from "../../lib/entertainment-match";
import { calendarDateLabel } from "../../lib/i18n/format";
import { INTL_LOCALE,type Locale } from "../../lib/i18n/locales";
import type { Translator } from "../../lib/i18n/translate";
import { headToHead } from "../../lib/squad-rivalry";
import { matchRoundLabel } from "../../lib/tournament";
import { type AppState,type Match,type Player,suggestedHandicapAtRating,teamLabel,teamMemberIds } from "./model";
import { MatchTagSection,MatchTagStrip } from "./MatchTags";

/** The competition a match belonged to, named and staged, or null for an ordinary club game.
 *
 *  One derivation for every surface: the share sheet, the story card and the match card's own badge
 *  all call it, so a tie can never be a semi-final in one place and unlabelled in another. */
export function cupFor(t: Translator, match:Match,data:AppState){
  if(!match.tournamentId)return null;
  const tournament=data.tournaments.find(item=>item.id===match.tournamentId);
  if(!tournament)return null;
  return {name:tournament.name,round:matchRoundLabel(t, tournament.signups?.length??0,match.tournamentRound)};
}

/** `8月1日` / `1 Aug` — the year only appears once the match is from a different year than today.
 *  Matches sit under month headings, so the full ISO date was repeating what the list already says. */
function shortMatchDate(playedOn:string,locale:Locale){
  const [y,mo,d]=playedOn.split("-");
  if(!y||!mo||!d)return playedOn;
  return calendarDateLabel(y,mo,d.slice(0,2),locale,Number(y)!==new Date().getFullYear());
}

const PALETTE=AVATAR_COLOURS.map(option=>option.id);
const signed=(value:number)=>{const rounded=Math.round(value);return rounded>0?`+${rounded}`:rounded<0?`−${Math.abs(rounded)}`:"0"};
const outcome=(own:number,other:number)=>own===other?"drawn":own>other?"winner":"loser";

type Side={key:"A"|"B";label:string;members:string[];player?:Player;colour:string;score:number;result:string;before:number;after:number;delta:number};

function matchSides(match:Match,data:AppState,name:(id:string)=>string):[Side,Side]{
  const doubles=isEntertainmentMode(match.mode),find=(id:string)=>data.players.find(player=>player.id===id);
  const [colourA,colourB]=boardColours(find(match.a)??{id:match.a},find(match.b)??{id:match.b},PALETTE,DEFAULT_AVATAR);
  return [
    {key:"A",label:doubles?teamLabel(match,data,"A"):name(match.a),members:teamMemberIds(match,"A"),player:find(match.a),colour:colourA,
      score:match.scoreA,result:outcome(match.scoreA,match.scoreB),before:match.beforeA,after:match.afterA,delta:match.deltaA},
    {key:"B",label:doubles?teamLabel(match,data,"B"):name(match.b),members:teamMemberIds(match,"B"),player:find(match.b),colour:colourB,
      score:match.scoreB,result:outcome(match.scoreB,match.scoreA),before:match.beforeB,after:match.afterB,delta:match.deltaB??-match.deltaA},
  ];
}

/** Both sides' colours, read by the glow and the forecast bar in match-scoreboard.css. */
const boardStyle=([a,b]:[Side,Side])=>({"--side-a":avatarHex(a.colour),"--side-b":avatarHex(b.colour)}) as CSSProperties;

function scoreLabel(t:Translator,[a,b]:[Side,Side]){
  const v=a.score===b.score?t("，和局"):t("，{v} 勝", {v: a.score>b.score?a.label:b.label});
  return t("{left} {scoreLeft} 比 {scoreRight} {right}{v}", {left:a.label,scoreLeft:a.score,scoreRight:b.score,right:b.label,v});
}

function Score({sides:[a,b],animate=false}:{sides:[Side,Side];animate?:boolean}){
  return <span className="board-score"><b className={a.result}>{animate?<CountUp value={a.score}/>:a.score}</b><i aria-hidden="true"/><b className={b.result}>{animate?<CountUp value={b.score}/>:b.score}</b></span>;
}

function TeamRosters({sides,players,name,onPlayer}:{sides:[Side,Side];players:Player[];name:(id:string)=>string;onPlayer:(id:string)=>void}){
  const t=useT();
  return <div className="match-team-rosters">{sides.map(side=><div className={`match-team-roster ${side.key==="B"?"right":""}`} key={side.key}>{side.members.map(id=><button type="button" key={id} onClick={()=>onPlayer(id)} aria-label={t("查看 {v} 的球員卡", {v: name(id)})}><PlayerBadge player={players.find(item=>item.id===id)??{short:"?"}}/><span>{name(id)}</span></button>)}</div>)}</div>;
}

type MatchCardProps={data:AppState;match:Match;canManage:boolean;name:(id:string)=>string;onPlayer:(id:string)=>void;onEdit:(m:Match)=>void;onVoid:(m:Match)=>void;onShare:(m:Match)=>void};

/** A result as a scoreboard: the frame count leads, and each side lights the board in its own colour.
 *  Everything past who, how many and the ELO swing lives on the match page one tap away. */
export function MatchCard({highlighted=false,...props}:MatchCardProps&{highlighted?:boolean}) {
  const {data,match:m,name,onPlayer}=props;
  const t = useT();
  const [open,setOpen]=useState(false);
  // Scrolling to the card beats trusting it to be at the top: a backdated
  // result, or an ascending sort, can drop it anywhere in the month groups.
  const card=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    if(!highlighted)return;
    card.current?.scrollIntoView({behavior:"smooth",block:"center"});
  },[highlighted]);
  const doubles=isEntertainmentMode(m.mode),sides=matchSides(m,data,name),cup=cupFor(t, m,data);
  const breaks=groupBreaks(m.highBreaks,[...sides[0].members,...sides[1].members]);
  return <article ref={card} className={`match ${m.status}${doubles?" entertainment":""}${cup?" is-cup":""}${highlighted?" just-saved":""}`}
    // The whole card opens the match page; the › button below is the visible cue and the keyboard
    // route. Player names keep their own meaning.
    onClick={event=>{if(!(event.target as HTMLElement).closest("button,a,input,select,textarea"))setOpen(true)}}>
    <div className="match-board" style={boardStyle(sides)}>
      <div className="match-top"><span className="match-when"><time dateTime={m.playedOn} title={m.playedOn}>{shortMatchDate(m.playedOn,t.locale)}</time>{cup&&<small className={`match-cup-badge${cup.round?" has-round":""}`} title={cup.round?`${cup.name} · ${cup.round}`:cup.name}><CupMark/>{cup.round&&<b>{cup.round}</b>}<span>{cup.name}</span></small>}{doubles&&<small className="match-entertainment-badge">{t("潮拍 2v2 · 不計 ELO")}</small>}{highlighted&&<span className="pill just-saved-pill">{t("剛剛記錄")}</span>}{m.status==="void"&&<span className="pill">{t("已作廢")}</span>}{m.entryMode==="aggregate"&&<span className="pill muted">{t("歷史匯總")}</span>}</span>
        <IconButton className="card-tool details" label={t("查看比賽詳情")} aria-haspopup="dialog" onClick={()=>setOpen(true)}><i aria-hidden="true"/></IconButton></div>
      <div className="board-line" role="group" aria-label={scoreLabel(t,sides)}>
        {sides.map(side=>{
          const text=<><b>{side.label}</b>{!doubles&&<small>ELO {signed(side.delta)}</small>}</>;
          return <Fragment key={side.key}>{side.key==="B"&&<Score sides={sides}/>}
            {doubles?<span className={`board-name ${side.result}${side.key==="B"?" right":""}`}>{text}</span>
              :<button type="button" className={`board-name ${side.result}${side.key==="B"?" right":""}`} onClick={()=>onPlayer(side.members[0])}>{text}</button>}</Fragment>;
        })}
      </div>
      {doubles&&<TeamRosters sides={sides} players={data.players} name={name} onPlayer={onPlayer}/>}
      {!!breaks.length&&<p className="match-net-breaks">{t("單桿")} {breaks.map((group,index)=><Fragment key={group.playerId}>{index>0&&" / "}{name(group.playerId)} {group.values.join(", ")}</Fragment>)}</p>}
      <MatchTagStrip match={m} name={name}/>
    </div>
    {/* Portalled: the card lifts with a transform on hover, which would otherwise become the
        containing block for the page's fixed overlay and clip it to the card. */}
    {open&&createPortal(<MatchPage {...props} sides={sides} cup={cup} breaks={breaks} onClose={()=>setOpen(false)}/>,document.body)}
  </article>;
}

/** The match page: full screen on a phone, a tall panel on wider screens. */
function MatchPage({data,match:m,canManage,name,onPlayer,onEdit,onVoid,onShare,sides,cup,breaks,onClose}:MatchCardProps&{sides:[Side,Side];cup:ReturnType<typeof cupFor>;breaks:ReturnType<typeof groupBreaks>;onClose:()=>void}){
  const t=useT(),[a,b]=sides,doubles=isEntertainmentMode(m.mode);
  // A pair is judged on its average rating.
  const eloA=m.beforeA2==null?m.beforeA:(m.beforeA+m.beforeA2)/2,eloB=m.beforeB2==null?m.beforeB:(m.beforeB+m.beforeB2)/2;
  const recommended=suggestedHandicapAtRating(eloB,data)-suggestedHandicapAtRating(eloA,data);
  const handicapText=(actual:number)=>
    actual>0?t("{leftLabel} 每局讓 {rightLabel} {actual} 分", {leftLabel:a.label,rightLabel:b.label,actual})
    :actual<0?t("{rightLabel} 每局讓 {leftLabel} {v} 分", {rightLabel:b.label,leftLabel:a.label,v:Math.abs(actual)})
    :t("不設讓分");
  const whitewash=m.status!=="void"&&Math.min(a.score,b.score)===0&&Math.max(a.score,b.score)>=3;
  const share=Math.round(m.expectedA*100),record=headToHead(data.matches,m.a,m.b);
  const facts=[
    {label:t("ELO 變動"),a:signed(a.delta),b:signed(b.delta)},
    {label:t("賽後 ELO"),a:Math.round(a.after),b:Math.round(b.after)},
    ...(record.wins+record.losses+record.draws?[{label:t("對賽勝場"),a:record.wins,b:record.losses}]:[]),
  ];
  const leave=(then:(match:Match)=>void)=>()=>{onClose();then(m)};
  return <Sheet open title={t("{leftLabel} 對 {rightLabel}", {leftLabel:a.label,rightLabel:b.label})} onClose={onClose} className={`match-sheet${cup?" is-cup":""}`}>
    <div className="match-sheet__board" style={boardStyle(sides)}>
      {m.status!=="void"&&<IconButton type="button" className="match-sheet__share" label={t("分享")} onClick={leave(onShare)}><ShareGlyph kind="share"/></IconButton>}
      <p className="match-sheet__meta"><time dateTime={m.playedOn}>{m.playedOn}</time>{cup&&<span>{cup.round?`${cup.name} · ${cup.round}`:cup.name}</span>}{doubles&&<span>{t("潮拍 2v2 · 不計 ELO")}</span>}{m.status==="void"&&<span>{t("已作廢")}</span>}</p>
      <div role="group" aria-label={scoreLabel(t,sides)}><Score animate sides={sides}/></div>
      <div className="match-sheet__sides">{sides.map(side=>doubles
        ?<b key={side.key} className="match-sheet__side">{side.label}</b>
        :<button type="button" key={side.key} className="match-sheet__side" onClick={()=>onPlayer(side.members[0])} aria-label={t("查看 {v} 的球員卡", {v: side.label})}><PlayerBadge player={{short:side.player?.short,avatar:side.player?.avatar,colour:side.colour}}/><b>{side.label}</b></button>)}</div>
      {doubles&&<TeamRosters sides={sides} players={data.players} name={name} onPlayer={onPlayer}/>}
      {whitewash&&<span className="match-sheet__tag">{t("完勝")}</span>}
    </div>
    {doubles?<p className="match-sheet__note">{t("娛樂賽記錄；不影響四位球員的 ELO 或統計。")}</p>:<div className="match-sheet__facts">
      <div className="match-sheet__odds" style={boardStyle(sides)}><span className="match-sheet__label">{t("預測局數比例")}</span>
        <div className="match-sheet__odds-legend"><b>{share}%</b><b>{100-share}%</b></div>
        <div className="match-sheet__odds-bar" role="img" aria-label={`${a.label} ${share}% · ${b.label} ${100-share}%`}><i style={{width:`${share}%`}}/><i/></div></div>
      <dl>{facts.map(fact=><div key={fact.label}><dt>{fact.label}</dt><dd><span className="ds-sr-only">{a.label} </span>{fact.a}</dd><dd><span className="ds-sr-only">{b.label} </span>{fact.b}</dd></div>)}</dl>
    </div>}
    <div className="match-sheet__tile"><span className="match-sheet__label">{t("本場讓分")}</span><b>{handicapText(m.actual)}</b><small>{t("賽前建議：{v}", {v: handicapText(recommended)})}</small></div>
    {!!breaks.length&&<div className="match-sheet__breaks"><span className="match-sheet__label">{t("單桿")}</span>{breaks.map(group=><div key={group.playerId} className="match-sheet__breaks-player"><p><b>{name(group.playerId)}</b><small>{t("共 {breaks} 桿記錄", {breaks: group.values.length})}</small></p><ol>{group.values.map((value,index)=><li key={index} className={value>=100?"century":index===0?"top":undefined}>{value}</li>)}</ol></div>)}</div>}
    <MatchTagSection match={m} name={name}/>
    <p className="match-sheet__added">{t("加入日期")} · {new Date(m.createdAt).toLocaleString(INTL_LOCALE[t.locale])}</p>
    {canManage&&<div className="match-sheet__actions">
      <Button variant="secondary" onClick={leave(onEdit)}>{t("編輯")}</Button>
      <Button variant="danger" onClick={leave(onVoid)}>{t("刪除")}</Button>
    </div>}
  </Sheet>;
}
