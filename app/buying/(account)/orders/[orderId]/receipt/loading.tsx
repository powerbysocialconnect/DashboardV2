export default function BuyingReceiptLoading() {
  return (
    <div className="pc-buy-skel" aria-busy="true" aria-label="Loading receipt">
      <div className="pc-buy-skel-line is-crumb" />
      <div className="pc-buy-skel-card">
        <div className="pc-buy-skel-head" />
        <div className="pc-buy-skel-body">
          <div className="pc-buy-skel-lines">
            <div className="pc-buy-skel-line is-main" />
            <div className="pc-buy-skel-line is-sub" />
            <div className="pc-buy-skel-line is-sub" />
          </div>
        </div>
      </div>
    </div>
  );
}
