/** A menu path ("Settings → Search → Add"): the arrow is for the eye, a screen reader hears a comma pause (S8). */
export function Path({ steps }: { steps: string[] }) {
  return steps.map((t, i) => (
    <span key={t}>
      {i > 0 && <><span aria-hidden> → </span><span className="sr-only">, </span></>}
      {t}
    </span>
  ))
}
