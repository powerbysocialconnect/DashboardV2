export default function BuyingMessagesLoading() {
  return (
    <div className="pc-buy-skel" aria-busy="true" aria-label="Loading messages">
      <h1>Messages</h1>
      <div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="pc-buy-skel-row">
            <div className="pc-buy-skel-icon" />
            <div className="pc-buy-skel-lines">
              <div className="pc-buy-skel-line is-main" />
              <div className="pc-buy-skel-line is-sub" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
