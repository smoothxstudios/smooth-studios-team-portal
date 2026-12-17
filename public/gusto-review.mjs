/** Read-only local relay for the Smooth Studios owner. Requires Node 22 and Gusto CLI.
 * No tokens enter the browser. One use, bound to the loopback interface, expires in 5 minutes.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
const [from, to] = process.argv.slice(2);
const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
if (!date(from) || !date(to) || from > to || Date.parse(to)-Date.parse(from)>90*86400000) {
  throw Error("Run node gusto-review.mjs YYYY-MM-DD YYYY-MM-DD for up to 90 days.");
}
function read(args) {
  const result=JSON.parse(execFileSync("gusto",[...args,"--all","--json"],{
    timeout:45000,encoding:"utf8",maxBuffer:8*1024*1024,stdio:["ignore","pipe","ignore"]
  }));
  if (!result.ok || result.next) throw Error("Incomplete Gusto report");
  return result.data;
}
let report;
try {
  const names = new Map(read(["contractor","list"]).map(c=>[c.uuid,
    (c.type==="Business" && c.business_name) || [c.first_name,c.last_name].filter(Boolean).join(" ") || c.business_name]));
  const groups=read(["contractor-payment","list","--start-date",from,"--end-date",to]).contractor_payments;
  const payments=groups.flatMap(group=>(group.payments??[group]).map(p=>{
    const id=p.contractor_uuid||group.contractor_uuid;
    return {uuid:p.uuid,contractor_uuid:id,name:names.get(id),wage_total:p.wage_total,date:p.date,status:p.status};
  }));
  report=JSON.stringify({ok:true,from,to,data:{contractor_payments:payments}});
} catch {
  console.error("Could not read Gusto. Check gusto auth whoami, the company selection and the date range.");
  process.exit(1);
}
const origin="https://dashboard.smoothstudios.co";
const code=randomBytes(18).toString("hex");
const server=createServer((req,res)=>{
  if (req.headers.origin!==origin || req.headers.host!=="127.0.0.1:43761" || req.url!=="/review") {
    res.writeHead(403).end();return;
  }
  res.setHeader("Access-Control-Allow-Origin",origin);
  res.setHeader("Cache-Control","no-store");
  if(req.method==="OPTIONS"){
    res.writeHead(204,{"Access-Control-Allow-Methods":"GET","Access-Control-Allow-Headers":"X-Review-Code","Access-Control-Allow-Private-Network":"true"}).end();return;
  }
  if(req.method!=="GET" || req.headers["x-review-code"]!==code || !report){
    res.writeHead(403).end();return;
  }
  res.writeHead(200,{"Content-Type":"application/json"}).end(report);
  report=null;
  server.close();
});
server.listen(43761,"127.0.0.1",()=>{
  console.log("On this computer, enter this one-time code in Studio Dashboard → Payouts → Check Gusto contractor payments. Do not share it.\n"+code);
  setTimeout(()=>server.close(),300000).unref();
});
