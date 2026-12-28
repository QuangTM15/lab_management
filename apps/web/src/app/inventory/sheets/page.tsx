import { Gate } from "@/features/account/session";
import DataWorkspace from "@/features/data/workspace";
import "../data/data.css";
export default function Page() { return <Gate><DataWorkspace section="sheets" /></Gate>; }
