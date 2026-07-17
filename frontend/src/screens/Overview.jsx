export default function Overview() {
  return (
    <>
      <div className="scrhead">
        <div>
          <div className="eyebrow">Mission control</div>
          <h1>Overview</h1>
          <p>Usage, momentum and achievements.</p>
        </div>
      </div>
      <div className="stub">
        <div className="stub-badge">Not built yet</div>
        <p>This screen ships in <b>Phase B</b>. Nothing is broken — it has no data source wired up yet.</p>
        <p className="mut">The <b>Board</b> is live now and reads your real notes, plans and TODOs.</p>
      </div>
    </>
  );
}
