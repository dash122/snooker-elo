import { requireMember } from "../../../db/auth";
import { MatchTagError, addMatchTag, editMatchTag, isMissingTable, listMatchTags, removeMatchTagGroup } from "../../../db/match-tags.pg";
import { getTranslator } from "../../../lib/i18n/server";
import { msg } from "../../../lib/i18n/translate";

/* 比賽標籤. Signed-in members only, reads included: a tag like 遲到 is fine among clubmates and not
   something the open web needs to see next to someone's name. */

export async function GET(){
  const member=await requireMember();
  if(!member)return Response.json({tags:[]},{headers:{"cache-control":"no-store"}});
  try{
    return Response.json({tags:await listMatchTags()},{headers:{"cache-control":"no-store"}});
  }catch(error){
    if(isMissingTable(error))return Response.json({tags:[],unavailable:true},{headers:{"cache-control":"no-store"}});
    throw error;
  }
}

export async function POST(request:Request){
  const { t } = await getTranslator();
  const member=await requireMember();
  if(!member)return Response.json({error:t("請先登入。")},{status:401});
  try{
    const body=await request.json() as {matchId?:unknown;playerId?:unknown;label?:unknown};
    const matchId=typeof body.matchId==="string"?body.matchId.trim():"";
    if(!matchId)return Response.json({error:t("找不到這場比賽。")},{status:400});
    const playerId=typeof body.playerId==="string"&&body.playerId.trim()?body.playerId.trim():null;
    const tag=await addMatchTag({actorId:member.statePlayerId,isAdmin:member.role==="admin",matchId,playerId,label:body.label});
    return Response.json({tag},{status:201});
  }catch(error){
    if(error instanceof MatchTagError)return Response.json({error:t(error.message)},{status:error.status});
    if(isMissingTable(error))return Response.json({error:t("標籤功能暫時未能使用。")},{status:503});
    return Response.json({error:t("未能加入標籤。")},{status:500});
  }
}

const text=(value:unknown)=>typeof value==="string"?value.trim():"";

/** A chip is named by what it says and who it is about, because one chip can be several members' copies. */
function tagRef(body:{matchId?:unknown;playerId?:unknown;label?:unknown}){
  const matchId=text(body.matchId),label=text(body.label);
  return matchId&&label?{matchId,label,playerId:text(body.playerId)||null}:null;
}

async function changeTag(request:Request,failure:string,change:(actor:{actorId:string|undefined;isAdmin:boolean},ref:NonNullable<ReturnType<typeof tagRef>>,body:Record<string,unknown>)=>Promise<void>){
  const { t } = await getTranslator();
  const member=await requireMember();
  if(!member)return Response.json({error:t("請先登入。")},{status:401});
  try{
    const body=await request.json() as Record<string,unknown>;
    const ref=tagRef(body);
    if(!ref)return Response.json({error:t("找不到這個標籤。")},{status:400});
    await change({actorId:member.statePlayerId,isAdmin:member.role==="admin"},ref,body);
    return Response.json({ok:true});
  }catch(error){
    if(error instanceof MatchTagError)return Response.json({error:t(error.message)},{status:error.status});
    return Response.json({error:t(failure)},{status:500});
  }
}

export async function PATCH(request:Request){
  return changeTag(request,msg("未能更新標籤"),(actor,ref,body)=>{
    const to=(body.to??{}) as {playerId?:unknown;label?:unknown};
    return editMatchTag(actor,ref,{playerId:text(to.playerId)||null,label:to.label});
  });
}

export async function DELETE(request:Request){
  return changeTag(request,msg("未能移除標籤。"),(actor,ref)=>removeMatchTagGroup(actor,ref));
}
