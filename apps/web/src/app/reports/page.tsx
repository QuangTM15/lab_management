import { Gate } from "@/features/account/session";
import DataWorkspace from "@/features/data/workspace";
import "../inventory/data/data.css";
export default function Page() { return <Gate><DataWorkspace section="report" /></Gate>; }
