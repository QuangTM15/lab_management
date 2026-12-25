import { Body, Controller, Get, Param, Post, Query, Req } from "@nestjs/common";
import type { Signed } from "../auth/policy";
import { BorrowService } from "./borrow.service";
@Controller("borrow")
export class BorrowController {
 constructor(private readonly service:BorrowService){}
 @Get() list(@Req() r:Signed,@Query("manage") manage:string){return this.service.list(r,manage==="1");}
 @Post() create(@Req() r:Signed,@Body() body:unknown){return this.service.create(r,body);}
 @Post(":id/action") act(@Req() r:Signed,@Param("id") id:string,@Body() body:unknown){return this.service.act(r,id,body);}
}
