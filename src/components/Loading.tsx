/** A gold peg riding along an engraved line, shown while a page waits on the database. */
export function LoadingRule() {
  return (
    <div className="loading-rule" role="status">
      <span className="visually-hidden">Loading</span>
    </div>
  )
}

/** The page's own heading straight away, with the loading line under it. */
export function PageLoading({ title }: { title: string }) {
  return (
    <section className="stack">
      <h1>{title}</h1>
      <LoadingRule />
    </section>
  )
}
