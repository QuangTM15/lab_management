import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { Mailer } from "../auth/mailer";
import { lock } from "../auth/policy";
import { today } from "./borrow.service";
@Injectable()
export class BorrowReminderService implements OnModuleInit,OnModuleDestroy {
 private timer?:ReturnType<typeof setInterval>;private busy=false;
 constructor(private readonly db:PrismaService,private readonly mail:Mailer){}
 onModuleInit(){if(process.env.BORROW_REMINDERS!=="1")return;this.timer=setInterval(()=>void this.run(),60000);void this.run();}
 onModuleDestroy(){clearInterval(this.timer);}
 private async run(){if(this.busy)return;this.busy=true;try{
 const day=today();const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",hourCycle:"h23"}).format(new Date()));if(hour<8)return;
 const rows=await this.db.borrowRequest.findMany({where:{status:{in:["BORROWED","PARTIALLY_RETURNED"]},dueDate:{gte:new Date(Date.parse(day)-86400000),lte:new Date(Date.parse(day)+86400000)}},select:{id:true}});
 for(const row of rows){const job=await this.db.$transaction(async tx=>{await lock(tx);const p=await tx.borrowRequest.findUnique({where:{id:row.id},include:{items:true,requester:true}});if(!p||!["BORROWED","PARTIALLY_RETURNED"].includes(p.status))return null;const offset=(Date.parse(day)-p.dueDate.getTime())/86400000;if(![-1,0,1].includes(offset))return null;const where={requestId_dueDate_offset:{requestId:p.id,dueDate:p.dueDate,offset}};const existing=await tx.borrowReminder.findUnique({where});if(existing)return null;const job=await tx.borrowReminder.create({data:{requestId:p.id,dueDate:p.dueDate,offset,attempts:1}});return {job,p,offset};});if(!job)continue;
 const {p,offset}=job;const subject=`[AI Robotics Lab] ${offset===-1?"Sắp đến hạn":offset===0?"Đến hạn":"Quá hạn"} – ${p.code}`;const text=`Xin chào ${p.requester.name},\nHạn trả: ${p.dueDate.toISOString().slice(0,10)}\n`+p.items.filter(i=>i.quantity>i.returned+i.damaged+i.lost).map(i=>`${i.name}: ${i.quantity-i.returned-i.damaged-i.lost} ${i.unit}`).join("\n");const ok=await this.mail.sendBorrow(p.requester.email,subject,text);await this.db.borrowReminder.update({where:{id:job.job.id},data:ok?{sentAt:new Date()}:{lastError:"SMTP failed or uncertain"}});
 }
 }catch{Logger.error("Borrow reminder failed","BorrowReminder");}finally{this.busy=false;}}
}
