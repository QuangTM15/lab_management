import { Gate } from "@/features/account/session";
import BorrowWorkspace from "@/features/borrow/borrow-workspace";
export const metadata={title:"Mượn trả · AI Robotics Lab"};
export default function Page(){return <Gate><BorrowWorkspace/></Gate>;}
