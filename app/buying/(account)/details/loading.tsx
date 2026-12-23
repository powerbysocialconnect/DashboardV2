export default function BuyingDetailsLoading() {
  return (
    <div className="pc-buy-skel" aria-busy="true" aria-label="Loading details">
      <h1>Details</h1>
      <div className="pc-buy-skel-line is-sub" />
      <div className="pc-buy-skel-box is-btn" />
      <div className="pc-buy-skel-line is-sub" />
      <div className="pc-buy-skel-box is-btn" />
    </div>
  );
}
