"use client";
import { createContext,useCallback,useContext,useEffect,useId,useMemo,useRef,useState,type FormEvent,type ReactNode } from "react";
import { useT } from "../components/I18nProvider";
import { Button,InlineNotice } from "../components/ui/Primitives";
import { MATCH_TAG_PRESETS,PLAYER_TAG_PRESETS,TAG_LIMIT_PER_AUTHOR,TAG_MAX_LENGTH,TAG_TONE_TITLES,canTagMatch,commonPresets,editTagGroup,groupMatchTags,matchParticipants,removeTagGroup,summarisePlayerTags,tagSubjectOrder,validateTagLabel,type MatchTag,type TagGroup,type TagPreset,type TagRef } from "../../lib/match-tags";
import type { Match } from "./model";

/* 比賽標籤 on the client. One fetch per visit fills every match card; adding or taking back a tag is
   optimistic, because a tag is a one-tap gesture and a spinner on a chip would feel like a form. */

type MatchTagsValue={
  enabled:boolean;
  viewerId?:string;
  isAdmin:boolean;
  byMatch:Map<string,MatchTag[]>;
  all:MatchTag[];
  add:(matchId:string,playerId:string|null,label:string)=>Promise<string|null>;
  remove:(tag:MatchTag)=>Promise<string|null>;
  /** Reword or re-aim a chip for everyone who added it. */
  change:(from:TagRef,to:Pick<TagRef,"playerId"|"label">)=>Promise<string|null>;
  /** Take a chip away for everyone who added it. It goes from view at once and from the server when
   *  the undo window closes: other members' copies can't be re-created on their behalf afterwards. */
  removeGroup:(ref:TagRef)=>Promise<void>;
  undoRemove:()=>void;
  removing:TagRef|null;
  removeError:{matchId:string;text:string}|null;
};

const UNDO_MS=8000;

const EMPTY:MatchTagsValue={enabled:false,isAdmin:false,byMatch:new Map(),all:[],add:async()=>null,remove:async()=>null,change:async()=>null,removeGroup:async()=>{},undoRemove:()=>{},removing:null,removeError:null};
const MatchTagsContext=createContext<MatchTagsValue>(EMPTY);
export const useMatchTags=()=>useContext(MatchTagsContext);

export function MatchTagsProvider({signedIn,viewerId,isAdmin,children}:{signedIn:boolean;viewerId?:string;isAdmin:boolean;children:ReactNode}){
  const t=useT();
  const [tags,setTags]=useState<MatchTag[]>([]);
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{
    if(!signedIn)return;
    let live=true;
    fetch("/api/match-tags",{cache:"no-store"}).then(response=>response.ok?response.json():null).then((body:{tags?:MatchTag[];unavailable?:boolean}|null)=>{
      if(!live||!body)return;
      setTags(body.tags??[]);
      setEnabled(!body.unavailable);
    }).catch(()=>{/* Tags are garnish: a failed load leaves the cards exactly as they were. */});
    return()=>{live=false};
  },[signedIn]);
  const [removing,setRemoving]=useState<TagRef|null>(null);
  const [removeError,setRemoveError]=useState<MatchTagsValue["removeError"]>(null);
  const waiting=useRef<{ref:TagRef;timer:ReturnType<typeof setTimeout>}|null>(null);
  const sending=useRef<Promise<void>|null>(null);
  const send=useCallback(async(from:TagRef,to:Pick<TagRef,"playerId"|"label">|null)=>{
    const failure=to?t("未能更新標籤"):t("未能移除標籤。");
    try{
      // keepalive lets a removal still waiting out its undo window finish after the page is closed.
      const response=await fetch("/api/match-tags",{method:to?"PATCH":"DELETE",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify(to?{...from,to}:from)});
      const body=await response.json().catch(()=>({})) as {error?:string};
      if(!response.ok)return body.error??failure;
      setTags(current=>to?editTagGroup(current,from,to):removeTagGroup(current,from));
      return null;
    }catch{
      return failure;
    }
  },[t]);
  /** Sends the removal that is waiting, if any. Every other write calls this first, so the server sees
   *  them in the order they were made and a tag added back is not swept up by the earlier removal. */
  const flush=useCallback(async()=>{
    const held=waiting.current;
    if(held){
      waiting.current=null;
      clearTimeout(held.timer);
      sending.current=send(held.ref,null).then(text=>{
        setRemoving(null);
        if(text)setRemoveError({matchId:held.ref.matchId,text});
        sending.current=null;
      });
    }
    await sending.current;
  },[send]);
  useEffect(()=>{
    const leave=()=>void flush();
    window.addEventListener("pagehide",leave);
    return()=>window.removeEventListener("pagehide",leave);
  },[flush]);
  const removeGroup=useCallback(async(ref:TagRef)=>{
    setRemoveError(null);
    await flush();
    waiting.current={ref,timer:setTimeout(()=>void flush(),UNDO_MS)};
    setRemoving(ref);
  },[flush]);
  const undoRemove=useCallback(()=>{
    if(!waiting.current)return;
    clearTimeout(waiting.current.timer);
    waiting.current=null;
    setRemoving(null);
  },[]);
  const add=useCallback(async(matchId:string,playerId:string|null,label:string)=>{
    if(!viewerId)return t("請先連結球員檔案。");
    setRemoveError(null);
    await flush();
    const temp:MatchTag={id:`pending-${crypto.randomUUID()}`,matchId,playerId,label,authorId:viewerId,createdAt:new Date().toISOString()};
    setTags(current=>[...current,temp]);
    try{
      const response=await fetch("/api/match-tags",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({matchId,playerId,label})});
      const body=await response.json().catch(()=>({})) as {tag?:MatchTag;error?:string};
      if(!response.ok||!body.tag){setTags(current=>current.filter(tag=>tag.id!==temp.id));return body.error??t("未能加入標籤。")}
      const saved=body.tag;
      setTags(current=>[...current.filter(tag=>tag.id!==temp.id&&tag.id!==saved.id),saved]);
      return null;
    }catch{
      setTags(current=>current.filter(tag=>tag.id!==temp.id));
      return t("未能加入標籤。");
    }
  },[viewerId,t,flush]);
  const remove=useCallback(async(target:MatchTag)=>{
    setTags(current=>current.filter(tag=>tag.id!==target.id));
    if(target.id.startsWith("pending-"))return null;
    try{
      const response=await fetch(`/api/match-tags/${encodeURIComponent(target.id)}`,{method:"DELETE"});
      if(response.ok)return null;
      const body=await response.json().catch(()=>({})) as {error?:string};
      setTags(current=>[...current,target]);
      return body.error??t("未能移除標籤。");
    }catch{
      setTags(current=>[...current,target]);
      return t("未能移除標籤。");
    }
  },[t]);
  const change=useCallback(async(from:TagRef,to:Pick<TagRef,"playerId"|"label">)=>{
    setRemoveError(null);
    await flush();
    return send(from,to);
  },[flush,send]);
  const value=useMemo<MatchTagsValue>(()=>{
    const byMatch=new Map<string,MatchTag[]>();
    const visible=!signedIn?[]:removing?removeTagGroup(tags,removing):tags;
    for(const tag of visible){const list=byMatch.get(tag.matchId);if(list)list.push(tag);else byMatch.set(tag.matchId,[tag]);}
    return {enabled:signedIn&&enabled,viewerId,isAdmin,byMatch,all:visible,add,remove,change,removeGroup,undoRemove,removing,removeError};
  },[signedIn,tags,enabled,viewerId,isAdmin,add,remove,change,removeGroup,undoRemove,removing,removeError]);
  return <MatchTagsContext.Provider value={value}>{children}</MatchTagsContext.Provider>;
}

function chipText(t:ReturnType<typeof useT>,group:TagGroup,name?:(id:string)=>string){
  return group.playerId&&name?`${t(group.label)} · ${name(group.playerId)}`:t(group.label);
}

/** The card's glance: up to three chips, most-agreed first, then "+N". Read-only; the sheet edits. */
export function MatchTagStrip({match,name}:{match:Match;name:(id:string)=>string}){
  const t=useT();
  const {byMatch,viewerId}=useMatchTags();
  const groups=useMemo(()=>groupMatchTags(byMatch.get(match.id)??[],viewerId,matchParticipants(match)).sort((x,y)=>y.count-x.count),[byMatch,match,viewerId]);
  if(!groups.length)return null;
  const shown=groups.slice(0,3),more=groups.length-shown.length;
  return <ul className="match-tag-strip" aria-label={t("比賽標籤")}>
    {shown.map(group=><li key={`${group.playerId??""}-${group.label}`} className={`match-tag tone-${group.tone}`}>{chipText(t,group,name)}{group.count>1&&<b aria-label={t("{n} 人", {n: group.count})}>×{group.count}</b>}</li>)}
    {more>0&&<li className="match-tag is-more">+{more}</li>}
  </ul>;
}

/** Where a failed action was made, so its message lands beside it rather than at the section's end. */
type TagError={at:string;text:string};

/** The sheet's 標籤 section: tags grouped by who they are about, and — for the players who were
 *  there — a picker where one tap adds a tag and a second tap takes it back. */
export function MatchTagSection({match,name}:{match:Match;name:(id:string)=>string}){
  const t=useT();
  const {enabled,byMatch,all,viewerId,isAdmin,add,remove,change,removeGroup,undoRemove,removing,removeError}=useMatchTags();
  const headingId=useId(),inputId=useId(),hintId=useId(),errorId=useId(),undoId=useId();
  const sectionRef=useRef<HTMLElement>(null);
  const participants=useMemo(()=>matchParticipants(match),[match]);
  const editable=enabled&&canTagMatch(match,viewerId,isAdmin);
  const [composing,setComposing]=useState(false);
  const [subject,setSubject]=useState<string>("");
  const [draft,setDraft]=useState("");
  const [error,setError]=useState<TagError|null>(null);
  const [editing,setEditing]=useState(false);
  const [picked,setPicked]=useState<TagGroup|null>(null);
  const [saving,setSaving]=useState(false);
  const [showAll,setShowAll]=useState(false);
  // Chosen when the picker opens, so a tap never reshuffles the chips under the finger.
  const [common,setCommon]=useState<{player:TagPreset[];match:TagPreset[]}>({player:[],match:[]});
  const groups=useMemo(()=>groupMatchTags(byMatch.get(match.id)??[],viewerId,participants),[byMatch,match.id,viewerId,participants]);
  if(!enabled)return null;
  const wholeMatch={value:"",label:t("整場比賽")};
  const sections=[wholeMatch,...participants.map(id=>({value:id,label:name(id)}))].map(item=>({...item,groups:groups.filter(group=>(group.playerId??"")===item.value)})).filter(item=>item.groups.length);
  const order=tagSubjectOrder(match,viewerId);
  const subjects=[...order.map(id=>({value:id,label:id===viewerId?`${name(id)}${t("（你）")}`:name(id)})),wholeMatch];
  const subjectId=subject||null;
  const used=(byMatch.get(match.id)??[]).filter(tag=>tag.authorId===viewerId).length;
  const full=used>=TAG_LIMIT_PER_AUTHOR;
  const mineFor=(label:string)=>groups.find(group=>(group.playerId??"")===subject&&group.label===label)?.mine??null;
  const toggle=async(at:string,playerId:string|null,label:string,mine:MatchTag|null)=>{
    setError(null);
    const text=mine?await remove(mine):await add(match.id,playerId,label);
    if(text)setError({at,text});
    return !text;
  };
  const openComposer=()=>{
    setError(null);setShowAll(false);setSubject(order[0]??"");
    setCommon({player:commonPresets(PLAYER_TAG_PRESETS,all,true),match:commonPresets(MATCH_TAG_PRESETS,all,false)});
    setComposing(true);
  };
  const submit=async(event:FormEvent)=>{
    event.preventDefault();
    const checked=validateTagLabel(draft);
    if(!checked.ok){setError({at:"field",text:t(checked.error)});return}
    if(mineFor(checked.label)){setDraft("");return}
    if(full)return;
    setDraft("");
    // A failed save gives the words back, unless something new has been typed meanwhile.
    if(!await toggle("field",subjectId,checked.label,null))setDraft(current=>current||checked.label);
  };
  /* Editing borrows the composer's subject and text field: pick a chip, change what it says or who it
     is about, save. A preset typed in the viewer's language goes back to its stored key. */
  const pick=(group:TagGroup)=>{setPicked(group);setSubject(group.playerId??"");setDraft(t(group.label));setError(null)};
  const stopEditing=()=>{setEditing(false);setPicked(null);setSubject("");setDraft("");setError(null)};
  const applyChange=async(to:Pick<TagRef,"playerId"|"label">)=>{
    if(!picked)return;
    setSaving(true);setError(null);
    const text=await change({matchId:match.id,playerId:picked.playerId,label:picked.label},to);
    setSaving(false);
    if(text){setError({at:"save",text});return}
    setPicked(null);setSubject("");setDraft("");
  };
  const removePicked=async()=>{
    if(!picked)return;
    setSaving(true);setError(null);
    await removeGroup({matchId:match.id,playerId:picked.playerId,label:picked.label});
    setSaving(false);
    setPicked(null);setSubject("");setDraft("");
    if(groups.length<=1)setEditing(false);
  };
  const saveEdit=async(event:FormEvent)=>{
    event.preventDefault();
    if(!picked)return;
    const typed=draft.trim();
    const preset=[...PLAYER_TAG_PRESETS,...MATCH_TAG_PRESETS].find(item=>t(item.label)===typed);
    const label=typed===t(picked.label)?picked.label:preset?.label;
    if(label){await applyChange({playerId:subjectId,label});return}
    const checked=validateTagLabel(draft);
    if(!checked.ok){setError({at:"field",text:t(checked.error)});return}
    await applyChange({playerId:subjectId,label:checked.label});
  };
  const notice=(at:string)=>error?.at===at&&<InlineNotice tone="danger" title={t("未能更新標籤")}>{error.text}</InlineNotice>;
  const fieldError=error?.at==="field"&&<small id={errorId} role="alert" className="match-tags__error">{error.text}</small>;
  const fieldA11y=(hint:boolean)=>({"aria-invalid":fieldError?true as const:undefined,"aria-describedby":[hint?hintId:null,fieldError?errorId:null].filter(Boolean).join(" ")||undefined});
  const limitNote=full&&<p className="match-tags__hint" role="status">{t("你已加滿 {n} 個標籤，取消一個才可再加。", {n: TAG_LIMIT_PER_AUTHOR})}</p>;
  const targets=(id:string)=><>
    <span className="match-tags__field-label" id={id}>{t("標籤對象")}</span>
    <div className="match-tags__targets" role="group" aria-labelledby={id}>{subjects.map(item=>
      <button type="button" key={item.value||"match"} className="ds-filter-chip" aria-pressed={subject===item.value} onClick={()=>{setSubject(item.value);setError(null)}}>{item.label}</button>)}</div>
  </>;
  const presetChips=(presets:TagPreset[],at:string)=><><div className="match-tags__presets">{presets.map(({label,tone})=>{
    const mine=mineFor(label);
    return <button type="button" key={label} className={`match-tag tone-${tone}${mine?" is-mine":""}`} aria-pressed={Boolean(mine)} disabled={full&&!mine} onClick={()=>void toggle(at,subjectId,label,mine)}>{t(label)}</button>;
  })}</div>{notice(at)}</>;
  const presets=subject?PLAYER_TAG_PRESETS:MATCH_TAG_PRESETS;
  const justRemoved=removing?.matchId===match.id?removing:null;
  return <section className="match-tags" ref={sectionRef} tabIndex={-1} aria-labelledby={headingId}>
    <div className="match-tags__head">
      <span id={headingId} className="match-sheet__label">{t("標籤")}</span>
      {editable&&!composing&&!editing&&<div className="match-tags__actions">
        {groups.length>0&&<Button type="button" variant="quiet" className="match-tags__add" onClick={()=>{setError(null);setEditing(true)}}>{t("編輯標籤")}</Button>}
        <Button type="button" variant="quiet" className="match-tags__add" onClick={openComposer}>{t("＋ 加標籤")}</Button>
      </div>}
      {editable&&editing&&<Button type="button" variant="quiet" className="match-tags__add" disabled={saving} onClick={stopEditing}>{t("完成")}</Button>}
    </div>
    {/* The form that had focus has just closed; the undo takes focus and says what went. */}
    {editable&&justRemoved&&<div className="match-tags__undo">
      <span id={undoId}>{t("已移除「{label}」", {label: t(justRemoved.label)})}</span>
      <Button type="button" variant="secondary" autoFocus aria-describedby={undoId} onClick={()=>{undoRemove();sectionRef.current?.focus()}}>{t("復原")}</Button>
    </div>}
    {removeError?.matchId===match.id&&<InlineNotice tone="danger" title={t("未能更新標籤")}>{removeError.text}</InlineNotice>}
    {sections.length?sections.map(section=><div className="match-tags__group" key={section.value||"match"}>
      <span className="match-tags__subject">{section.label}</span>
      <div className="match-tags__chips">{section.groups.map(group=>{
        const text=<>{t(group.label)}{group.count>1&&<b>×{group.count}</b>}</>;
        if(editable&&editing)return <button type="button" key={group.label} disabled={saving} className={`match-tag is-editable tone-${group.tone}${picked?.label===group.label&&picked.playerId===group.playerId?" is-picked":""}`}
          aria-pressed={picked?.label===group.label&&picked.playerId===group.playerId} aria-label={t("編輯標籤「{label}」", {label: t(group.label)})} onClick={()=>pick(group)}>{text}</button>;
        return editable
          ?<button type="button" key={group.label} className={`match-tag tone-${group.tone}${group.mine?" is-mine":""}`} aria-pressed={Boolean(group.mine)} disabled={full&&!group.mine}
            aria-label={group.mine?t("取消你的標籤「{label}」", {label: t(group.label)}):t("同意標籤「{label}」", {label: t(group.label)})}
            onClick={()=>void toggle(`chips:${section.value}`,group.playerId,group.label,group.mine)}>{text}</button>
          :<span key={group.label} className={`match-tag tone-${group.tone}`}>{text}</span>;
      })}</div>
      {notice(`chips:${section.value}`)}
    </div>):<p className="match-tags__empty">{editable?t("尚未有標籤。可記下遲到、袋口緊等情況，方便日後約戰參考。"):t("尚未有標籤。")}</p>}
    {editable&&!editing&&!composing&&limitNote}
    {editable&&editing&&!picked&&sections.length>0&&<p className="match-tags__hint">{t("點選標籤即可修改或移除。")}</p>}
    {editable&&editing&&picked&&<form className="match-tags__composer" onSubmit={saveEdit}>
      <div className="match-tags__custom">
        <label htmlFor={inputId} className="match-tags__field-label">{t("標籤內容")}</label>
        <div className="match-tags__custom-row"><input id={inputId} value={draft} {...fieldA11y(picked.count>1)} onChange={event=>{setDraft(event.target.value);setError(null)}}/></div>
        {fieldError}
      </div>
      {targets(`${headingId}-edit-target`)}
      {picked.count>1&&<small id={hintId} className="match-tags__hint">{t("有 {n} 人加了這個標籤，修改或移除會一併更新。", {n: picked.count})}</small>}
      {notice("save")}
      <div className="match-tags__edit-actions">
        <Button type="button" variant="danger" disabled={saving} onClick={()=>void removePicked()}>{t("移除")}</Button>
        <Button type="submit" disabled={saving||!draft.trim()}>{t("儲存")}</Button>
      </div>
    </form>}
    {!editable&&match.status!=="void"&&<p className="match-tags__hint">{t("只有參與這場比賽的球員或管理員可編輯標籤。")}</p>}
    {editable&&composing&&<form className="match-tags__composer" onSubmit={submit}>
      {targets(`${headingId}-target`)}
      <div className="match-tags__presets-head">
        <span className="match-tags__field-label" id={`${headingId}-presets`}>{showAll?t("所有標籤"):t("常用標籤")}</span>
        <span className="match-tags__count">{t("已加 {n}/{max}", {n: used,max: TAG_LIMIT_PER_AUTHOR})}</span>
      </div>
      {limitNote}
      <div className="match-tags__preset-groups" role="group" aria-labelledby={`${headingId}-presets`}>{showAll
        ?TAG_TONE_TITLES.map(([tone,title])=><div key={tone} className="match-tags__group" role="group" aria-label={t(title)}>
          <span className="match-tags__subject" aria-hidden="true">{t(title)}</span>
          {presetChips(presets.filter(preset=>preset.tone===tone),`preset:${tone}`)}
        </div>)
        :<div className="match-tags__group">{presetChips(subject?common.player:common.match,"preset")}</div>}</div>
      <div className="match-tags__more"><Button type="button" variant="quiet" className="match-tags__add" aria-expanded={showAll} onClick={()=>{setError(null);setShowAll(value=>!value)}}>{showAll?t("收起"):t("更多標籤")}</Button></div>
      <div className="match-tags__custom">
        <label htmlFor={inputId} className="match-tags__field-label">{t("自訂標籤")}</label>
        <div className="match-tags__custom-row">
          <input id={inputId} value={draft} maxLength={TAG_MAX_LENGTH} placeholder={t("例如：走位準")} {...fieldA11y(true)} onChange={event=>{setDraft(event.target.value);setError(null)}}/>
          <Button type="submit" variant="secondary" disabled={full||!draft.trim()}>{t("加入")}</Button>
        </div>
        {fieldError}
        <small id={hintId} className="match-tags__hint">{subject?t("標籤會顯示在 {name} 的球員卡上，所有會員可見。", {name: name(subject)}):t("關於球枱、場地或比賽本身的標籤。")}</small>
      </div>
      <div className="match-tags__done"><Button type="button" variant="secondary" onClick={()=>{setComposing(false);setError(null);setDraft("")}}>{t("完成")}</Button></div>
    </form>}
  </section>;
}

/** The profile's 球友標籤: what clubmates have said about this player, counted once per match. */
export function PlayerTagSummary({playerId}:{playerId:string}){
  const t=useT();
  const {enabled,all}=useMatchTags();
  const summary=useMemo(()=>summarisePlayerTags(all,playerId),[all,playerId]);
  if(!enabled||!summary.length)return null;
  return <section className="profile-section player-tags">
    <div className="profile-section-head"><div><p className="kicker">{t("球友評價")}</p><h3>{t("球友標籤")}</h3></div></div>
    <ul className="player-tags__list">{summary.slice(0,10).map(item=><li key={item.label} className={`match-tag tone-${item.tone}`}>{t(item.label)}<b aria-label={t("{n} 場比賽", {n: item.matches})}>×{item.matches}</b></li>)}</ul>
    <p className="player-tags__note">{t("由同場球員在賽後加上，按場次計算。")}</p>
  </section>;
}
