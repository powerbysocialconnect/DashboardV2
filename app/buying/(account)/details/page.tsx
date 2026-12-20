import { requireBuyer } from "@/lib/stalls/buyer";
import { DetailsForm } from "./DetailsForm";

export const dynamic = "force-dynamic";

export default async function BuyingDetailsPage() {
  const { admin, buyer } = await requireBuyer("/buying/details");
  const { data, error } = await admin.from("stall_email_optouts").select("email").eq("email", buyer.email).maybeSingle();
  if (error) throw error;
  return (
    <>
      <h1>Details</h1>
      <p className="pc-buy-lede">Manage your buyer account.</p>
      <DetailsForm name={buyer.name} email={buyer.email} emails={!data} />
    </>
  );
}
