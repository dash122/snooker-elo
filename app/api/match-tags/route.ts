import { requireMember } from "../../../db/auth";
import { MatchTagError, addMatchTag, isMissingTable, listMatchTags } from "../../../db/match-tags.pg";
import { getTranslator } from "../../../lib/i18n/server";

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
