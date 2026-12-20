import { notFound } from "next/navigation";
import { titles } from "@/features/account/titles";
import { AuthForm } from "@/features/account/forms";
import { Workspace } from "@/features/account/workspace";
import { Gate } from "@/features/account/session";
export default async function AccountPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (Object.hasOwn(titles, section))
    return <AuthForm key={section} screen={section as keyof typeof titles} />;
  if (section === "admin" || section === "members" || section === "profile" || section === "manager")
    return (
      <Gate admin={section === "admin"}>
        <Workspace key={section} screen={section} />
      </Gate>
    );
  notFound();
}
