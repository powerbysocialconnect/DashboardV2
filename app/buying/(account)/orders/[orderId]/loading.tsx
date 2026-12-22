export default function BuyingOrderLoading() {
  return (
    <div className="pc-buy-skel" aria-busy="true" aria-label="Loading order">
      <div className="pc-buy-skel-line is-crumb" />
      <div className="pc-buy-skel-line is-title" />
      <div className="pc-buy-skel-head" />
      <div className="pc-buy-skel-card">
        <div className="pc-buy-skel-body">
          <div className="pc-buy-skel-photo" />
          <div className="pc-buy-skel-lines">
            <div className="pc-buy-skel-line is-main" />
            <div className="pc-buy-skel-line is-sub" />
          </div>
        </div>
      </div>
    </div>
  );
}
