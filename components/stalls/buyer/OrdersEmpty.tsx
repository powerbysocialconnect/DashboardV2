/** Orders before the first one: which email is watched, and how to bring in an order from another email. */
export function OrdersEmpty({ email }: { email: string }) {
  return (
    <div className="pc-buy-first">
      <div>
        <h1>Orders</h1>
        <p className="pc-buy-first-status">You have no orders yet.</p>
        <div className="pc-buy-first-email">
          <span>Signed in as</span>
          <strong>{email}</strong>
          <span>Orders using this email appear here automatically.</span>
        </div>
        <h2>Ordered with a different email?</h2>
        <p className="pc-buy-first-help">
          Open the private order link in the confirmation email sent to that address. Then save the order to this
          account.
        </p>
      </div>
      <figure>
        <div>
          {["pine-court-low", "indigo-six-panel-cap", "quiet-forms-card-set"].map((name) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={name} src={`/images/buying/${name}.jpg`} alt="" />
          ))}
        </div>
        <figcaption>Product photography for illustration</figcaption>
      </figure>
    </div>
  );
}
