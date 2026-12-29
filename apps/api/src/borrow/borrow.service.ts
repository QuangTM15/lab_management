import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service";
import { audit, id, recheck, recheckRead, type Signed, type Tx } from "../auth/policy";
import { requireZoneAccess } from "../auth/zone.policy";
const qty=z.number().int().min(0).max(2147483647);
const note=z.string().trim().max(2000).refine(s=>!s.includes("\0"));
const create=z.strictObject({batchId:id,purpose:note.refine(s=>s.length>0),dueDate:z.iso.date(),items:z.array(z.strictObject({inventoryId:id,quantity:qty.min(1)})).min(1).max(100)});
const action=z.strictObject({operationId:id,action:z.enum(["APPROVE","APPROVE_HANDOVER","REJECT","CANCEL","HANDOVER","RETURN"]),note:note.optional(),items:z.array(z.strictObject({itemId:id,returned:qty,damaged:qty,lost:qty})).max(100).optional()});
export const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Ho_Chi_Minh"}).format(new Date());
const include={zone:true,requester:{select:{id:true,name:true}},approver:{select:{id:true,name:true}},items:true,events:{include:{actor:{select:{name:true}}},orderBy:{createdAt:"asc" as const}}} as const;
function parse<T>(schema:z.ZodType<T>,body:unknown):T {const r=schema.safeParse(body);if(!r.success)throw new BadRequestException("Dữ liệu mượn trả không hợp lệ.");return r.data;}
async function event(tx:Tx,requestId:string,actorId:string,action:string,operationId:string,note?:string,details?:object){
 const data=JSON.parse(JSON.stringify(details??{}));
 await tx.borrowEvent.create({data:{requestId,actorId,action,operationId,note,details:data}});
 await audit(tx,actorId,requestId,JSON.stringify({schemaVersion:1,module:"BORROW",event:action,requestId,operationId,note,details:data}));
}
async function eligibleApprover(tx: Tx, userId: string, zoneId: string) {
  return !!(await tx.user.findFirst({where:{id:userId,state:"ACTIVE",OR:[
    {role:"ADMIN"},{role:"MANAGER",assignments:{some:{zoneId}}}
  ]},select:{id:true}}));
}
@Injectable()
export class BorrowService {
 constructor(private readonly db:PrismaService){}
 list(r:Signed,manage:boolean){return this.db.$transaction(async tx=>{
 const u=await recheckRead(tx,r);if(manage&&u.role==="MEMBER")throw new ForbiddenException();
 const rows = await tx.borrowRequest.findMany({where:manage?(u.role==="ADMIN"?{}:{zone:{managers:{some:{userId:u.id}}}}):{requesterId:u.id},include,orderBy:{createdAt:"desc"}});
 const relevant = new Set(["APPROVED","BORROWED","PARTIALLY_RETURNED"]);
 const approverIds = manage && u.role === "ADMIN" ? [...new Set(rows.filter(p => p.approverId && relevant.has(p.status)).map(p => p.approverId!))] : [];
 const approvers = approverIds.length ? await tx.user.findMany({
   where:{id:{in:approverIds},state:"ACTIVE",role:{in:["ADMIN","MANAGER"]}},
   select:{id:true,role:true,assignments:{select:{zoneId:true}}},
 }) : [];
 const byId = new Map(approvers.map(a=>[a.id,a]));
 return rows.map(p=>{
   const approver = p.approverId ? byId.get(p.approverId) : undefined;
   const eligible = approver && (approver.role==="ADMIN" || approver.assignments.some(a=>a.zoneId===p.zoneId));
   return {...p,canProcess:manage && relevant.has(p.status) && p.requesterId!==u.id &&
     (p.status!=="APPROVED" || p.approverId===u.id || (u.role==="ADMIN" && p.approverId!==null && !eligible))};
 });
 });}
 create(r:Signed,body:unknown){const d=parse(create,body);return this.db.$transaction(async tx=>{
 const u=await recheck(tx,r);const old=await tx.borrowRequest.findMany({where:{batchId:d.batchId,requesterId:u.id},include});if(old.length)return old;
 const outstanding = await tx.borrowRequest.count({ where: { requesterId: u.id, status: { in: ["PENDING","APPROVED","BORROWED","PARTIALLY_RETURNED"] } } });
 if(outstanding>=50)throw new ConflictException("Bạn có quá nhiều phiếu đang mở.");
 if(d.dueDate<today())throw new BadRequestException("Hạn trả không được ở quá khứ.");
 const ids=d.items.map(i=>i.inventoryId);if(new Set(ids).size!==ids.length)throw new BadRequestException("Linh kiện trùng.");
 const stocks=await tx.inventory.findMany({where:{id:{in:ids},active:true,component:{active:true}},include:{component:true}});
 if(stocks.length!==ids.length)throw new ConflictException("Linh kiện không còn hoạt động.");
 const groups=new Map<string,typeof stocks>();
 for(const s of stocks){const q=d.items.find(i=>i.inventoryId===s.id)!.quantity;if(s.available===null||s.available-s.reserved<q)throw new ConflictException(`Không đủ tồn kho: ${s.component.name}`);groups.set(s.zoneId,[...(groups.get(s.zoneId)??[]),s]);}
 const result=[];for(const [zoneId,rows] of groups){const key=randomUUID();const record=await tx.borrowRequest.create({data:{id:key,code:`BR-${today().slice(0,4)}-${key.slice(0,8).toUpperCase()}`,batchId:d.batchId,requesterId:u.id,zoneId,purpose:d.purpose,dueDate:new Date(d.dueDate),items:{create:rows.map(s=>({inventoryId:s.id,name:s.component.name,unit:s.component.unit,quantity:d.items.find(i=>i.inventoryId===s.id)!.quantity}))}},include});await event(tx,key,u.id,"CREATE",randomUUID(),d.purpose,{items:record.items});result.push(record);}return result;
 },{timeout:30000});}
 act(r:Signed,key:string,body:unknown){if(!id.safeParse(key).success)throw new BadRequestException();const d=parse(action,body);return this.db.$transaction(async tx=>{
 const u=await recheck(tx,r);const p=await tx.borrowRequest.findUnique({where:{id:key},include});if(!p)throw new NotFoundException();
 const own=p.requesterId===u.id;
 if(!(own&&d.action==="CANCEL")){await requireZoneAccess(tx,r,p.zoneId);if(own)throw new ForbiddenException("Không tự xử lý phiếu của mình.");}
 const prior = await tx.borrowEvent.findUnique({where:{operationId:d.operationId}});
 if(prior) {
   if(prior.requestId===key && prior.actorId===u.id && prior.action===d.action) return p;
   throw new ConflictException("Mã thao tác đã được sử dụng.");
 }
 // Normally only the approving person can complete their loan. An admin may
 // recover an orphaned loan if the original approver has lost access.
 const assignedAction = d.action==="HANDOVER" || (d.action==="CANCEL" && !own);
 const recovery = assignedAction && p.approverId!==u.id && u.role==="ADMIN" && p.approverId!==null
   && !(await eligibleApprover(tx,p.approverId,p.zoneId));
 if(assignedAction && p.approverId!==u.id && !recovery)
   throw new ForbiddenException("Chỉ người duyệt phiếu mới được thực hiện thao tác này.");

 const fail=()=>{throw new ConflictException("Trạng thái phiếu đã thay đổi hoặc thao tác không hợp lệ.");};
 const now=new Date();const changes=[];
 if(d.action==="APPROVE"||d.action==="APPROVE_HANDOVER"||d.action==="HANDOVER"){
 if(p.status!==(d.action!=="HANDOVER"?"PENDING":"APPROVED"))fail();if(p.dueDate.toISOString().slice(0,10)<today())throw new ConflictException("Phiếu đã hết hạn.");
 for(const i of p.items){const s=await tx.inventory.findUnique({where:{id:i.inventoryId},include:{component:true}});if(!s||!s.active||!s.component.active||s.available===null)throw new ConflictException("Kho không hợp lệ.");
 if(d.action==="APPROVE"){if(s.available-s.reserved<i.quantity)throw new ConflictException(`Không đủ ${i.name}`);await tx.inventory.update({where:{id:s.id},data:{reserved:{increment:i.quantity}}});}else if(d.action==="APPROVE_HANDOVER"){if(s.available-s.reserved<i.quantity)throw new ConflictException(`Không đủ ${i.name}`);await tx.inventory.update({where:{id:s.id},data:{available:{decrement:i.quantity}}});}else{if(s.reserved<i.quantity||s.available<i.quantity)fail();await tx.inventory.update({where:{id:s.id},data:{reserved:{decrement:i.quantity},available:{decrement:i.quantity}}});}changes.push({inventoryId:s.id,quantity:i.quantity});}
 await tx.borrowRequest.update({where:{id:key},data:d.action==="APPROVE"?{status:"APPROVED",approverId:u.id,approvedAt:now}:{status:"BORROWED",handedAt:now,...(d.action==="APPROVE_HANDOVER"?{approverId:u.id,approvedAt:now}:{})}});
 }else if(d.action==="REJECT"||d.action==="CANCEL"){
 if(d.action==="REJECT"&&(!d.note||p.status!=="PENDING"))fail();if(!["PENDING","APPROVED"].includes(p.status))fail();
 if(p.status==="APPROVED")for(const i of p.items)await tx.inventory.update({where:{id:i.inventoryId},data:{reserved:{decrement:i.quantity}}});
 await tx.borrowRequest.update({where:{id:key},data:{status:d.action==="REJECT"?"REJECTED":"CANCELLED",rejectionReason:d.note,completedAt:now}});
 }else{
 if(!["BORROWED","PARTIALLY_RETURNED"].includes(p.status))fail();const rows=d.items??[];if(!rows.length||new Set(rows.map(i=>i.itemId)).size!==rows.length)fail();let total=0;
 for(const row of rows){const i=p.items.find(x=>x.id===row.itemId);if(!i)throw new BadRequestException("Dòng phiếu không hợp lệ.");const n=row.returned+row.damaged+row.lost;if(n>i.quantity-i.returned-i.damaged-i.lost)fail();if((row.damaged||row.lost)&&!d.note)throw new BadRequestException("Cần ghi lý do thiếu/hỏng.");if(!n)continue;total+=n;
 const s=await tx.inventory.findUnique({where:{id:i.inventoryId}});if(!s||!s.active||s.available===null||s.available+row.returned>2147483647)throw new ConflictException("Kho không hợp lệ.");await tx.inventory.update({where:{id:i.inventoryId},data:{available:{increment:row.returned}}});await tx.borrowItem.update({where:{id:i.id},data:{returned:{increment:row.returned},damaged:{increment:row.damaged},lost:{increment:row.lost}}});changes.push(row);}
 if(!total)fail();const items=await tx.borrowItem.findMany({where:{requestId:key}});const done=items.every(i=>i.returned+i.damaged+i.lost===i.quantity);await tx.borrowRequest.update({where:{id:key},data:{status:done?(items.some(i=>i.damaged||i.lost)?"ISSUE":"COMPLETED"):"PARTIALLY_RETURNED",completedAt:done?now:null}});
 }
 await event(tx,key,u.id,d.action,d.operationId,d.note,{changes,...(recovery?{adminRecovery:true,originalApproverId:p.approverId}:{})});
 const updated = await tx.borrowRequest.findUniqueOrThrow({where:{id:key},include});
 return {...updated,canProcess:!own&&(["BORROWED","PARTIALLY_RETURNED"].includes(updated.status)|| (updated.status==="APPROVED"&&(updated.approverId===u.id||recovery)))};
 },{timeout:30000});}
}
