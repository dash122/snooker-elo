import { requireMember } from "../../../../db/auth";
import { MatchTagError, removeMatchTag } from "../../../../db/match-tags.pg";
import { getTranslator } from "../../../../lib/i18n/server";

export async function DELETE(_request:Request,{params}:{params:Promise<{id:string}>}){
  const { t } = await getTranslator();
  const member=await requireMember();
  if(!member)return Response.json({error:t("請先登入。")},{status:401});
  const {id}=await params;
  try{
    await removeMatchTag({actorId:member.statePlayerId,isAdmin:member.role==="admin",id});
    return Response.json({ok:true});
  }catch(error){
    if(error instanceof MatchTagError)return Response.json({error:t(error.message)},{status:error.status});
    return Response.json({error:t("未能移除標籤。")},{status:500});
  }
}
