import { redirect } from "next/navigation";

// This page wrote columns the database does not have (estimated_delivery, price,
// is_active). /dashboard/shipping is the working editor (estimated_days, rate, active).
export default function SettingsShippingPage() {
  redirect("/dashboard/shipping");
}
