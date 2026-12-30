"use client";
import {cloneElement,isValidElement,useId,useLayoutEffect,useRef,useState,type ReactElement} from "react";
import type {AnchorHTMLAttributes,ButtonHTMLAttributes,CSSProperties,HTMLAttributes,InputHTMLAttributes,ReactNode} from "react";
import Link from "next/link";
import { useT } from "../I18nProvider";
type ButtonVariant="primary"|"featured"|"secondary"|"quiet"|"danger";
type ButtonProps=ButtonHTMLAttributes<HTMLButtonElement>&{variant?:ButtonVariant;loading?:boolean};
export function Button({variant="primary",loading=false,disabled,className="",children,...props}:ButtonProps){
  const t = useT();return <button {...props} disabled={disabled||loading} aria-busy={loading||undefined} className={`ds-button ds-button--${variant} ${className}`.trim()}>{loading&&<span className="ds-spinner" aria-hidden="true"/>}<span>{loading?t("處理中…"):children}</span></button>}
export function ButtonLink({variant="primary",className="",children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>&{href:string;variant?:ButtonVariant}){return <Link {...props} className={`ds-button ds-button--${variant} ${className}`.trim()}><span>{children}</span></Link>}
export function IconButton({label,className="",children,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{label:string;children:ReactNode}){return <button {...props} aria-label={label} className={`ds-icon-button ${className}`.trim()}>{children}</button>}
export function Surface({tone="primary",as:Tag="section",padded=true,className="",...props}:HTMLAttributes<HTMLElement>&{tone?:"primary"|"raised"|"featured";as?:"section"|"article"|"li"|"div"|"button";padded?:boolean}){return <Tag {...props} className={`ds-surface ds-surface--${tone}${padded?"":" ds-surface--unpadded"} ${className}`.trim()}/>}
/** A choice/filter group, not tabs: every enabled button stays in the Tab order. */
export function SegmentedControl({label,value,items,onChange}:{label:string;value:string;items:{value:string;label:string;disabled?:boolean}[];onChange:(value:string)=>void}){
  const activeIndex=items.findIndex(item=>item.value===value);
  if(!items.length)return null;
  const gap=4;
  const motionStyle={"--segment-width":`calc((100% - ${(items.length+1)*gap}px) / ${items.length})`,"--segment-translate":`calc(${Math.max(0,activeIndex)*100}% + ${Math.max(0,activeIndex)*gap}px)`} as CSSProperties;
  return <div className="ds-segmented" role="group" aria-label={label} style={motionStyle}><i className="ds-segmented__indicator" hidden={activeIndex<0} aria-hidden="true"/>{items.map(item=><button key={item.value} type="button" aria-pressed={value===item.value} disabled={item.disabled} onClick={()=>onChange(item.value)}><span>{item.label}</span></button>)}</div>;
}
/** Filter chips: pick one from a short list. Lighter than SegmentedControl, and it wraps instead of squeezing. */
export function ChipGroup({label,value,items,onChange,className=""}:{label:string;value:string;items:{value:string;label:ReactNode;disabled?:boolean}[];onChange:(value:string)=>void;className?:string}){
  return <div className={`ds-chip-group ${className}`.trim()} role="group" aria-label={label}>{items.map(item=><button key={item.value} type="button" className="ds-filter-chip" aria-pressed={value===item.value} disabled={item.disabled} onClick={()=>onChange(item.value)}>{item.label}</button>)}</div>;
}
export const SearchIcon=()=><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>;
/** The one search box. Pass input props for a plain search; pass children to put a combobox or chips in the same shell. */
export function SearchField({label,className="",children,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,"type"|"children">&{label?:string;children?:ReactNode}){
  const classes=`ds-search ${className}`.trim();
  if(children)return <div className={classes}><SearchIcon/>{children}</div>;
  return <label className={classes}><SearchIcon/><input {...props} type="search" autoComplete="off" aria-label={label}/></label>;
}
/** The small label above a list section (iOS grouped-list style). Sticky by default, so a long list keeps its place. */
export function SectionLabel({children,meta,sticky=true,className=""}:{children:ReactNode;meta?:ReactNode;sticky?:boolean;className?:string}){
  return <h3 className={`ds-section-label${sticky?" is-sticky":""} ${className}`.trim()}><span>{children}</span>{meta!=null&&<small>{meta}</small>}</h3>;
}
export function SlidingToggleGroup({as:Tag="div",className="",children,style,...props}:HTMLAttributes<HTMLElement>&{as?:"div"|"nav"}){const ref=useRef<HTMLElement|null>(null);const [thumb,setThumb]=useState({x:0,y:0,width:0,height:0});useLayoutEffect(()=>{const group=ref.current;if(!group)return;const measure=()=>{const active=group.querySelector<HTMLElement>('button.active,button[aria-selected="true"],button[aria-pressed="true"],a[aria-current="page"]');if(active)setThumb({x:active.offsetLeft,y:active.offsetTop,width:active.offsetWidth,height:active.offsetHeight})};measure();const observer=new ResizeObserver(measure);observer.observe(group);return()=>observer.disconnect()},[children]);const motionStyle={...style,"--toggle-x":`${thumb.x}px`,"--toggle-y":`${thumb.y}px`,"--toggle-width":`${thumb.width}px`,"--toggle-height":`${thumb.height}px`} as CSSProperties;return <Tag {...props} ref={node=>{ref.current=node}} className={`sliding-toggle-group ${className}`.trim()} style={motionStyle}><i className="sliding-toggle-thumb" aria-hidden="true"/>{children}</Tag>}
export type FieldControlProps={id:string;"aria-describedby"?:string;"aria-invalid"?:true};
/* Label + control + hint + error with the accessible wiring done once. A native
   <input>/<select>/<textarea> child is linked automatically; any other control
   (a combobox, a date picker, a custom widget) takes a render function and spreads
   the props it is given onto its focusable element. The hint stays visible while an
   error shows, and both are announced through aria-describedby. */
export function FormField({label,hint,error,className="",children}:{label:ReactNode;hint?:ReactNode;error?:ReactNode;className?:string;children:ReactNode|((control:FieldControlProps)=>ReactNode)}){
  const controlId=useId(),hintId=useId(),errorId=useId();
  const own=isValidElement(children)?(children.props as {"aria-describedby"?:string}):{};
  const describedBy=[own["aria-describedby"],hint?hintId:null,error?errorId:null].filter(Boolean).join(" ")||undefined;
  const a11y={"aria-describedby":describedBy,"aria-invalid":error?true as const:undefined};
  const classes=`ds-field${error?" ds-field--error":""} ${className}`.trim();
  const messages=<>{hint&&<small id={hintId} className="ds-field__hint">{hint}</small>}{error&&<small id={errorId} className="ds-field__error">{error}</small>}</>;
  if(typeof children==="function")return <div className={classes}><label htmlFor={controlId}>{label}</label>{children({id:controlId,...a11y})}{messages}</div>;
  const control=isValidElement(children)&&typeof children.type==="string"&&["input","select","textarea"].includes(children.type)
    ?cloneElement(children as ReactElement<Record<string,unknown>>,{...a11y,"aria-invalid":a11y["aria-invalid"]??(children.props as {"aria-invalid"?:boolean})["aria-invalid"]}):children;
  return <label className={classes}><span>{label}</span>{control}{messages}</label>;
}
export function EmptyState({title,description,action}:{title:string;description:string;action?:ReactNode}){return <div className="ds-empty"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M9 12h6M12 9v6"/></svg><h3>{title}</h3><p>{description}</p>{action}</div>}
export function InlineNotice({tone="info",title,children}:{tone?:"info"|"success"|"warning"|"danger";title:string;children:ReactNode}){return <div className={`ds-notice ds-notice--${tone}`} role={tone==="danger"?"alert":"status"}><i aria-hidden="true"/><div><b>{title}</b><span>{children}</span></div></div>}
export function Skeleton({width="100%",height="1rem",className=""}:{width?:string;height?:string;className?:string}){return <span className={`ds-skeleton ${className}`.trim()} aria-hidden="true" style={{width,height}}/>}
export function StatTile({label,value,className=""}:{label:ReactNode;value:ReactNode;className?:string}){return <div className={`ds-stat-tile ${className}`.trim()}><small>{label}</small><b>{value}</b></div>}
export function ChipRow({items,className=""}:{items:string[];className?:string}){if(!items.length)return null;return <div className={`ds-chip-row ${className}`.trim()}>{items.map(item=><span key={item} className="ds-chip">{item}</span>)}</div>}
export function Chip({tone="neutral",className="",children,...props}:HTMLAttributes<HTMLSpanElement>&{tone?:"neutral"|"accent"|"success"|"warning"|"danger"}){return <span {...props} className={`ds-chip ds-chip--${tone} ${className}`.trim()}>{children}</span>}
