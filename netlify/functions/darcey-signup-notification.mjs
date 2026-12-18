import { createHash } from "node:crypto";
import { GUIDE_CONFIG } from "./_analytics/config.mjs";

const origin="https://darceydeetz.com";
const recipient="john@darceydeetz.com";
const labels={residential:"Homes & Condos",orps:"ORPS RV Lots",guide:"My Desert Guide monthly updates"};
const pageChoices={"/":["residential","orps","guide"],"/homes":["residential"],"/orps-listings/":["orps"]};
const allowedHeaders={"access-control-allow-origin":origin,"vary":"Origin","cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
function answer(status,message) { return Response.json({message},{status,headers:allowedHeaders}); }
export const config={path:"/api/darcey-signup-notification",rateLimit:{windowLimit:5,windowSize:180,aggregateBy:["ip","domain"]}};
async function read(req){
 const reader=req.body?.getReader(); if(!reader)throw Error("body");
 const chunks=[];let count=0;try{
  for(;;){const r=await reader.read();if(r.done)break;count+=r.value.length;if(count>2048){await reader.cancel();throw Error("size");}chunks.push(Buffer.from(r.value));}
 }finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export default async function handler(req) {
 if(new URL(req.url).pathname!==config.path || req.headers.get("Origin")!==origin)return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{...allowedHeaders,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Content-Type","access-control-max-age":"600"}});
 if(req.method!=="POST"||!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")??""))return answer(405,"Use the signup form.");
 let p;try{p=await read(req);}catch{return answer(400,"Try again.");}
 if(!p||typeof p!=="object"||Array.isArray(p))return answer(400,"Try again.");
 if(p.website)return answer(202,"Received.");
 const email=typeof p.email==="string"?p.email.trim().toLowerCase():"";const k=p.kinds, allowed=Object.hasOwn(pageChoices,p.page)?pageChoices[p.page]:null;
 if(p.consent!==true||email.length>254||!(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(email))||!allowed||!Array.isArray(k)||!k.length||k.length>3||new Set(k).size!==k.length||!k.every(x=>allowed.includes(x)))return answer(400,"Enter your email and choose the updates you want.");
 const key=process.env.RESEND_API_KEY;
 if(!key)return answer(503,"We couldn’t send your request. Try again or email Darcey directly.");
 try {
  const fingerprint=createHash("sha256").update(JSON.stringify([email,[...k].sort(),p.page])).digest("hex");
  const res=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"darcey-signup-"+fingerprint},body:JSON.stringify({
   from:GUIDE_CONFIG.fromEmail,to:[recipient],subject:"New signup from Darcey’s website",
   text:"New website signup\n\nEmail: "+email+"\nSelected: "+k.map(x=>labels[x]).join(", ")+"\nPage: "+origin+p.page+"\n\nBefore adding this contact or emailing them, check all known opt-outs and aliases. Only use the selections shown. No confirmation was sent to the visitor."
  }),signal:AbortSignal.timeout(7000)});
  if(!res.ok||typeof (await res.json())?.id!=="string")return answer(503,"We couldn’t send your request. Try again or email Darcey directly.");
  return answer(200,"Thanks. We received your request.");
 }catch{return answer(503,"We couldn’t send your request. Try again or email Darcey directly.");}
}
