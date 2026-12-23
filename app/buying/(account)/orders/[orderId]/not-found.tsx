import Link from "next/link";

export default function BuyingOrderNotFound() {
  return (
    <section className="pc-buy-missing">
      <h1>We can&apos;t find that order</h1>
      <p>It may belong to a different account, or the link may be wrong.</p>
      <Link href="/buying" className="pc-buy-btn">
        Back to your orders
      </Link>
    </section>
  );
}
